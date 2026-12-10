import React, { useEffect, useId, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  QrCode,
  Receipt,
  RefreshCw,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { BillingCycle, GatewayStatus, PaymentItem, PlanItem, UserProfile } from '../../types/api';
import {
  formatCurrencyBrl,
  getPaymentProviderLabel,
  getPaymentStatusLabel,
  getSubscriptionStatusLabel,
  OFFICIAL_PIX_KEY,
} from '../../domain/plans';
import { AnimatePresence, motion } from 'motion/react';
import { PricingSection } from '../PricingSection';
import { downloadMarkdownFile } from '../../utils/exportMarkdown';
import { trackFunnelEvent } from '../../utils/funnel';
import {
  AnimatedNumber,
  DAX_EASE,
  DAX_SPRING_SNAPPY,
  DaxMagneticButton,
  DaxModalShell,
  DaxSpinner,
  DaxSpotlightCard,
} from '../motion/MotionPrimitives';

export interface PendingCheckoutState {
  paymentId: number;
  externalPaymentId?: string;
  provider: string;
  mode: string;
  checkoutUrl: string | null;
  pixCopyPaste?: string | null;
  pixQrDataUrl?: string | null;
  pixExpiresAt?: string | null;
  pixKey?: string | null;
  originalAmountCents?: number;
  discountCents?: number;
  couponCode?: string | null;
  amountCents: number;
  message: string;
}

interface AppliedCouponState {
  code: string;
  campaignName: string;
  discountType: 'percent' | 'fixed_cents';
  discountValue: number;
  originalAmountCents: number;
  discountCents: number;
  finalAmountCents: number;
  previewPlanSlug: string;
  previewCycle: BillingCycle;
}

interface BillingViewProps {
  user: UserProfile | null;
  plan: PlanItem | null;
  payments: PaymentItem[];
  gateways: GatewayStatus | null;
  pixKeyConfigured?: string | null;
  pendingPlanIntent?: { slug: string; cycle: BillingCycle } | null;
  onClearPendingPlan?: () => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: { type: 'success' | 'error'; text: string }) => void;
}

function formatCountdown(targetIso: string | null | undefined, nowMs: number): string | null {
  if (!targetIso) return null;
  const target = new Date(targetIso).getTime();
  const diffSec = Math.max(0, Math.floor((target - nowMs) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function BillingView({
  user,
  plan,
  payments,
  gateways,
  pixKeyConfigured,
  pendingPlanIntent,
  onClearPendingPlan,
  onRefresh,
  onNotify,
}: BillingViewProps) {
  const { authFetch, refreshMe } = useAuth();
  const providerPillGroupId = useId();
  const [selectedProvider, setSelectedProvider] = useState<'pix' | 'stripe'>('pix');
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [pendingCheckout, setPendingCheckout] = useState<PendingCheckoutState | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [receiptPayment, setReceiptPayment] = useState<PaymentItem | null>(null);
  const [pixOutcomeBanner, setPixOutcomeBanner] = useState<{
    status: 'approved' | 'rejected';
    message: string;
    paymentId?: number;
  } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Coupon state
  const [couponInput, setCouponInput] = useState('');
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCouponState | null>(null);

  useEffect(() => {
    if (!pendingCheckout?.pixExpiresAt) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [pendingCheckout?.pixExpiresAt]);

  // Automatic polling while Pix / Stripe pending checkout is open so manual Admin approval reflects in real time
  useEffect(() => {
    if (!pendingCheckout?.paymentId) return;
    let active = true;
    const pollId = window.setInterval(async () => {
      try {
        const res = await authFetch('/api/billing/status');
        if (!res.ok || !active) return;
        const data = await res.json();
        const updatedPayments = (data.payments || []) as PaymentItem[];
        const target = updatedPayments.find((p) => p.id === pendingCheckout.paymentId);
        if (!active || !target) return;

        if (target.status === 'approved') {
          setPendingCheckout(null);
          setPixOutcomeBanner({
            status: 'approved',
            paymentId: target.id,
            message:
              'Pagamento confirmado! Sua assinatura e seus novos limites mensais já estão ativos.',
          });
          onNotify({
            type: 'success',
            text: 'Pagamento confirmado! Sua assinatura já está ativa.',
          });
          await Promise.all([refreshMe(), onRefresh()]);
        } else if (target.status === 'rejected') {
          setPendingCheckout(null);
          setPixOutcomeBanner({
            status: 'rejected',
            paymentId: target.id,
            message:
              'Este pagamento foi recusado ou cancelado. Você pode gerar uma nova cobrança abaixo.',
          });
          onNotify({
            type: 'error',
            text: 'Pagamento não aprovado.',
          });
          await onRefresh();
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 5000);

    return () => {
      active = false;
      window.clearInterval(pollId);
    };
  }, [pendingCheckout?.paymentId, authFetch, onNotify, onRefresh, refreshMe]);

  const monthlyLimit = plan?.monthlyLimit ?? 25;
  const usedCount = user?.monthlyUsageCount ?? 0;
  const usagePct = Math.min(100, Math.round((usedCount / monthlyLimit) * 100));
  const countdown = formatCountdown(pendingCheckout?.pixExpiresAt, nowMs);

  const couponPreviewPlanSlug =
    pendingPlanIntent?.slug && pendingPlanIntent.slug !== 'starter'
      ? pendingPlanIntent.slug
      : user?.planSlug === 'pro'
        ? 'studio'
        : 'pro';
  const couponPreviewCycle: BillingCycle = pendingPlanIntent?.cycle || 'monthly';

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = couponInput.trim().toUpperCase();
    if (!trimmed) {
      setCouponError('Digite um código promocional.');
      return;
    }
    setCouponLoading(true);
    setCouponError(null);
    try {
      const res = await authFetch('/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({
          code: trimmed,
          planSlug: couponPreviewPlanSlug,
          billingCycle: couponPreviewCycle,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        throw new Error(data.error || 'Cupom inválido ou expirado.');
      }
      setAppliedCoupon({
        code: data.code,
        campaignName: data.campaignName,
        discountType: data.discountType,
        discountValue: data.discountValue,
        originalAmountCents: data.originalAmountCents,
        discountCents: data.discountCents,
        finalAmountCents: data.finalAmountCents,
        previewPlanSlug: couponPreviewPlanSlug,
        previewCycle: couponPreviewCycle,
      });
      setCouponInput(data.code);
      trackFunnelEvent({
        eventType: 'coupon_applied',
        planSlug: couponPreviewPlanSlug,
        source: data.code,
      });
      onNotify({
        type: 'success',
        text: `Cupom ${data.code} aplicado (${formatCurrencyBrl(data.discountCents)} de desconto).`,
      });
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'Cupom inválido.');
    } finally {
      setCouponLoading(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponError(null);
    setCouponInput('');
  };

  const handleStartCheckout = async (planSlug: string, cycle: BillingCycle) => {
    if (checkoutLoading) return;
    setPendingCheckout(null);
    setPixOutcomeBanner(null);
    setCheckoutLoading(true);
    try {
      const res = await authFetch('/api/billing/checkout', {
        method: 'POST',
        body: JSON.stringify({
          planSlug,
          billingCycle: cycle,
          provider: selectedProvider,
          couponCode: appliedCoupon?.code || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível iniciar o checkout.');
      setPendingCheckout(data);
      if (onClearPendingPlan) onClearPendingPlan();
      await onRefresh();
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha no checkout.',
      });
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handleVerifyPixStatus = async () => {
    if (!pendingCheckout) return;
    setCheckingStatus(true);
    try {
      const res = await authFetch('/api/billing/status');
      const data = await res.json();
      if (res.ok) {
        const updatedPayments = (data.payments || []) as PaymentItem[];
        const target = updatedPayments.find((p) => p.id === pendingCheckout.paymentId);
        if (target?.status === 'approved') {
          setPixOutcomeBanner({
            status: 'approved',
            paymentId: target.id,
            message: 'Pagamento Pix confirmado! Sua assinatura e limites mensais já estão ativos.',
          });
          setPendingCheckout(null);
          onNotify({
            type: 'success',
            text: 'Pagamento Pix confirmado! Sua assinatura já está ativa.',
          });
        } else if (target?.status === 'rejected') {
          setPixOutcomeBanner({
            status: 'rejected',
            paymentId: target.id,
            message:
              'Este pagamento foi recusado ou expirado. Você pode gerar uma nova cobrança abaixo.',
          });
          setPendingCheckout(null);
          onNotify({
            type: 'error',
            text: 'Pagamento recusado ou expirado.',
          });
        } else {
          onNotify({
            type: 'error',
            text: 'Pagamento ainda aguardando confirmação via webhook ou aprovação administrativa.',
          });
        }
      }
      await Promise.all([refreshMe(), onRefresh()]);
    } finally {
      setCheckingStatus(false);
    }
  };

  const handleSandboxWebhook = async (paymentId: number, outcome: 'approved' | 'rejected') => {
    try {
      const res = await authFetch('/api/billing/sandbox-webhook', {
        method: 'POST',
        body: JSON.stringify({ paymentId, outcome }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao processar webhook de teste.');
      setPendingCheckout(null);
      setPixOutcomeBanner({
        status: outcome,
        paymentId,
        message:
          outcome === 'approved'
            ? 'Webhook confirmado! Seu plano e limite mensal foram atualizados com sucesso.'
            : 'Webhook registrou pagamento recusado. O plano não foi alterado.',
      });
      onNotify({
        type: outcome === 'approved' ? 'success' : 'error',
        text:
          outcome === 'approved'
            ? 'Webhook confirmado! Seu plano e limite mensal foram atualizados.'
            : 'Webhook registrou pagamento recusado. O plano não foi alterado.',
      });
      await Promise.all([refreshMe(), onRefresh()]);
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro no webhook.',
      });
    }
  };

  const handleCancelSubscription = async () => {
    try {
      const res = await authFetch('/api/billing/cancel', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao cancelar assinatura.');
      setConfirmCancel(false);
      onNotify({
        type: 'success',
        text: 'Assinatura cancelada. Sua conta retornou para o plano Starter.',
      });
      await Promise.all([refreshMe(), onRefresh()]);
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha ao cancelar assinatura.',
      });
    }
  };

  const buildReceiptMarkdown = (pay: PaymentItem) =>
    [
      `# Comprovante de Pagamento daxSites — #${pay.id}`,
      `- **Conta:** ${user?.name} (${user?.email})`,
      `- **Plano:** ${pay.planSlug.toUpperCase()} (${pay.billingCycle === 'annual' ? 'Anual' : 'Mensal'})`,
      `- **Gateway:** ${getPaymentProviderLabel(pay.provider)}`,
      ...(pay.couponCode
        ? [
            `- **Cupom aplicado:** ${pay.couponCode} (Desconto de ${formatCurrencyBrl(
              pay.discountCents || 0
            )})`,
          ]
        : []),
      `- **Valor pago:** ${formatCurrencyBrl(pay.amountCents)}`,
      `- **Status:** ${getPaymentStatusLabel(pay.status)}`,
      `- **TxID / Referência:** ${pay.externalPaymentId || `#${pay.id}`}`,
      `- **Webhook verificado:** ${pay.webhookVerified ? 'Sim' : 'Não'}`,
      `- **Data:** ${new Date(pay.createdAt).toLocaleString('pt-BR')}`,
    ].join('\n');

  const resolvedPixKey = pendingCheckout?.pixKey || pixKeyConfigured || OFFICIAL_PIX_KEY;

  return (
    <div className="space-y-8">
      <AnimatePresence initial={false}>
        {pendingPlanIntent && pendingPlanIntent.slug !== user?.planSlug && (
          <motion.div
            key="pending-plan-intent"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: DAX_EASE }}
            className="rounded-xl border border-[#06B6D4]/50 bg-gradient-to-br from-[#0E1E3A] to-[#13161E] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <Sparkles className="h-5 w-5 text-[#06B6D4] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-[#06B6D4]">Seleção prévia mantida</p>
                <p className="text-sm text-white mt-0.5">
                  Plano <strong className="uppercase">{pendingPlanIntent.slug}</strong> (
                  {pendingPlanIntent.cycle === 'annual' ? 'Cobrança anual' : 'Cobrança mensal'})
                  pronto para ativação via{' '}
                  <strong>{selectedProvider === 'pix' ? 'Pix' : 'Stripe'}</strong>
                  {appliedCoupon ? ` com cupom ${appliedCoupon.code}` : ''}.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <DaxMagneticButton
                type="button"
                disabled={checkoutLoading}
                onClick={() => handleStartCheckout(pendingPlanIntent.slug, pendingPlanIntent.cycle)}
                className="dax-btn dax-btn-primary inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {checkoutLoading && <DaxSpinner className="h-3.5 w-3.5" />}
                {checkoutLoading ? 'Gerando cobrança...' : 'Prosseguir para pagamento'}
              </DaxMagneticButton>
              {onClearPendingPlan && (
                <button
                  type="button"
                  onClick={onClearPendingPlan}
                  className="dax-btn rounded-lg border border-zinc-700 bg-[#1B1F28] px-3 py-2.5 text-xs text-zinc-300 hover:bg-[#242934] hover:text-white cursor-pointer whitespace-nowrap"
                >
                  Dispensar
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Animated Real Webhook / Payment Outcome Feedback */}
      <AnimatePresence mode="wait">
        {pixOutcomeBanner && (
          <motion.div
            key={`outcome-${pixOutcomeBanner.status}-${pixOutcomeBanner.paymentId || '0'}`}
            initial={{ opacity: 0, y: -10, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.28, ease: DAX_EASE }}
            className={`rounded-xl border p-5 flex items-start justify-between gap-4 ${
              pixOutcomeBanner.status === 'approved'
                ? 'border-emerald-500/45 bg-emerald-950/25 text-emerald-100'
                : 'border-red-500/45 bg-red-950/25 text-red-100'
            }`}
          >
            <div className="flex items-start gap-3">
              <motion.div
                initial={{ scale: 0.6, rotate: -10 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={DAX_SPRING_SNAPPY}
                className="shrink-0 mt-0.5"
              >
                {pixOutcomeBanner.status === 'approved' ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                ) : (
                  <AlertTriangle className="h-5 w-5 text-red-400" />
                )}
              </motion.div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide">
                  {pixOutcomeBanner.status === 'approved'
                    ? 'Pagamento confirmado'
                    : 'Pagamento não aprovado'}
                </p>
                <p className="text-sm mt-0.5">{pixOutcomeBanner.message}</p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Fechar aviso"
              onClick={() => setPixOutcomeBanner(null)}
              className="p-1 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subscriber Overview */}
      <DaxSpotlightCard
        className="rounded-xl border border-zinc-800 bg-[#161921] p-6"
        innerClassName="space-y-5"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div>
            <p className="text-xs text-[#06B6D4]">Área do Assinante</p>
            <h2 className="font-display text-2xl font-bold text-white mt-0.5">
              Plano {plan?.name || 'Starter'} (
              {user?.billingCycle === 'annual' ? 'Anual' : 'Mensal'})
            </h2>
            <p className="text-xs text-zinc-400 mt-1">
              Status:{' '}
              <strong className="text-white">
                {getSubscriptionStatusLabel(user?.subscriptionStatus || 'active')}
              </strong>{' '}
              · Renovação:{' '}
              {user?.renewalDate
                ? new Date(user.renewalDate).toLocaleDateString('pt-BR')
                : 'Sem recorrência ativa'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#0D0F14] p-1">
              <button
                type="button"
                onClick={() => setSelectedProvider('pix')}
                className={`relative rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  selectedProvider === 'pix' ? 'text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {selectedProvider === 'pix' && (
                  <motion.span
                    layoutId={`billing-provider-pill-${providerPillGroupId}`}
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-md bg-[#2563EB]"
                  />
                )}
                <QrCode className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
                <span className="relative z-10">Pix (Instantâneo · Brasil)</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedProvider('stripe')}
                className={`relative rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                  selectedProvider === 'stripe' ? 'text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {selectedProvider === 'stripe' && (
                  <motion.span
                    layoutId={`billing-provider-pill-${providerPillGroupId}`}
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-md bg-[#2563EB]"
                  />
                )}
                <span className="relative z-10">Stripe (Cartão)</span>
              </button>
            </div>

            {user?.planSlug !== 'starter' && !confirmCancel && (
              <button
                type="button"
                onClick={() => setConfirmCancel(true)}
                className="dax-btn rounded-lg border border-red-500/40 px-4 py-2 text-xs font-semibold text-red-300 hover:bg-red-950/30 cursor-pointer whitespace-nowrap"
              >
                Cancelar assinatura
              </button>
            )}
          </div>
        </div>

        {/* Real Quota Progress */}
        <div className="pt-4 border-t border-zinc-800/80">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-zinc-400">Consumo no ciclo atual</span>
            <span className="font-mono text-white tabular-nums">
              <AnimatedNumber value={usedCount} /> / {monthlyLimit} execuções ({usagePct}%)
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-zinc-800 overflow-hidden">
            <motion.div
              className="h-full bg-[#2563EB]"
              initial={{ width: 0 }}
              animate={{ width: `${usagePct}%` }}
              transition={{ duration: 0.6, ease: DAX_EASE }}
            />
          </div>
        </div>

        <AnimatePresence initial={false}>
          {confirmCancel && (
            <motion.div
              key="confirm-cancel-sub"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2, ease: DAX_EASE }}
              className="overflow-hidden rounded-lg border border-red-500/40 bg-red-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <p className="text-xs text-red-200">
                Ao cancelar, sua conta retornará imediatamente para o plano gratuito Starter (25
                execuções/mês). Deseja confirmar?
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmCancel(false)}
                  className="dax-btn rounded border border-zinc-700 bg-[#1B1F28] px-3 py-1.5 text-xs text-zinc-200 hover:bg-[#242934] cursor-pointer whitespace-nowrap"
                >
                  Manter plano
                </button>
                <button
                  type="button"
                  onClick={handleCancelSubscription}
                  className="dax-btn rounded bg-red-600 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                >
                  Confirmar cancelamento
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </DaxSpotlightCard>

      {/* Starter -> PRO Upgrade Value Strip + Promotional Coupon Box */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-xl border border-zinc-800 bg-[#161921] p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#06B6D4]">
                Comparativo direto de capacidade
              </p>
              <h3 className="font-display text-base font-bold text-white mt-0.5">
                Starter (25/mês) <ArrowRight className="inline h-3.5 w-3.5 text-[#06B6D4] mx-1" />{' '}
                PRO (250/mês · 10×)
              </h3>
            </div>
            {user?.planSlug === 'starter' && (
              <button
                type="button"
                disabled={checkoutLoading}
                onClick={() => handleStartCheckout('pro', 'monthly')}
                className="dax-btn rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                Ativar PRO via {selectedProvider === 'pix' ? 'Pix' : 'Stripe'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3">
              <p className="text-zinc-400">Capacidade mensal</p>
              <p className="font-mono font-bold text-white mt-1 tabular-nums">
                25 <span className="text-zinc-500">→</span>{' '}
                <span className="text-[#06B6D4]">250 execuções</span>
              </p>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3">
              <p className="text-zinc-400">Ferramentas & IA</p>
              <p className="font-semibold text-white mt-1">
                2 <span className="text-zinc-500">→</span>{' '}
                <span className="text-[#06B6D4]">4 + Playground A/B</span>
              </p>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3">
              <p className="text-zinc-400">Retenção & Versões</p>
              <p className="font-mono font-semibold text-white mt-1 tabular-nums">
                14d <span className="text-zinc-500">→</span>{' '}
                <span className="text-[#06B6D4]">90d + Coleções</span>
              </p>
            </div>
          </div>
          <p className="text-[11px] text-zinc-400">
            Sem fidelidade ou taxas ocultas. Cancelamento imediato quando desejar.
          </p>
        </div>

        {/* Promotional Coupon Box */}
        <form
          onSubmit={handleApplyCoupon}
          className="lg:col-span-5 rounded-xl border border-zinc-800 bg-[#161921] p-5 flex flex-col justify-between gap-3"
        >
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#06B6D4]">
              <Tag className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cupom promocional</span>
            </div>
            <p className="text-xs text-zinc-400 mt-1">
              Valide seu código no servidor antes de gerar a cobrança (prévia para plano{' '}
              <span className="uppercase text-zinc-200">{couponPreviewPlanSlug}</span>{' '}
              {couponPreviewCycle === 'annual' ? 'anual' : 'mensal'}).
            </p>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              aria-label="Código do cupom promocional"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
              placeholder="Ex.: PRO20"
              className="flex-1 min-w-0 rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 font-mono text-xs uppercase text-white placeholder:text-zinc-500 focus:border-[#06B6D4] focus:outline-none"
            />
            {appliedCoupon ? (
              <button
                type="button"
                onClick={handleRemoveCoupon}
                className="dax-btn rounded-lg border border-zinc-700 bg-[#1B1F28] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-[#242934] hover:text-white cursor-pointer whitespace-nowrap"
              >
                Remover
              </button>
            ) : (
              <button
                type="submit"
                disabled={couponLoading}
                className="dax-btn rounded-lg border border-[#06B6D4]/50 bg-[#06B6D4]/10 px-3.5 py-2 text-xs font-semibold text-[#06B6D4] hover:bg-[#06B6D4]/20 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {couponLoading ? 'Validando...' : 'Aplicar cupom'}
              </button>
            )}
          </div>

          {couponError && <p className="text-xs text-red-300">{couponError}</p>}

          {appliedCoupon && (
            <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/25 px-3 py-2 text-xs text-emerald-200 space-y-0.5">
              <p className="font-semibold">
                {appliedCoupon.code} · {appliedCoupon.campaignName}
              </p>
              <p className="font-mono tabular-nums text-[11px] text-emerald-300">
                {formatCurrencyBrl(appliedCoupon.originalAmountCents)} →{' '}
                <strong>{formatCurrencyBrl(appliedCoupon.finalAmountCents)}</strong> (-
                {formatCurrencyBrl(appliedCoupon.discountCents)})
              </p>
            </div>
          )}
        </form>
      </div>

      {/* Pix / Stripe Active Checkout Box */}
      <AnimatePresence mode="wait">
        {pendingCheckout && (
          <motion.div
            key={`checkout-${pendingCheckout.paymentId}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.26, ease: DAX_EASE }}
          >
            <DaxSpotlightCard
              className="rounded-xl border border-[#06B6D4]/50 bg-gradient-to-br from-[#0E1E3A] to-[#13161E] p-6"
              innerClassName="space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <p className="text-xs font-semibold text-[#06B6D4] font-mono tabular-nums">
                      {pendingCheckout.provider === 'pix'
                        ? `Cobrança Pix #${pendingCheckout.paymentId}`
                        : `Assinatura Pendente #${pendingCheckout.paymentId}`}{' '}
                      · {formatCurrencyBrl(pendingCheckout.amountCents)}
                    </p>
                    {pendingCheckout.discountCents && pendingCheckout.discountCents > 0 ? (
                      <span className="text-[11px] font-mono text-emerald-300 tabular-nums">
                        (Cupom {pendingCheckout.couponCode}: -
                        {formatCurrencyBrl(pendingCheckout.discountCents)})
                      </span>
                    ) : null}
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300">
                      <Clock className="h-3 w-3" />
                      Aguardando confirmação (atualiza automaticamente)
                    </span>
                  </div>
                  <p className="text-sm text-zinc-200 mt-1">{pendingCheckout.message}</p>
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono text-zinc-400">
                    {pendingCheckout.externalPaymentId && (
                      <span>TxID: {pendingCheckout.externalPaymentId}</span>
                    )}
                    {pendingCheckout.provider === 'pix' && (
                      <span>Chave Pix destinatária: {resolvedPixKey}</span>
                    )}
                  </div>
                </div>
                {countdown && (
                  <div className="shrink-0 self-start rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-right">
                    <p className="text-[10px] font-mono uppercase text-zinc-400">Expira em</p>
                    <p className="font-mono text-sm font-bold text-[#06B6D4] tabular-nums">
                      {countdown}
                    </p>
                  </div>
                )}
              </div>

              {pendingCheckout.provider === 'pix' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3">
                    <p className="font-mono text-[#06B6D4] font-semibold">1. Escaneie ou copie</p>
                    <p className="text-zinc-400 mt-1">
                      Use o QR Code ou o código Pix Copia e Cola abaixo.
                    </p>
                  </div>
                  <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3">
                    <p className="font-mono text-[#06B6D4] font-semibold">2. Pague no seu banco</p>
                    <p className="text-zinc-400 mt-1">
                      Confira o valor e a chave destinatária antes de confirmar a transferência.
                    </p>
                  </div>
                  <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3">
                    <p className="font-mono text-[#06B6D4] font-semibold">3. Liberação rápida</p>
                    <p className="text-zinc-400 mt-1">
                      Assim que confirmado pelo webhook ou validação administrativa, seu plano sobe na hora.
                    </p>
                  </div>
                </div>
              )}

              {pendingCheckout.provider === 'pix' && pendingCheckout.pixCopyPaste ? (
                <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-5 items-center rounded-xl border border-zinc-800 bg-[#0D0F14] p-4">
                  {pendingCheckout.pixQrDataUrl && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.94 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.25, ease: DAX_EASE }}
                      className="flex flex-col items-center justify-center"
                    >
                      <img
                        src={pendingCheckout.pixQrDataUrl}
                        alt="QR Code Pix para pagamento"
                        className="h-44 w-44 rounded-lg bg-white p-2 border border-zinc-700"
                      />
                      <span className="mt-2 text-[11px] text-zinc-400">
                        Escaneie no app do seu banco
                      </span>
                    </motion.div>
                  )}
                  <div className="space-y-3 min-w-0">
                    <div>
                      <label
                        htmlFor="pix-copia-cola"
                        className="block text-xs font-semibold text-[#06B6D4] mb-1.5"
                      >
                        Pix Copia e Cola
                      </label>
                      <textarea
                        id="pix-copia-cola"
                        readOnly
                        rows={3}
                        value={pendingCheckout.pixCopyPaste}
                        className="w-full rounded-lg border border-zinc-700 bg-[#161921] px-3 py-2 font-mono text-xs text-zinc-200 focus:outline-none focus:border-[#06B6D4]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <DaxMagneticButton
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(pendingCheckout.pixCopyPaste || '');
                            setCopiedId('pix-copy-paste');
                            setTimeout(() => setCopiedId(null), 2000);
                          } catch {
                            // Ignore clipboard permission denial in restricted frames
                          }
                        }}
                        className="dax-btn dax-btn-primary inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap"
                      >
                        <AnimatePresence mode="wait" initial={false}>
                          {copiedId === 'pix-copy-paste' ? (
                            <motion.span
                              key="pix-copied"
                              initial={{ scale: 0.78, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              exit={{ scale: 0.78, opacity: 0 }}
                              transition={DAX_SPRING_SNAPPY}
                              className="inline-flex items-center gap-1.5"
                            >
                              <Check className="h-3.5 w-3.5 text-cyan-200" />
                              Código Pix copiado!
                            </motion.span>
                          ) : (
                            <motion.span
                              key="pix-copy"
                              initial={{ scale: 0.9, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              exit={{ scale: 0.9, opacity: 0 }}
                              transition={{ duration: 0.14 }}
                              className="inline-flex items-center gap-1.5"
                            >
                              <Copy className="h-3.5 w-3.5" />
                              Copiar código Pix
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </DaxMagneticButton>
                      <button
                        type="button"
                        disabled={checkingStatus}
                        onClick={handleVerifyPixStatus}
                        className="dax-btn inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1B1F28] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-[#242934] hover:border-[#06B6D4] cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        {checkingStatus ? (
                          <DaxSpinner className="h-3.5 w-3.5" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        Já paguei — Verificar status
                      </button>
                    </div>
                  </div>
                </div>
              ) : pendingCheckout.checkoutUrl ? (
                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={pendingCheckout.checkoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="dax-btn inline-flex items-center rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap"
                  >
                    Abrir Checkout Recorrente ({getPaymentProviderLabel(pendingCheckout.provider)})
                  </a>
                  <button
                    type="button"
                    disabled={checkingStatus}
                    onClick={handleVerifyPixStatus}
                    className="dax-btn inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1B1F28] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-[#242934] hover:border-[#06B6D4] cursor-pointer whitespace-nowrap"
                  >
                    {checkingStatus ? (
                      <DaxSpinner className="h-3.5 w-3.5" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    Atualizar status
                  </button>
                </div>
              ) : null}

              {gateways?.sandboxAllowed !== false && pendingCheckout.mode === 'sandbox_unconfigured' && (
                <div className="flex flex-wrap gap-3 pt-2 border-t border-zinc-800/80">
                  <button
                    type="button"
                    onClick={() => handleSandboxWebhook(pendingCheckout.paymentId, 'approved')}
                    className="dax-btn dax-btn-primary rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap"
                  >
                    {pendingCheckout.provider === 'pix'
                      ? 'Simular Pagamento Pix Confirmado (Sandbox)'
                      : 'Simular Webhook Aprovado (Sandbox)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSandboxWebhook(pendingCheckout.paymentId, 'rejected')}
                    className="dax-btn rounded-lg border border-zinc-700 bg-[#1B1F28] px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-[#242934] hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    Simular Pagamento Recusado
                  </button>
                </div>
              )}
            </DaxSpotlightCard>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pre-Checkout Contractual Summary (Decreto nº 7.962/2013 & CDC Art. 49) */}
      <div className="rounded-xl border border-zinc-800 bg-[#111318] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#06B6D4]">
            Resumo Pré-Contratual & Garantias (CDC / Decreto nº 7.962/2013)
          </p>
          <span className="text-[11px] font-mono text-zinc-400">
            Gateway selecionado: {selectedProvider === 'pix' ? 'Pix (BRL)' : 'Stripe (Cartão)'}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-zinc-300">
          <div className="rounded-lg border border-zinc-800/80 bg-[#0D0F14] p-3">
            <p className="font-semibold text-white">Transparência de Valor e Ciclo</p>
            <p className="mt-1 text-zinc-400 leading-relaxed">
              O valor integral em Reais (BRL), desconto de cupom e validade do ciclo são exibidos antes da confirmação do pagamento.
            </p>
          </div>
          <div className="rounded-lg border border-zinc-800/80 bg-[#0D0F14] p-3">
            <p className="font-semibold text-white">Direito de Arrependimento (7 dias)</p>
            <p className="mt-1 text-zinc-400 leading-relaxed">
              Conforme o Art. 49 do CDC, você pode solicitar cancelamento e reembolso integral em até 7 dias corridos da contratação inicial.
            </p>
          </div>
          <div className="rounded-lg border border-zinc-800/80 bg-[#0D0F14] p-3">
            <p className="font-semibold text-white">Cancelamento sem Multas</p>
            <p className="mt-1 text-zinc-400 leading-relaxed">
              Cancele a recorrência a qualquer momento nesta página, sem fidelidade ou taxas ocultas.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-[11px] text-zinc-400 pt-1">
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(new CustomEvent('daxsites:open-legal', { detail: { doc: 'pagamentos' } }))
            }
            className="text-[#06B6D4] hover:underline cursor-pointer"
          >
            Ler Política de Pagamentos e Cancelamentos
          </button>
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(new CustomEvent('daxsites:open-legal', { detail: { doc: 'termos' } }))
            }
            className="text-[#06B6D4] hover:underline cursor-pointer"
          >
            Termos de Uso
          </button>
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(new CustomEvent('daxsites:open-legal', { detail: { doc: 'fornecedor' } }))
            }
            className="text-[#06B6D4] hover:underline cursor-pointer"
          >
            Identificação do Fornecedor
          </button>
        </div>
      </div>

      <PricingSection
        currentPlanSlug={user?.planSlug}
        initialCycle={pendingPlanIntent?.cycle}
        highlightedPlanSlug={pendingPlanIntent?.slug}
        onSelectPlan={(planSlug, cycle) => handleStartCheckout(planSlug, cycle)}
        showComparisonTable={false}
      />

      {/* Payment History + Receipts */}
      <div className="rounded-xl border border-zinc-800 bg-[#161921] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="font-display text-lg font-bold text-white">Histórico de pagamentos</h3>
          {gateways && (
            <p className="text-xs text-zinc-400">
              Pix: {gateways.pixConfigured ? 'Chave configurada' : 'Sandbox'} · Stripe:{' '}
              {gateways.stripeConfigured ? 'Produção/Live' : 'Sandbox'}
            </p>
          )}
        </div>

        {payments.length === 0 ? (
          <p className="text-xs text-zinc-400 py-4">
            Nenhuma transação registrada na sua conta.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-zinc-800">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-[#1B1F28]">
                <tr className="border-b border-zinc-800 text-xs text-zinc-300">
                  <th className="py-3 px-3">Data</th>
                  <th className="py-3 px-3">Gateway</th>
                  <th className="py-3 px-3">Plano</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Valor</th>
                  <th className="py-3 px-3 text-right">Comprovante</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {payments.map((pay) => (
                  <tr key={pay.id} className="hover:bg-[#1B1F28]/45 transition-colors">
                    <td className="py-3 px-3 text-xs font-mono text-zinc-300">
                      {new Date(pay.createdAt).toLocaleDateString('pt-BR')}
                    </td>
                    <td className="py-3 px-3 text-xs text-white">
                      {getPaymentProviderLabel(pay.provider)}
                    </td>
                    <td className="py-3 px-3 text-xs text-zinc-300 capitalize">
                      <span>
                        {pay.planSlug} ({pay.billingCycle === 'annual' ? 'Anual' : 'Mensal'})
                      </span>
                      {pay.couponCode && (
                        <span className="block text-[11px] font-mono text-emerald-300 uppercase">
                          Cupom {pay.couponCode} (-{formatCurrencyBrl(pay.discountCents || 0)})
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-xs font-mono text-[#06B6D4]">
                      {getPaymentStatusLabel(pay.status)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-white">
                      {formatCurrencyBrl(pay.amountCents)}
                    </td>
                    <td className="py-3 px-3 text-right">
                      {pay.status === 'approved' ? (
                        <button
                          type="button"
                          onClick={() => setReceiptPayment(pay)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#06B6D4] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          Ver recibo
                        </button>
                      ) : (
                        <span className="text-xs text-zinc-500">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Receipt / Comprovante */}
      <DaxModalShell
        open={Boolean(receiptPayment)}
        onClose={() => setReceiptPayment(null)}
        ariaLabel="Comprovante de pagamento"
        maxWidthClass="max-w-md"
      >
        {receiptPayment && (
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <p className="text-xs text-[#06B6D4]">Comprovante daxSites</p>
                <h3 className="font-display text-lg font-bold text-white">
                  Recibo #{receiptPayment.id}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Fechar recibo"
                onClick={() => setReceiptPayment(null)}
                className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs text-zinc-300 font-mono">
              <p>
                <span className="text-zinc-500">Assinante:</span> {user?.name} ({user?.email})
              </p>
              <p>
                <span className="text-zinc-500">Plano:</span>{' '}
                {receiptPayment.planSlug.toUpperCase()} (
                {receiptPayment.billingCycle === 'annual' ? 'Anual' : 'Mensal'})
              </p>
              <p>
                <span className="text-zinc-500">Gateway:</span>{' '}
                {getPaymentProviderLabel(receiptPayment.provider)}
              </p>
              {receiptPayment.couponCode && (
                <p>
                  <span className="text-zinc-500">Cupom:</span>{' '}
                  <span className="text-emerald-300">
                    {receiptPayment.couponCode} (-
                    {formatCurrencyBrl(receiptPayment.discountCents || 0)})
                  </span>
                </p>
              )}
              <p>
                <span className="text-zinc-500">Valor:</span>{' '}
                <strong className="text-emerald-400">
                  {formatCurrencyBrl(receiptPayment.amountCents)}
                </strong>
              </p>
              <p>
                <span className="text-zinc-500">TxID / Ref:</span>{' '}
                {receiptPayment.externalPaymentId || `#${receiptPayment.id}`}
              </p>
              <p>
                <span className="text-zinc-500">Data:</span>{' '}
                {new Date(receiptPayment.createdAt).toLocaleString('pt-BR')}
              </p>
              <p>
                <span className="text-zinc-500">Confirmação:</span>{' '}
                {receiptPayment.webhookVerified ? 'Webhook verificado' : 'Confirmado'}
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() =>
                  downloadMarkdownFile(
                    `recibo-daxsites-${receiptPayment.id}`,
                    buildReceiptMarkdown(receiptPayment)
                  )
                }
                className="dax-btn inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Baixar recibo .md
              </button>
            </div>
          </div>
        )}
      </DaxModalShell>
    </div>
  );
}
