import React, { useEffect, useId, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BarChart3,
  Check,
  Database,
  FileSearch,
  GitBranch,
  Globe,
  Layers,
  ShieldCheck,
  Sparkles,
  Users,
  Wand2,
} from 'lucide-react';
import { AppRoute } from './Navbar';
import { BillingCycle, PlanItem } from '../types/api';
import {
  DEFAULT_PLANS,
  calculateAnnualSavingsPercent,
  formatCurrencyBrl,
} from '../domain/plans';
import { trackFunnelEvent } from '../utils/funnel';
import {
  DAX_EASE,
  DAX_SPRING_SNAPPY,
  DaxMagneticButton,
  DaxReveal,
  DaxSpotlightCard,
  DaxStaggerGrid,
  DaxStaggerItem,
} from './motion/MotionPrimitives';

interface PlanShowcaseViewProps {
  slug: 'starter' | 'studio';
  onNavigate: (route: AppRoute, hash?: string) => void;
  onSelectPlan: (planSlug: string, cycle: BillingCycle) => void;
  currentPlanSlug?: string;
}

const STARTER_USE_CASES = [
  {
    icon: Wand2,
    title: 'Melhorador de Prompts em 9 Seções',
    desc: 'Transforme instruções vagas em especificações organizadas com contexto, restrições e critérios de saída.',
  },
  {
    icon: Sparkles,
    title: 'Melhorador de Respostas Fiel',
    desc: 'Refine clareza, tom e formatação em 7 modos sem inventar números ou alterar fatos do texto original.',
  },
  {
    icon: Layers,
    title: 'Projetos e Histórico na Nuvem',
    desc: 'Organize prompts por projeto, favorite versões recorrentes e reutilize modelos iniciais da Biblioteca.',
  },
  {
    icon: ShieldCheck,
    title: 'Scanner de Dados Pessoais (LGPD)',
    desc: 'Alerta preventivo em tempo real ao colar CPF, e-mail, token ou senha acidentalmente antes de enviar.',
  },
];

const STUDIO_CAPABILITIES = [
  {
    icon: Globe,
    title: 'Creator Sites Exclusivo (IA Web Studio)',
    desc: 'Descreva qualquer site em linguagem natural e gere projetos completos multi-página em HTML, CSS e JS com preview responsivo ao vivo, edição por IA, histórico e exportação .zip.',
  },
  {
    icon: Database,
    title: 'Retenção Auditável de 365 Dias',
    desc: 'Um ano inteiro de histórico pesquisável no PostgreSQL para auditoria, reutilização e continuidade de grandes projetos.',
  },
  {
    icon: Users,
    title: 'Escala para Times e Operação Contínua',
    desc: '1.500 execuções mensais no DAX AI Engine — 6× a capacidade do plano PRO e 60× a do Starter.',
  },
  {
    icon: GitBranch,
    title: 'Playground A/B + Snapshots Ilimitados',
    desc: 'Compare abordagens lado a lado, salve snapshots com diff linha a linha e restaure versões anteriores em 1 clique.',
  },
];

export function PlanShowcaseView({
  slug,
  onNavigate,
  onSelectPlan,
  currentPlanSlug,
}: PlanShowcaseViewProps) {
  const [plans, setPlans] = useState<PlanItem[]>(DEFAULT_PLANS as unknown as PlanItem[]);
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const toggleGroupId = useId();

  useEffect(() => {
    trackFunnelEvent({
      eventType: 'landing_view',
      planSlug: slug,
      source: `${slug}_showcase`,
    });
    let active = true;
    fetch('/api/plans')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.plans?.length) {
          setPlans(data.plans);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [slug]);

  const starterPlan = plans.find((p) => p.slug === 'starter') ?? DEFAULT_PLANS[0];
  const proPlan = plans.find((p) => p.slug === 'pro') ?? DEFAULT_PLANS[1];
  const studioPlan = plans.find((p) => p.slug === 'studio') ?? DEFAULT_PLANS[2];

  const activePlan = slug === 'starter' ? starterPlan : studioPlan;
  const isStarter = slug === 'starter';
  const displayCents =
    cycle === 'annual' ? activePlan.annualMonthlyPriceCents : activePlan.monthlyPriceCents;
  const annualSavings = calculateAnnualSavingsPercent(activePlan);
  const isCurrent = currentPlanSlug === activePlan.slug;
  const capabilities = isStarter ? STARTER_USE_CASES : STUDIO_CAPABILITIES;

  const costPerExecutionCents =
    activePlan.monthlyLimit > 0 && displayCents > 0
      ? Math.round(displayCents / activePlan.monthlyLimit)
      : 0;

  return (
    <main>
      {/* Tier Switcher Header Strip */}
      <section className="border-b border-zinc-800/85 bg-[#111318]">
        <div className="mx-auto max-w-[1200px] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-zinc-400 mr-2">Explorar planos:</span>
            {[
              { key: 'starter' as const, label: `Starter (${starterPlan.monthlyLimit}/mês)` },
              { key: 'pro' as const, label: `PRO (${proPlan.monthlyLimit}/mês)` },
              { key: 'studio' as const, label: `Studio (${studioPlan.monthlyLimit}/mês)` },
            ].map((tier) => {
              const selected = tier.key === slug;
              return (
                <button
                  key={tier.key}
                  type="button"
                  onClick={() => onNavigate(tier.key)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#2563EB] text-white'
                      : 'border border-zinc-700/80 bg-[#1B1F28] text-zinc-300 hover:bg-[#242934] hover:border-zinc-500 hover:text-white'
                  }`}
                >
                  {tier.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('pricing')}
            className="text-xs font-medium text-[#06B6D4] hover:underline cursor-pointer"
          >
            Ver tabela comparativa completa →
          </button>
        </div>
      </section>

      {/* Hero Section */}
      <section className="relative pt-14 pb-20 border-b border-zinc-800/80 overflow-hidden">
        <div aria-hidden="true" className="dax-aurora-mesh absolute -top-24 inset-x-0 h-[480px] z-0" />
        <div className="relative z-10 mx-auto max-w-[1200px] px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: DAX_EASE }}
              className="text-xs font-semibold uppercase tracking-[0.14em] text-[#06B6D4]"
            >
              {isStarter
                ? `Plano Starter · ${activePlan.monthlyLimit} execuções mensais · Gratuito`
                : `Plano Studio · ${activePlan.monthlyLimit} execuções mensais · Alta Escala`}
            </motion.p>

            <motion.h1
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, delay: 0.04, ease: DAX_EASE }}
              className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white leading-[1.08]"
            >
              {isStarter
                ? 'Comece na engenharia de prompts sem custo e sem cartão.'
                : 'Crie sites completos com IA no Creator Sites e escale até 1.500 execuções mensais.'}
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, delay: 0.08, ease: DAX_EASE }}
              className="text-base sm:text-lg text-zinc-300 leading-relaxed max-w-2xl"
            >
              {isStarter
                ? `Com ${activePlan.monthlyLimit} execuções por mês e retenção de ${activePlan.historyRetentionDays} dias, o Starter coloca o Melhorador de Prompts e o Melhorador de Respostas à sua disposição desde o primeiro acesso.`
                : `O único plano com acesso ao Creator Sites (gerador de sites multi-página com preview ao vivo, edição iterativa, publicação em link e exportação ZIP), além de ${activePlan.monthlyLimit} execuções mensais e ${activePlan.historyRetentionDays} dias de histórico.`}
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, delay: 0.12, ease: DAX_EASE }}
              className="flex flex-wrap items-center gap-4"
            >
              <DaxMagneticButton
                type="button"
                disabled={isCurrent}
                onClick={() => onSelectPlan(activePlan.slug, cycle)}
                className="dax-btn dax-btn-primary inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer"
              >
                {isCurrent
                  ? `Você já está no ${activePlan.name}`
                  : isStarter
                    ? 'Criar conta gratuita Starter'
                    : `Assinar ${activePlan.name} agora`}
                {!isCurrent && <ArrowRight className="h-4 w-4" />}
              </DaxMagneticButton>

              <button
                type="button"
                onClick={() => onNavigate('pro')}
                className="dax-btn rounded-lg border border-zinc-700/85 bg-[#1B1F28] px-5 py-3.5 text-sm font-semibold text-zinc-200 hover:bg-[#242934] hover:border-[#06B6D4] hover:text-white cursor-pointer"
              >
                Comparar com o Plano PRO
              </button>
            </motion.div>
          </div>

          {/* Commercial Summary Card */}
          <div className="lg:col-span-5">
            <DaxSpotlightCard
              tilt
              maxTiltDeg={1.6}
              className="rounded-xl border border-[#2563EB]/60 bg-[#161921] p-7 space-y-6"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-bold text-white">{activePlan.name}</h2>
                  <p className="text-xs text-zinc-400 mt-1">{activePlan.tagline}</p>
                </div>
                {!isStarter && (
                  <div className="inline-flex rounded-lg border border-zinc-800 bg-[#0D0F14] p-0.5 text-[11px]">
                    {(['monthly', 'annual'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setCycle(opt)}
                          className={`relative rounded px-2.5 py-1 font-medium cursor-pointer ${
                          cycle === opt ? 'text-white' : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {cycle === opt && (
                          <motion.span
                            layoutId={`showcase-cycle-${toggleGroupId}`}
                            transition={DAX_SPRING_SNAPPY}
                            className="absolute inset-0 rounded bg-[#2563EB]"
                          />
                        )}
                        <span className="relative z-10">{opt === 'monthly' ? 'Mensal' : 'Anual'}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="pb-5 border-b border-zinc-800">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono text-4xl font-bold text-white tabular-nums">
                    {displayCents === 0 ? 'Gratuito' : formatCurrencyBrl(displayCents)}
                  </span>
                  {displayCents > 0 && <span className="text-sm text-zinc-400">/mês</span>}
                </div>
                <p className="mt-1.5 text-xs text-zinc-400 tabular-nums">
                  {displayCents === 0
                    ? 'Acesso imediato · Zero compromisso de cartão'
                    : cycle === 'annual'
                      ? `Cobrança anual · Economia de ${annualSavings}%`
                      : `Pix instantâneo ou cartão Stripe · ~${formatCurrencyBrl(costPerExecutionCents)} por execução`}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
                <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3">
                  <p className="text-zinc-400">Capacidade mensal</p>
                  <p className="font-mono text-lg font-bold text-white mt-0.5">
                    {activePlan.monthlyLimit} execuções
                  </p>
                </div>
                <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3">
                  <p className="text-zinc-400">Histórico salvo</p>
                  <p className="font-mono text-lg font-bold text-[#06B6D4] mt-0.5">
                    {activePlan.historyRetentionDays} dias
                  </p>
                </div>
              </div>

              <ul className="space-y-2.5 text-sm text-zinc-200">
                {activePlan.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <Check className="h-4 w-4 text-[#06B6D4] shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </DaxSpotlightCard>
          </div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section className="py-16 border-b border-zinc-800/80 bg-[#111318]">
        <div className="mx-auto max-w-[1200px] px-6">
          <DaxReveal blur className="max-w-2xl mb-10">
            <p className="text-xs font-medium tracking-wide text-[#06B6D4] mb-2">
              Arquitetura do Plano {activePlan.name}
            </p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-white">
              {isStarter
                ? 'Tudo o que você recebe para validar seus primeiros prompts'
                : 'Infraestrutura pensada para uso comercial contínuo'}
            </h2>
          </DaxReveal>

          <DaxStaggerGrid className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {capabilities.map((item) => {
              const Icon = item.icon;
              return (
                <DaxStaggerItem key={item.title} variant="scale">
                  <DaxSpotlightCard
                    tilt
                    maxTiltDeg={1.6}
                    className="h-full rounded-xl border border-zinc-800 bg-[#161921] p-6"
                  >
                    <Icon className="h-5 w-5 text-[#06B6D4] mb-3" />
                    <h3 className="font-display text-lg font-bold text-white">{item.title}</h3>
                    <p className="mt-2 text-sm text-zinc-300 leading-relaxed">{item.desc}</p>
                  </DaxSpotlightCard>
                </DaxStaggerItem>
              );
            })}
          </DaxStaggerGrid>
        </div>
      </section>

      {/* Tier Comparison Strip */}
      <section className="py-16">
        <div className="mx-auto max-w-[1200px] px-6">
          <DaxReveal className="rounded-xl border border-zinc-800 bg-[#161921] p-7 sm:p-9 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="max-w-2xl space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-[#06B6D4]">
                <BarChart3 className="h-4 w-4" />
                <span>Comparativo direto de escala</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-white">
                {isStarter
                  ? `Pronto para crescer? O plano PRO multiplica seu limite por ${Math.round(
                      proPlan.monthlyLimit / Math.max(1, starterPlan.monthlyLimit)
                    )}×`
                  : `Precisa testar antes? Experimente a plataforma no Starter gratuito ou PRO (${proPlan.monthlyLimit}/mês)`}
              </h2>
              <p className="text-sm text-zinc-300 leading-relaxed">
                {isStarter
                  ? `Enquanto o Starter oferece ${starterPlan.monthlyLimit} execuções mensais gratuitas, o PRO libera ${proPlan.monthlyLimit} execuções, Prompt Master (10 áreas), Analisador 0–100 e AI Playground.`
                  : `Você pode iniciar gratuitamente no Starter (${starterPlan.monthlyLimit}/mês) e evoluir para PRO (${proPlan.monthlyLimit}/mês) ou Studio (${studioPlan.monthlyLimit}/mês) quando a demanda exigir, sem perder projetos salvos.`}
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate(isStarter ? 'pro' : 'starter')}
                className="dax-btn rounded-lg border border-zinc-700 bg-[#1B1F28] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#242934] hover:border-[#06B6D4] cursor-pointer"
              >
                {isStarter ? 'Conhecer Plano PRO' : 'Ver Plano Starter'}
              </button>
              <DaxMagneticButton
                type="button"
                disabled={isCurrent}
                onClick={() => onSelectPlan(activePlan.slug, cycle)}
                className="dax-btn dax-btn-primary rounded-lg bg-[#2563EB] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer"
              >
                {isCurrent ? 'Plano atual' : `Escolher ${activePlan.name}`}
              </DaxMagneticButton>
            </div>
          </DaxReveal>
        </div>
      </section>
    </main>
  );
}
