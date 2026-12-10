import crypto from 'node:crypto';

export interface SessionPayload {
  uid: string;
  userId: number;
  email: string;
  role: string;
  jti?: string;
  exp: number;
}

export const MAX_PASSWORD_LENGTH = 128;

export function hashPassword(password: string): string {
  if (password.length > MAX_PASSWORD_LENGTH) {
    throw new Error(`A senha deve ter no máximo ${MAX_PASSWORD_LENGTH} caracteres.`);
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!password || password.length > MAX_PASSWORD_LENGTH) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuffer = Buffer.from(keyHex, 'hex');
    const derivedBuffer = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
    if (keyBuffer.length !== derivedBuffer.length) return false;
    return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
  } catch {
    return false;
  }
}

export function hashTokenSha256(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function signSessionToken(
  payload: Omit<SessionPayload, 'exp'>,
  secret: string,
  ttlSeconds = 60 * 60 * 24 * 30
): string {
  const fullPayload: SessionPayload = {
    ...payload,
    jti: payload.jti || crypto.randomUUID(),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string, secret: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function deriveAesKey(keyMaterial: string): Buffer {
  return crypto.createHash('sha256').update(keyMaterial, 'utf8').digest();
}

export function encryptSensitivePayload(plaintext: string, keyMaterial: string): string {
  const key = deriveAesKey(keyMaterial);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptSensitivePayload(payload: string, keyMaterial: string): string | null {
  const parts = payload.split('.');
  if (parts.length !== 3) return null;
  const [ivB64, tagB64, dataB64] = parts;
  if (!ivB64 || !tagB64 || !dataB64) return null;
  try {
    const key = deriveAesKey(keyMaterial);
    const iv = Buffer.from(ivB64, 'base64url');
    const tag = Buffer.from(tagB64, 'base64url');
    const data = Buffer.from(dataB64, 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(encoded: string): Buffer {
  const cleaned = encoded.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(byteLength = 20): string {
  return base32Encode(crypto.randomBytes(byteLength));
}

export function buildTotpUri(params: {
  secret: string;
  accountEmail: string;
  issuer?: string;
}): string {
  const issuer = params.issuer || 'daxSites';
  const label = encodeURIComponent(`${issuer}:${params.accountEmail}`);
  const query = new URLSearchParams({
    secret: params.secret,
    issuer,
    algorithm: 'SHA1',
    digits: '6',
    period: '30',
  });
  return `otpauth://totp/${label}?${query.toString()}`;
}

export function generateTotpCode(secret: string, timestampMs = Date.now(), stepSeconds = 30): string {
  const key = base32Decode(secret);
  const counter = Math.floor(timestampMs / 1000 / stepSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(
  secret: string,
  code: string,
  windowSteps = 1,
  timestampMs = Date.now()
): boolean {
  const normalized = code.replace(/\s+/g, '').trim();
  if (!/^\d{6}$/.test(normalized)) return false;
  const providedBuf = Buffer.from(normalized, 'utf8');

  for (let offset = -windowSteps; offset <= windowSteps; offset += 1) {
    const candidate = generateTotpCode(secret, timestampMs + offset * 30_000);
    const candidateBuf = Buffer.from(candidate, 'utf8');
    if (
      providedBuf.length === candidateBuf.length &&
      crypto.timingSafeEqual(providedBuf, candidateBuf)
    ) {
      return true;
    }
  }
  return false;
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function sanitizeHostHeader(hostHeader: string | undefined): string | null {
  if (!hostHeader) return null;
  const first = hostHeader.split(',')[0]?.trim() || '';
  if (!first || first.length > 253) return null;
  if (!/^[a-z0-9.-]+(?::\d{1,5})?$/i.test(first)) return null;
  return first;
}

export function isAllowedCorsOrigin(params: {
  origin: string | undefined;
  requestHost: string | undefined;
  configuredOriginsCsv?: string;
  appUrl?: string;
  isProduction?: boolean;
}): boolean {
  if (!params.origin) return true;
  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(params.origin);
  } catch {
    return false;
  }

  if (parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') {
    return false;
  }

  const normalizedOrigin = parsedOrigin.origin.toLowerCase();
  const cleanHost = sanitizeHostHeader(params.requestHost)?.toLowerCase();
  if (cleanHost && parsedOrigin.host.toLowerCase() === cleanHost) {
    return true;
  }

  if (!params.isProduction && cleanHost) {
    const reqHostname = cleanHost.split(':')[0];
    const isLocalReqHost = reqHostname === 'localhost' || reqHostname === '127.0.0.1' || reqHostname === '0.0.0.0';
    const isLocalOrigin = parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1';
    if (isLocalReqHost && isLocalOrigin) {
      return true;
    }
  }

  if (params.appUrl && params.appUrl.trim() && params.appUrl.trim() !== 'MY_APP_URL') {
    try {
      const appOrigin = new URL(params.appUrl.trim()).origin.toLowerCase();
      if (normalizedOrigin === appOrigin) return true;
    } catch {
      // Ignore invalid APP_URL
    }
  }

  if (params.configuredOriginsCsv) {
    const allowedList = params.configuredOriginsCsv
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
    if (allowedList.includes(normalizedOrigin)) {
      return true;
    }
  }

  return false;
}

export function validateCsrfRequest(params: {
  method: string;
  origin: string | undefined;
  referer: string | undefined;
  host: string | undefined;
  requestedWith: string | undefined;
  hasBearerAuth: boolean;
  configuredOriginsCsv?: string;
  appUrl?: string;
  isProduction?: boolean;
}): boolean {
  const safeMethod = ['GET', 'HEAD', 'OPTIONS'].includes(params.method.toUpperCase());
  if (safeMethod) return true;
  if (params.hasBearerAuth) return true;

  if (params.origin) {
    return isAllowedCorsOrigin({
      origin: params.origin,
      requestHost: params.host,
      configuredOriginsCsv: params.configuredOriginsCsv,
      appUrl: params.appUrl,
      isProduction: params.isProduction,
    });
  }

  if (params.referer) {
    try {
      const refUrl = new URL(params.referer);
      return isAllowedCorsOrigin({
        origin: refUrl.origin,
        requestHost: params.host,
        configuredOriginsCsv: params.configuredOriginsCsv,
        appUrl: params.appUrl,
        isProduction: params.isProduction,
      });
    } catch {
      return false;
    }
  }

  return params.requestedWith?.toLowerCase() === 'xmlhttprequest';
}

export function anonymizeIpForLog(ip: string | undefined): string {
  if (!ip) return 'unknown';
  const cleaned = ip.split(',')[0]?.trim() || 'unknown';
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(cleaned)) {
    const parts = cleaned.split('.');
    return `${parts[0]}.${parts[1]}.${parts[2]}.0`;
  }
  if (cleaned.includes(':')) {
    const groups = cleaned.split(':').slice(0, 3);
    return `${groups.join(':')}::`;
  }
  return 'masked';
}

export function verifyPixWebhookSignature(params: {
  signatureHeader: string | undefined;
  rawBody: string;
  secret: string;
}): boolean {
  if (!params.signatureHeader || !params.secret) return false;
  const normalizedProvided = params.signatureHeader
    .trim()
    .replace(/^sha256=/i, '')
    .toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(normalizedProvided)) return false;

  const expected = crypto
    .createHmac('sha256', params.secret)
    .update(params.rawBody, 'utf8')
    .digest('hex')
    .toLowerCase();

  const a = Buffer.from(normalizedProvided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function verifyStripeSignature(params: {
  signatureHeader: string | undefined;
  rawBody: string;
  secret: string;
  toleranceSeconds?: number;
}): boolean {
  if (!params.signatureHeader || !params.secret) return false;
  const items = params.signatureHeader.split(',').reduce<Record<string, string>>((acc, part) => {
    const [k, v] = part.split('=').map((s) => s.trim());
    if (k && v) acc[k] = v;
    return acc;
  }, {});

  const timestamp = items.t;
  const v1 = items.v1;
  if (!timestamp || !v1) return false;

  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum)) return false;
  const tolerance = params.toleranceSeconds ?? 300;
  if (Math.abs(Math.floor(Date.now() / 1000) - tsNum) > tolerance) return false;

  const signedPayload = `${timestamp}.${params.rawBody}`;
  const expected = crypto
    .createHmac('sha256', params.secret)
    .update(signedPayload, 'utf8')
    .digest('hex');

  const a = Buffer.from(v1, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function validatePasswordStrength(password: string): { valid: boolean; message?: string } {
  if (password.length < 8) {
    return { valid: false, message: 'A senha deve ter pelo menos 8 caracteres.' };
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return {
      valid: false,
      message: `A senha deve ter no máximo ${MAX_PASSWORD_LENGTH} caracteres.`,
    };
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return {
      valid: false,
      message: 'A senha deve conter pelo menos uma letra e um número.',
    };
  }
  return { valid: true };
}

export function validateSafeHttpUrl(urlString: string): boolean {
  try {
    const parsed = new URL(urlString);
    if (parsed.username || parsed.password) return false;
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidSubscriptionStatus(status: string): boolean {
  return ['active', 'pending', 'canceled', 'past_due'].includes(status);
}

export function isValidUserRole(role: string): boolean {
  return role === 'user' || role === 'admin';
}


