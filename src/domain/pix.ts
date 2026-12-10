export interface PixPayloadInput {
  pixKey: string;
  merchantName: string;
  merchantCity: string;
  amountCents: number;
  txid: string;
}

/**
 * Normalizes merchant strings to clean uppercase ASCII safe for EMVCo Pix BR Code.
 */
export function normalizePixText(value: string, maxLength: number, fallback: string): string {
  const cleaned = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
  const result = cleaned || fallback;
  return result.slice(0, maxLength);
}

/**
 * Normalizes Pix TxID strictly to alphanumeric characters (1..25 chars).
 */
export function normalizePixTxid(txid: string): string {
  const cleaned = txid.replace(/[^A-Za-z0-9]/g, '').slice(0, 25);
  return cleaned || 'DAXSITES0001';
}

function formatTlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

/**
 * Standard CRC16-CCITT-FALSE (poly 0x1021, init 0xFFFF) required by Banco Central Pix BR Code spec.
 */
export function calculateCrc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Builds an EMVCo static/dynamic Pix BR Code ("Pix Copia e Cola") string with valid CRC16 checksum.
 */
export function buildPixBrCode(input: PixPayloadInput): string {
  const pixKey = input.pixKey.trim();
  if (!pixKey) {
    throw new Error('Chave Pix inválida para gerar cobrança.');
  }
  if (!Number.isFinite(input.amountCents) || input.amountCents <= 0) {
    throw new Error('Valor em centavos inválido para gerar Pix.');
  }

  const merchantAccountInfo = [
    formatTlv('00', 'br.gov.bcb.pix'),
    formatTlv('01', pixKey.slice(0, 77)),
  ].join('');

  const amountFormatted = (input.amountCents / 100).toFixed(2);
  const merchantName = normalizePixText(input.merchantName, 25, 'DAXSITES');
  const merchantCity = normalizePixText(input.merchantCity, 15, 'SAO PAULO');
  const txid = normalizePixTxid(input.txid);
  const additionalData = formatTlv('05', txid);

  const partialPayload = [
    formatTlv('00', '01'), // Payload Format Indicator
    formatTlv('26', merchantAccountInfo), // Merchant Account Information (Pix)
    formatTlv('52', '0000'), // Merchant Category Code
    formatTlv('53', '986'), // Transaction Currency (BRL = 986)
    formatTlv('54', amountFormatted), // Transaction Amount
    formatTlv('58', 'BR'), // Country Code
    formatTlv('59', merchantName), // Merchant Name
    formatTlv('60', merchantCity), // Merchant City
    formatTlv('62', additionalData), // Additional Data Field Template (txid)
    '6304', // CRC16 tag + length
  ].join('');

  const crc = calculateCrc16Ccitt(partialPayload);
  return `${partialPayload}${crc}`;
}
