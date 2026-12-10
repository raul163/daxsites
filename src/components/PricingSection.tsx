import React, { useEffect, useId, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, CreditCard, Minus, QrCode, RefreshCw, ShieldCheck } from 'lucide-react';
import { BillingCycle, PlanItem } from '../types/api';
import { calculateAnnualSavingsPercent, formatCurrencyBrl } from '../domain/plans';
import {
  DAX_EASE,
  DAX_SPRING_SNAPPY,
  DaxMagneticButton,
  DaxReveal,
  DaxSkeletonCard,
  DaxSpotlightCard,
  DaxStaggerGrid,
  DaxStaggerItem,
} from './motion/MotionPrimitives';

interface PricingSectionProps {
  onSelectPlan: (planSlug: string, cycle: BillingCycle) => void;
  onOpenProPage?: () => void;
  onOpenPlanPage?: (planSlug: 'starter' | 'pro' | 'studio') => void;
  currentPlanSlug?: string;
  initialCycle?: BillingCycle;
  highlightedPlanSlug?: string;
  showComparisonTable?: boolean;
}

export function PricingSection({
  onSelectPlan,
  onOpenProPage,
  onOpenPlanPage,
  currentPlanSlug,
  initialCycle = 'monthly',
  highlightedPlanSlug,
  showComparisonTable = true,
}: PricingSectionProps) {
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cycle, setCycle] = useState<BillingCycle>(initialCycle);
  const toggleGroupId = useId();

  useEffect(() => {
    setCycle(initialCycle);
  }, [initialCycle]);

  const fetchPlans = async (signal?: { active: boolean }) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/plans');
      if (!res.ok) throw new Error('Falha ao carregar os planos.');
      const data = await res.json();
      if (!signal || signal.active) {
        setPlans(data.plans || []);
        setError(null);
      }
    } catch (err) {
      if (!signal || signal.active) {
        setError(err instanceof Error ? err.message : 'Erro ao carregar planos.');
      }
    } finally {
      if (!signal || signal.active) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    const signal = { active: true };
    fetchPlans(signal);
    return () => {
      signal.active = false;
    };
  }, []);

  const toolNames: Record<string, string> = {
    prompt_enhancer: 'Melhorador de Prompts',
    response_enhancer: 'Melhorador de Respostas',
    prompt_master: 'Prompt Master (10 áreas)',
    prompt_analyzer: 'Analisador de Prompts (0–100)',
  };

  return (
    <section id="planos" className="py-20 border-t border-zinc-800/80">
      <div className="mx-auto max-w-[1200px] px-6">
        <DaxReveal blur className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-12">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-wide text-[#06B6D4] mb-2">
              Planos e Assinaturas
            </p>
            <h2 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-white">
              Planos transparentes para cada nível de produção
            </h2>
            <p className="mt-3 text-base text-zinc-300 leading-relaxed">
              Preços e limites gerenciados em tempo real no banco de dados, com pagamento via Pix
              instantâneo ou cartão no Stripe e cancelamento disponível a qualquer momento.
            </p>
          </div>

          {/* Segmented billing toggle */}
          <div
            role="group"
            aria-label="Ciclo de cobrança"
            className="inline-flex max-w-full items-center gap-1 rounded-lg border border-zinc-800 bg-[#111318] p-1 self-start"
          >
            {(['monthly', 'annual'] as const).map((option) => {
              const active = cycle === option;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => setCycle(option)}
                  className={`relative rounded-md px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-white' : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId={`pricing-cycle-${toggleGroupId}`}
                      transition={DAX_SPRING_SNAPPY}
                      className="absolute inset-0 rounded-md bg-[#2563EB]"
                    />
                  )}
                  <span className="relative z-10">
                    {option === 'monthly' ? 'Cobrança mensal' : 'Cobrança anual'}
                  </span>
                </button>
              );
            })}
          </div>
        </DaxReveal>

        <DaxReveal delay={0.04} className="mb-8 grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-zinc-800 bg-[#161921] p-4 text-xs text-zinc-300">
          <div className="flex items-center gap-2.5">
            <QrCode className="h-4 w-4 text-[#06B6D4] shrink-0" aria-hidden="true" />
            <span>
              <strong className="text-white">Pix Instantâneo:</strong> QR Code Banco Central e Copia e Cola
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <CreditCard className="h-4 w-4 text-[#2563EB] shrink-0" aria-hidden="true" />
            <span>
              <strong className="text-white">Cartão Stripe:</strong> Assinatura recorrente automatizada
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span>
              <strong className="text-white">Sem fidelidade:</strong> Cancele no painel quando quiser
            </span>
          </div>
        </DaxReveal>

        {loading && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[0, 1, 2].map((idx) => (
              <DaxSkeletonCard key={idx} className="h-[420px]" />
            ))}
          </div>
        )}

        {error && !loading && (
          <div className="rounded-xl border border-red-500/30 bg-red-950/20 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm text-red-200">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => fetchPlans()}
              className="dax-btn inline-flex items-center gap-2 rounded-lg border border-red-500/40 px-4 py-2 text-xs font-semibold text-white hover:bg-red-950/50 cursor-pointer self-start sm:self-auto"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Tentar novamente
            </button>
          </div>
        )}

        {!loading && !error && (
          <DaxStaggerGrid className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            {plans.map((plan) => {
              const displayCents =
                cycle === 'annual' ? plan.annualMonthlyPriceCents : plan.monthlyPriceCents;
              const annualTotal = plan.annualMonthlyPriceCents * 12;
              const savingsPct = calculateAnnualSavingsPercent(plan);
              const isCurrent = currentPlanSlug === plan.slug;
              const isHighlighted = highlightedPlanSlug === plan.slug;
              const isProCard = plan.slug === 'pro';
              const isFeatured = isHighlighted || plan.isRecommended || isProCard;

              return (
                <DaxStaggerItem key={plan.slug} variant="scale" className="flex">
                  <DaxSpotlightCard
                    tilt
                    maxTiltDeg={1.8}
                    className={`w-full rounded-xl p-7 border ${
                      isHighlighted
                        ? 'border-[#06B6D4] bg-gradient-to-b from-[#0E1E3A] to-[#13161E] ring-1 ring-[#06B6D4]/40 shadow-[0_20px_50px_-24px_rgba(6,182,212,0.42)]'
                        : isProCard || plan.isRecommended
                          ? 'border-[#06B6D4]/75 bg-gradient-to-b from-[#0E1E3A] to-[#13161E] shadow-[0_24px_56px_-26px_rgba(6,182,212,0.38)]'
                          : 'border-zinc-800 bg-[#161921]'
                    }`}
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-3">
                        <h3 className="font-display text-xl font-bold text-white">{plan.name}</h3>
                        {isHighlighted ? (
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#06B6D4] whitespace-nowrap shrink-0">
                            Selecionado
                          </span>
                        ) : isProCard ? (
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#06B6D4] whitespace-nowrap shrink-0">
                            PARA QUEM USA MAIS
                          </span>
                        ) : plan.isRecommended ? (
                          <span className="text-xs font-semibold text-[#06B6D4] whitespace-nowrap shrink-0">
                            Recomendado
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-2 text-sm text-zinc-300 leading-relaxed min-h-[44px]">
                        {plan.tagline}
                      </p>

                      <div className="mt-6 pb-6 border-b border-zinc-800/90">
                        <AnimatePresence mode="wait">
                          <motion.div
                            key={`${plan.slug}-${cycle}`}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.18, ease: DAX_EASE }}
                          >
                            <div className="flex items-baseline gap-1.5">
                              <span className="font-mono text-3xl font-bold text-white tabular-nums">
                                {displayCents === 0 ? 'Gratuito' : formatCurrencyBrl(displayCents)}
                              </span>
                              {displayCents > 0 && (
                                <span className="text-sm text-zinc-400">/mês</span>
                              )}
                            </div>
                            <p className="mt-1.5 text-xs text-zinc-400 tabular-nums min-h-[18px]">
                              {displayCents === 0
                                ? 'Sem cartão de crédito para começar'
                                : cycle === 'annual'
                                  ? `Total anual de ${formatCurrencyBrl(annualTotal)}${savingsPct > 0 ? ` · Economia de ${savingsPct}%` : ''}`
                                  : 'Cobrança mensal recorrente'}
                            </p>
                          </motion.div>
                        </AnimatePresence>
                      </div>

                      <div className="mt-5 space-y-2 text-xs text-zinc-300 tabular-nums">
                        <p>
                          Limite mensal:{' '}
                          <strong className="text-white font-mono">{plan.monthlyLimit}</strong>{' '}
                          execuções{isProCard ? ' (10× o Starter)' : ''}
                        </p>
                        <p>
                          Retenção do histórico:{' '}
                          <strong className="text-white font-mono">
                            {plan.historyRetentionDays} dias
                          </strong>
                        </p>
                      </div>

                      <ul className="mt-6 space-y-3 text-sm text-zinc-200">
                        {plan.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2.5">
                            <Check className="h-4 w-4 text-[#06B6D4] shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-8 pt-6 border-t border-zinc-800/90 space-y-2.5">
                      {isFeatured && !isCurrent ? (
                        <DaxMagneticButton
                          type="button"
                          onClick={() => onSelectPlan(plan.slug, cycle)}
                          className="dax-btn dax-btn-primary w-full rounded-lg bg-[#2563EB] px-4 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap cursor-pointer"
                        >
                          {displayCents === 0
                            ? 'Começar no Starter'
                            : isHighlighted
                              ? `Continuar com ${plan.name}`
                              : isProCard
                                ? 'ESCOLHER PLANO PRO'
                                : `Assinar plano ${plan.name}`}
                        </DaxMagneticButton>
                      ) : (
                        <button
                          type="button"
                          disabled={isCurrent}
                          onClick={() => onSelectPlan(plan.slug, cycle)}
                          className={`dax-btn w-full rounded-lg px-4 py-3 text-sm font-semibold whitespace-nowrap cursor-pointer ${
                            isCurrent
                              ? 'border border-zinc-700 bg-zinc-800/60 text-zinc-400 cursor-default'
                              : 'border border-zinc-700/85 bg-[#1B1F28] text-white hover:bg-[#242934] hover:border-zinc-500'
                          }`}
                        >
                          {isCurrent
                            ? 'Plano atual'
                            : displayCents === 0
                              ? 'Começar no Starter'
                              : `Assinar plano ${plan.name}`}
                        </button>
                      )}
                      {(isProCard && onOpenProPage) ||
                      (onOpenPlanPage &&
                        (plan.slug === 'starter' ||
                          plan.slug === 'pro' ||
                          plan.slug === 'studio')) ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              onOpenPlanPage &&
                              (plan.slug === 'starter' ||
                                plan.slug === 'pro' ||
                                plan.slug === 'studio')
                            ) {
                              onOpenPlanPage(plan.slug);
                            } else if (onOpenProPage) {
                              onOpenProPage();
                            }
                          }}
                          className="w-full text-center text-xs font-medium text-[#06B6D4] hover:underline cursor-pointer"
                        >
                          {isProCard
                            ? 'Ver página detalhada e calculadora PRO →'
                            : `Explorar detalhes do plano ${plan.name} →`}
                        </button>
                      ) : null}
                    </div>
                  </DaxSpotlightCard>
                </DaxStaggerItem>
              );
            })}
          </DaxStaggerGrid>
        )}

        {/* Comparison Matrix */}
        {showComparisonTable && !loading && !error && plans.length > 0 && (
          <DaxReveal delay={0.08} className="mt-14 overflow-x-auto rounded-xl border border-zinc-800 bg-[#161921]">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#1B1F28]">
                <tr className="border-b border-zinc-800 text-xs font-semibold text-zinc-300">
                  <th className="py-4 px-5">Recurso implementado</th>
                  {plans.map((p) => (
                    <th key={p.slug} className="py-4 px-5 text-right">
                      {p.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80 text-sm">
                <tr>
                  <td className="py-3.5 px-5 text-zinc-200">Execuções mensais no DAX AI Engine</td>
                  {plans.map((p) => (
                    <td key={p.slug} className="py-3.5 px-5 text-right font-mono tabular-nums text-white">
                      {p.monthlyLimit}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 px-5 text-zinc-200">Retenção de histórico no painel</td>
                  {plans.map((p) => (
                    <td key={p.slug} className="py-3.5 px-5 text-right font-mono tabular-nums text-white">
                      {p.historyRetentionDays} dias
                    </td>
                  ))}
                </tr>
                {(['prompt_enhancer', 'response_enhancer', 'prompt_master', 'prompt_analyzer'] as const).map(
                  (toolKey) => (
                    <tr key={toolKey}>
                      <td className="py-3.5 px-5 text-zinc-200">{toolNames[toolKey]}</td>
                      {plans.map((p) => {
                        const included = p.allowedTools.includes(toolKey);
                        return (
                          <td key={p.slug} className="py-3.5 px-5 text-right">
                            {included ? (
                              <span className="inline-flex items-center justify-end gap-1.5 text-[#06B6D4]">
                                <Check className="h-4 w-4" aria-hidden="true" />
                                <span className="text-xs">Incluído</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center justify-end gap-1.5 text-zinc-500">
                                <Minus className="h-4 w-4" aria-hidden="true" />
                                <span className="text-xs">Não incluído</span>
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  )
                )}
                <tr>
                  <td className="py-3.5 px-5 text-zinc-200">
                    Creator Sites (Gerador de sites por IA + Export ZIP)
                  </td>
                  {plans.map((p) => {
                    const isStudio = p.slug === 'studio';
                    return (
                      <td key={p.slug} className="py-3.5 px-5 text-right">
                        {isStudio ? (
                          <span className="inline-flex items-center justify-end gap-1.5 text-[#06B6D4] font-semibold">
                            <Check className="h-4 w-4" aria-hidden="true" />
                            <span className="text-xs">Exclusivo</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center justify-end gap-1.5 text-zinc-500">
                            <Minus className="h-4 w-4" aria-hidden="true" />
                            <span className="text-xs">Studio</span>
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </DaxReveal>
        )}

        <p className="mt-6 text-xs text-zinc-400 leading-relaxed">
          Renovação e cancelamento: assinaturas pagas são liberadas somente após confirmação via
          webhook do gateway de pagamento (Pix ou Stripe). Você pode cancelar sua assinatura
          a qualquer momento diretamente na aba Meu Plano no painel, retornando ao plano Starter sem
          multas.
        </p>
      </div>
    </section>
  );
}
