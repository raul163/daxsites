import crypto from 'node:crypto';
import QRCode from 'qrcode';
import {
  BillingCycle,
  PlanConfig,
  calculateCheckoutAmountCents,
  calculateCouponDiscount,
  computeNextRenewalDate,
} from '../domain/plans.ts';
import { buildPixBrCode, normalizePixTxid } from '../domain/pix.ts';
import {
  activateSubscriptionFromPayment,
  createPendingPayment,
  createUserNotification,
  getCouponByCode,
  getEffectiveCommercialSettings,
  logSecurityAudit,
  logSystemError,
  markPaymentRejected,
  registerWebhookEventOnce,
  syncSubscriptionLifecycleByExternalId,
  updatePaymentCheckoutInfo,
} from '../db/repository.ts';

export interface CheckoutSessionResult {
  paymentId: number;
  externalPaymentId: string;
  provider: 'pix' | 'stripe';
  mode: 'live' | 'sandbox_unconfigured';
  checkoutUrl: string | null;
  pixCopyPaste?: string | null;
  pixQrDataUrl?: string | null;
  pixExpiresAt?: string | null;
  pixKey?: string | null;
  originalAmountCents: number;
  discountCents: number;
  couponCode?: string | null;
  amountCents: number;
  recurring: boolean;
  message: string;
}

function getAppUrl(reqOrigin?: string): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && envUrl !== 'MY_APP_URL') {
    return envUrl.replace(/\/$/, '');
  }
  if (reqOrigin) {
    return reqOrigin.replace(/\/$/, '');
  }
  return 'http://localhost:3000';
}

export async function getPaymentGatewayStatus() {
  const commercial = await getEffectiveCommercialSettings();
  return {
    pixConfigured: Boolean(commercial.pixKey),
    pixWebhookConfigured: Boolean(process.env.PIX_WEBHOOK_SECRET?.trim()),
    stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
    stripeWebhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim()),
    sandboxAllowed: process.env.NODE_ENV !== 'production',
  };
}

export async function createCheckoutSession(params: {
  userId: number;
  userEmail: string;
  userName: string;
  plan: PlanConfig;
  billingCycle: BillingCycle;
  provider: 'pix' | 'stripe';
  couponCode?: string;
  reqOrigin?: string;
}): Promise<CheckoutSessionResult> {
  const originalAmountCents = calculateCheckoutAmountCents(params.plan, params.billingCycle);
  if (originalAmountCents <= 0) {
    throw new Error('O plano selecionado é gratuito e não requer checkout.');
  }

  let appliedCouponCode: string | null = null;
  let discountCents = 0;
  let amountCents = originalAmountCents;

  if (params.couponCode?.trim()) {
    const coupon = await getCouponByCode(params.couponCode);
    const calc = calculateCouponDiscount(originalAmountCents, params.plan.slug, coupon);
    if (!calc.valid) {
      throw new Error(calc.reason || 'Cupom promocional inválido.');
    }
    appliedCouponCode = coupon!.code;
    discountCents = calc.discountCents;
    amountCents = calc.finalAmountCents;
  }

  const appUrl = getAppUrl(params.reqOrigin);
  const externalRef =
    params.provider === 'pix'
      ? normalizePixTxid(`DAX${params.userId}P${crypto.randomBytes(6).toString('hex').toUpperCase()}`)
      : `dax_${params.userId}_${params.plan.slug}_${params.billingCycle}_${crypto.randomUUID()}`;

  const pending = await createPendingPayment({
    userId: params.userId,
    provider: params.provider,
    externalPaymentId: externalRef,
    planSlug: params.plan.slug,
    billingCycle: params.billingCycle,
    amountCents,
    couponCode: appliedCouponCode,
    discountCents,
  });

  if (params.provider === 'pix') {
    const commercial = await getEffectiveCommercialSettings();
    const pixKey = commercial.pixKey;
    if (!pixKey) {
      return {
        paymentId: pending.id,
        externalPaymentId: externalRef,
        provider: 'pix',
        mode: 'sandbox_unconfigured',
        checkoutUrl: null,
        pixCopyPaste: null,
        pixQrDataUrl: null,
        pixExpiresAt: null,
        pixKey: null,
        originalAmountCents,
        discountCents,
        couponCode: appliedCouponCode,
        amountCents,
        recurring: false,
        message:
          process.env.NODE_ENV === 'production'
            ? 'Gateway Pix aguardando configuração da chave Pix no Painel Admin ou variável PIX_KEY.'
            : 'Cobrança Pix pendente criada em ambiente de desenvolvimento. Configure a Chave Pix no Painel Admin (ou PIX_KEY) para gerar QR Code e Copia e Cola reais, ou valide o webhook sandbox abaixo.',
      };
    }

    const merchantName = commercial.pixMerchantName || 'DAXSITES';
    const merchantCity = commercial.pixMerchantCity || 'SAO PAULO';
    const pixCopyPaste = buildPixBrCode({
      pixKey,
      merchantName,
      merchantCity,
      amountCents,
      txid: externalRef,
    });
    const pixQrDataUrl = await QRCode.toDataURL(pixCopyPaste, {
      width: 240,
      margin: 2,
      color: {
        dark: '#0B1120',
        light: '#FFFFFF',
      },
    });
    const pixExpiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

    return {
      paymentId: pending.id,
      externalPaymentId: externalRef,
      provider: 'pix',
      mode: 'live',
      checkoutUrl: null,
      pixCopyPaste,
      pixQrDataUrl,
      pixExpiresAt,
      pixKey,
      originalAmountCents,
      discountCents,
      couponCode: appliedCouponCode,
      amountCents,
      recurring: false,
      message:
        'QR Code Pix e código Copia e Cola gerados! Efetue o pagamento no app do seu banco; a assinatura será ativada após confirmação via webhook ou validação administrativa.',
    };
  }

  const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!stripeKey) {
    return {
      paymentId: pending.id,
      externalPaymentId: externalRef,
      provider: 'stripe',
      mode: 'sandbox_unconfigured',
      checkoutUrl: null,
      originalAmountCents,
      discountCents,
      couponCode: appliedCouponCode,
      amountCents,
      recurring: true,
      message:
        process.env.NODE_ENV === 'production'
          ? 'Gateway Stripe aguardando configuração de STRIPE_SECRET_KEY no servidor.'
          : 'Assinatura Stripe pendente criada em desenvolvimento. Configure STRIPE_SECRET_KEY para checkout recorrente ao vivo ou valide o webhook sandbox abaixo.',
    };
  }

  const form = new URLSearchParams();
  form.set('mode', 'subscription');
  form.set('success_url', `${appUrl}/?tab=plan&payment=return`);
  form.set('cancel_url', `${appUrl}/?tab=plan&payment=cancel`);
  form.set('customer_email', params.userEmail);
  form.set('client_reference_id', externalRef);
  form.set('subscription_data[metadata][external_reference]', externalRef);
  form.set('line_items[0][price_data][currency]', 'brl');
  form.set('line_items[0][price_data][unit_amount]', String(amountCents));
  form.set(
    'line_items[0][price_data][recurring][interval]',
    params.billingCycle === 'annual' ? 'year' : 'month'
  );
  form.set(
    'line_items[0][price_data][product_data][name]',
    `daxSites ${params.plan.name} (${params.billingCycle === 'annual' ? 'Anual' : 'Mensal'})`
  );
  form.set('line_items[0][quantity]', '1');

  const stripeResponse = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${stripeKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: form.toString(),
  });

  if (!stripeResponse.ok) {
    const errBody = await stripeResponse.text();
    await logSystemError({
      source: 'stripe-subscription-checkout',
      message: `Stripe error (${stripeResponse.status}): ${errBody}`,
      statusCode: stripeResponse.status,
      userId: params.userId,
    });
    throw new Error('Não foi possível iniciar a assinatura recorrente no Stripe.');
  }

  const stripeData = (await stripeResponse.json()) as { id: string; url?: string };
  const checkoutUrl = stripeData.url || null;
  await updatePaymentCheckoutInfo(pending.id, externalRef, checkoutUrl);

  return {
    paymentId: pending.id,
    externalPaymentId: externalRef,
    provider: 'stripe',
    mode: 'live',
    checkoutUrl,
    originalAmountCents,
    discountCents,
    couponCode: appliedCouponCode,
    amountCents,
    recurring: true,
    message: 'Sessão de assinatura recorrente Stripe criada com sucesso.',
  };
}

export async function processPixWebhookEvent(body: {
  txid?: string;
  externalReference?: string;
  status?: string;
  valor?: string | number;
  amountCents?: number;
  eventType?: string;
  endToEndId?: string;
  pix?: Array<{
    txid?: string;
    valor?: string | number;
    endToEndId?: string;
    status?: string;
  }>;
}) {
  const entries = Array.isArray(body.pix) && body.pix.length > 0
    ? body.pix.map((item) => ({
        txid: item.txid,
        valor: item.valor,
        endToEndId: item.endToEndId,
        status: item.status || body.status || 'paid',
        amountCents: undefined as number | undefined,
      }))
    : [
        {
          txid: body.txid || body.externalReference,
          valor: body.valor,
          endToEndId: body.endToEndId,
          status: body.status || 'paid',
          amountCents: body.amountCents,
        },
      ];

  const results = [];
  for (const entry of entries) {
    const txid = entry.txid ? String(entry.txid).trim() : '';
    if (!txid) continue;

    const normalizedStatus = String(entry.status || 'paid').toLowerCase();
    const rawEventType = body.eventType || `pix.webhook.${normalizedStatus}`;
    const eventKey = `pix:${txid}:${entry.endToEndId || normalizedStatus}:${rawEventType}`;
    const isNewEvent = await registerWebhookEventOnce({
      provider: 'pix',
      eventKey,
      externalPaymentId: txid,
    });
    if (!isNewEvent) {
      await logSecurityAudit({
        action: 'webhook.pix_replay_ignored',
        resourceType: 'webhook',
        resourceId: txid,
        severity: 'warning',
        status: 'success',
      });
      results.push({ txid, handled: true, replayIgnored: true, status: normalizedStatus });
      continue;
    }

    if (
      normalizedStatus === 'rejected' ||
      normalizedStatus === 'cancelled' ||
      normalizedStatus === 'canceled' ||
      normalizedStatus === 'failed'
    ) {
      await markPaymentRejected(txid, rawEventType);
      results.push({ txid, handled: true, status: normalizedStatus });
      continue;
    }

    if (
      normalizedStatus === 'paid' ||
      normalizedStatus === 'approved' ||
      normalizedStatus === 'completed' ||
      normalizedStatus === 'concluida'
    ) {
      let expectedAmountCents: number | undefined;
      if (typeof entry.amountCents === 'number' && Number.isFinite(entry.amountCents)) {
        expectedAmountCents = Math.round(entry.amountCents);
      } else if (entry.valor !== undefined && entry.valor !== null) {
        const parsedValor = Number(String(entry.valor).replace(',', '.'));
        if (Number.isFinite(parsedValor)) {
          expectedAmountCents = Math.round(parsedValor * 100);
        }
      }

      const activated = await activateSubscriptionFromPayment({
        externalPaymentId: txid,
        externalSubscriptionId: entry.endToEndId || txid,
        expectedAmountCents,
        provider: 'pix',
        rawEventType,
        webhookVerified: true,
      });
      if (activated && !activated.alreadyProcessed) {
        await createUserNotification({
          userId: activated.payment.userId,
          type: 'billing',
          title: 'Pagamento Pix confirmado',
          message: `Sua assinatura ${activated.payment.planSlug.toUpperCase()} foi ativada com sucesso.`,
          actionTab: 'plan',
        });
      }
      results.push({ txid, handled: true, status: 'approved', activated });
    }
  }

  return { handled: results.length > 0, results };
}

export async function processStripeWebhookEvent(event: {
  id?: string;
  type?: string;
  data?: {
    object?: {
      client_reference_id?: string;
      subscription?: string;
      id?: string;
      amount_total?: number;
      metadata?: { external_reference?: string };
      current_period_end?: number;
    };
  };
}) {
  const obj = event.data?.object;
  if (!event.type || !obj) return { handled: false };

  const stripeEventKey = event.id
    ? `stripe:${event.id}`
    : `stripe:${event.type}:${obj.id || obj.subscription || obj.client_reference_id || 'unknown'}`;
  const isNew = await registerWebhookEventOnce({
    provider: 'stripe',
    eventKey: stripeEventKey,
    externalPaymentId: obj.client_reference_id || obj.metadata?.external_reference,
  });
  if (!isNew) {
    return { handled: true, replayIgnored: true };
  }

  if (event.type === 'checkout.session.completed') {
    const refId = obj.client_reference_id || obj.metadata?.external_reference;
    if (!refId) return { handled: false };
    const activated = await activateSubscriptionFromPayment({
      externalPaymentId: refId,
      externalSubscriptionId: obj.subscription ? String(obj.subscription) : undefined,
      expectedAmountCents: typeof obj.amount_total === 'number' ? obj.amount_total : undefined,
      provider: 'stripe',
      rawEventType: event.type,
      webhookVerified: true,
    });
    if (activated && !activated.alreadyProcessed) {
      await createUserNotification({
        userId: activated.payment.userId,
        type: 'billing',
        title: 'Assinatura Stripe ativada',
        message: `Seu plano ${activated.payment.planSlug.toUpperCase()} está ativo.`,
        actionTab: 'plan',
      });
    }
    return { handled: true, activated };
  }

  if (event.type === 'invoice.paid' && obj.subscription) {
    const nextPeriod = obj.current_period_end
      ? new Date(obj.current_period_end * 1000)
      : computeNextRenewalDate(new Date(), 'monthly');
    await syncSubscriptionLifecycleByExternalId({
      externalSubscriptionId: String(obj.subscription),
      status: 'active',
      nextPeriodEnd: nextPeriod,
    });
    return { handled: true };
  }

  if (event.type === 'invoice.payment_failed' && obj.subscription) {
    await syncSubscriptionLifecycleByExternalId({
      externalSubscriptionId: String(obj.subscription),
      status: 'past_due',
    });
    return { handled: true };
  }

  if (event.type === 'customer.subscription.deleted' && obj.id) {
    await syncSubscriptionLifecycleByExternalId({
      externalSubscriptionId: String(obj.id),
      status: 'canceled',
    });
    return { handled: true };
  }

  return { handled: false };
}

export async function cancelExternalSubscriptionIfConfigured(params: {
  provider: string;
  externalSubscriptionId: string | null;
}) {
  if (!params.externalSubscriptionId) return;

  try {
    if (params.provider === 'stripe') {
      const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
      if (!stripeKey || params.externalSubscriptionId.startsWith('dax_')) return;
      await fetch(
        `https://api.stripe.com/v1/subscriptions/${encodeURIComponent(params.externalSubscriptionId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${stripeKey}` },
        }
      );
    }
  } catch (err) {
    console.error('External subscription cancel request failed:', err);
  }
}
