import React, { useEffect, useId, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  Calculator,
  Check,
  Copy,
  FileSearch,
  FolderKanban,
  GitBranch,
  Layers,
  Minus,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { AppRoute } from './Navbar';
import { MarkdownRenderer } from './MarkdownRenderer';
import { BillingCycle, DetailLevel, PlanItem, SiteConfig, ToolId } from '../types/api';
import {
  DEFAULT_PLANS,
  PRO_POSITIONING_COPY,
  formatCurrencyBrl,
  recommendPlanByUsage,
} from '../domain/plans';
import { trackFunnelEvent } from '../utils/funnel';
import {
  DAX_EASE,
  DAX_SPRING_SNAPPY,
  DaxMagneticButton,
  DaxProcessingState,
  DaxReveal,
  DaxSpinner,
  DaxSpotlightCard,
  DaxStaggerGrid,
  DaxStaggerItem,
} from './motion/MotionPrimitives';

interface ProLandingPageProps {
  onNavigate: (route: AppRoute, hash?: string) => void;
  onSelectPlan: (planSlug: string, cycle: BillingCycle) => void;
  currentPlanSlug?: string;
}

const PRO_NICHE_DEMOS: {
  id: string;
  label: string;
  tool: ToolId;
  category?: string;
  prompt: string;
}[] = [
  {
    id: 'sites',
    label: 'Criação de sites',
    tool: 'prompt_master',
    category: 'Desenvolvimento de sites',
    prompt: 'Crie uma arquitetura de landing page B2B para consultoria financeira com formulário validado e tabela de planos.',
  },
  {
    id: 'dev',
    label: 'Programação',
    tool: 'prompt_master',
    category: 'Programação',
    prompt: 'Projete uma API REST em Node.js e PostgreSQL com autenticação JWT, paginação por cursor e testes automatizados.',
  },
  {
    id: 'games',
    label: 'Criação de jogos',
    tool: 'prompt_master',
    category: 'Criação de jogos',
    prompt: 'Elabore o Game Design Document enxuto de um jogo 2D roguelike de plataforma com progressão de habilidades.',
  },
  {
    id: 'marketing',
    label: 'Marketing',
    tool: 'prompt_master',
    category: 'Marketing',
    prompt: 'Estruture um funil de lançamento de 14 dias para um curso online de produtividade com IA.',
  },
  {
    id: 'business',
    label: 'Negócios',
    tool: 'prompt_analyzer',
    prompt: 'Quero uma estratégia para minha empresa vender mais online usando inteligência artificial.',
  },
  {
    id: 'automation',
    label: 'Automação',
    tool: 'prompt_master',
    category: 'Automação',
    prompt: 'Crie um fluxo de automação conectando formulário de leads ao CRM, disparo de e-mail e fila de retentativas.',
  },
  {
    id: 'design',
    label: 'Design',
    tool: 'prompt_enhancer',
    prompt: 'Defina um sistema de design dark premium com hierarquia tipográfica, estados de foco e contraste WCAG AA.',
  },
  {
    id: 'apps',
    label: 'Criação de aplicativos',
    tool: 'prompt_master',
    category: 'Criação de aplicativos',
    prompt: 'Especifique um aplicativo mobile de finanças pessoais com modo offline, sincronização e alertas de metas.',
  },
];

const PRO_CAPABILITIES = [
  {
    icon: Wand2,
    title: 'Prompt Master (10 Especialidades)',
    desc: 'Blueprints técnicos com variáveis editáveis para Programação, Sites, Jogos, Marketing, Negócios, Estudos, Automação, IA, Design e Apps.',
  },
  {
    icon: FileSearch,
    title: 'Analisador 0–100 + Pro Prompt Score',
    desc: 'Auditoria completa antes da execução com nota por dimensão (Clareza, Contexto, Especificidade, Prontidão) e reescrita automática.',
  },
  {
    icon: FolderKanban,
    title: 'Prompt Builder Guiado & Coleções',
    desc: 'Monte prompts estruturados passo a passo e organize seus projetos por cliente, campanha ou nicho em coleções personalizadas.',
  },
  {
    icon: GitBranch,
    title: 'Controle de Versões & AI Playground',
    desc: 'Salve histórico de evoluções com restauração em 1 clique e compare duas variantes lado a lado no AI Playground em tempo real.',
  },
];

export function ProLandingPage({
  onNavigate,
  onSelectPlan,
  currentPlanSlug,
}: ProLandingPageProps) {
  const [plans, setPlans] = useState<PlanItem[]>(DEFAULT_PLANS as unknown as PlanItem[]);
  const [siteConfig, setSiteConfig] = useState<SiteConfig | null>(null);
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [estimatedExecutions, setEstimatedExecutions] = useState(110);
  const [needsProTools, setNeedsProTools] = useState(true);
  const [selectedNicheId, setSelectedNicheId] = useState(PRO_NICHE_DEMOS[0].id);
  const [demoInput, setDemoInput] = useState(PRO_NICHE_DEMOS[0].prompt);
  const [demoTool, setDemoTool] = useState<ToolId>(PRO_NICHE_DEMOS[0].tool);
  const [demoCategory, setDemoCategory] = useState<string | undefined>(PRO_NICHE_DEMOS[0].category);
  const [demoDetail, setDemoDetail] = useState<DetailLevel>('balanced');
  const [demoOutput, setDemoOutput] = useState('');
  const [demoModel, setDemoModel] = useState<string | null>(null);
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [demoCopied, setDemoCopied] = useState(false);
  const [calculatorTracked, setCalculatorTracked] = useState(false);

  const cycleGroupId = useId();

  useEffect(() => {
    trackFunnelEvent({ eventType: 'pro_page_view', planSlug: 'pro', source: 'pro_landing' });
    let active = true;
    Promise.all([
      fetch('/api/plans').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/site-config').then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([plansRes, cfgRes]) => {
        if (!active) return;
        if (plansRes?.plans?.length) setPlans(plansRes.plans);
        if (cfgRes) setSiteConfig(cfgRes);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const starterPlan = plans.find((p) => p.slug === 'starter') ?? DEFAULT_PLANS[0];
  const proPlan = plans.find((p) => p.slug === 'pro') ?? DEFAULT_PLANS[1];
  const studioPlan = plans.find((p) => p.slug === 'studio') ?? DEFAULT_PLANS[2];

  const recommendation = useMemo(
    () => recommendPlanByUsage(estimatedExecutions, plans, needsProTools),
    [estimatedExecutions, plans, needsProTools]
  );

  const proDisplayCents =
    cycle === 'annual' ? proPlan.annualMonthlyPriceCents : proPlan.monthlyPriceCents;

  const handleNichePick = (item: (typeof PRO_NICHE_DEMOS)[number]) => {
    setSelectedNicheId(item.id);
    setDemoInput(item.prompt);
    setDemoTool(item.tool);
    setDemoCategory(item.category);
  };

  const handleSliderChange = (value: number) => {
    setEstimatedExecutions(value);
    if (!calculatorTracked) {
      setCalculatorTracked(true);
      trackFunnelEvent({ eventType: 'calculator_used', planSlug: 'pro', source: 'pro_page' });
    }
  };

  const runProDemo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!demoInput.trim() || demoLoading) return;
    setDemoLoading(true);
    setDemoError(null);
    try {
      const res = await fetch('/api/ai/demo', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          inputText: demoInput,
          tool: demoTool,
          detailLevel: demoDetail,
          category: demoCategory,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao executar demonstração.');
      setDemoOutput(data.outputText || '');
      setDemoModel(data.modelUsed || null);
    } catch (err) {
      setDemoError(err instanceof Error ? err.message : 'Erro ao conectar ao DAX AI Engine.');
    } finally {
      setDemoLoading(false);
    }
  };

  const copyOutput = async () => {
    if (!demoOutput) return;
    try {
      await navigator.clipboard.writeText(demoOutput);
      setDemoCopied(true);
      setTimeout(() => setDemoCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const isAlreadyPro = currentPlanSlug === 'pro' || currentPlanSlug === 'studio';

  return (
    <main>
      {/* Tier Switcher Strip */}
      <section className="border-b border-zinc-800/85 bg-[#111318]">
        <div className="mx-auto max-w-[1200px] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-zinc-400 mr-2">Explorar planos:</span>
            <button
              type="button"
              onClick={() => onNavigate('starter')}
              className="rounded-lg border border-zinc-700/80 bg-[#1B1F28] px-3.5 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-[#242934] hover:border-zinc-500 hover:text-white cursor-pointer"
            >
              Starter ({starterPlan.monthlyLimit}/mês)
            </button>
            <button
              type="button"
              onClick={() => onNavigate('pro')}
              className="rounded-lg bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              PRO ({proPlan.monthlyLimit}/mês)
            </button>
            <button
              type="button"
              onClick={() => onNavigate('studio')}
              className="rounded-lg border border-zinc-700/80 bg-[#1B1F28] px-3.5 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-[#242934] hover:border-zinc-500 hover:text-white cursor-pointer"
            >
              Studio ({studioPlan.monthlyLimit}/mês)
            </button>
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

      {/* 1. Hero Estratégico do PRO */}
      <section className="relative pt-14 pb-20 border-b border-zinc-800/80 overflow-hidden">
        <div aria-hidden="true" className="dax-aurora-mesh absolute -top-24 inset-x-0 h-[520px] z-0" />
        <div className="relative z-10 mx-auto max-w-[1200px] px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: DAX_EASE }}
              className="text-xs font-semibold uppercase tracking-[0.14em] text-[#06B6D4]"
            >
              DAXSites PRO · {proPlan.monthlyLimit} execuções mensais · Para quem usa mais
            </motion.p>

            <motion.h1
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.06, ease: DAX_EASE }}
              className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white leading-[1.08]"
            >
              {siteConfig?.proHeroHeadline ||
                'Mais possibilidades. Mais produtividade. Mais DAXSites.'}
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, delay: 0.14, ease: DAX_EASE }}
              className="text-base sm:text-lg text-zinc-300 leading-relaxed max-w-2xl"
            >
              {siteConfig?.proBannerText || PRO_POSITIONING_COPY}
            </motion.p>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <DaxMagneticButton
                type="button"
                onClick={() => onSelectPlan('pro', cycle)}
                className="dax-btn dax-btn-primary inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap"
              >
                {isAlreadyPro ? 'Você já está no PRO/Studio' : 'QUERO MEU PRO'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </DaxMagneticButton>
              <button
                type="button"
                onClick={() =>
                  document.getElementById('demo-pro')?.scrollIntoView({ behavior: 'smooth' })
                }
                className="dax-btn inline-flex items-center gap-2 rounded-lg border border-zinc-700/85 bg-[#1B1F28] px-5 py-3.5 text-sm font-semibold text-zinc-200 hover:bg-[#242934] hover:border-[#06B6D4] hover:text-white cursor-pointer whitespace-nowrap"
              >
                Experimentar demonstração PRO
              </button>
              <button
                type="button"
                onClick={() => onNavigate('academy')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#06B6D4] hover:underline cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Explorar DAXSites Academy
              </button>
            </div>

            <div className="grid grid-cols-3 gap-6 pt-6 border-t border-zinc-800/85 max-w-lg">
              <div>
                <p className="font-mono text-2xl font-bold text-white tabular-nums">
                  {proPlan.monthlyLimit}
                </p>
                <p className="text-xs text-zinc-400">Execuções por mês</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-bold text-[#06B6D4] tabular-nums">10×</p>
                <p className="text-xs text-zinc-400">Capacidade vs Starter</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-bold text-white tabular-nums">
                  {proPlan.historyRetentionDays}d
                </p>
                <p className="text-xs text-zinc-400">Histórico auditável</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <DaxSpotlightCard
              tilt
              maxTiltDeg={1.6}
              className="rounded-xl border border-[#06B6D4]/65 bg-gradient-to-b from-[#0E1E3A] to-[#13161E] p-7 shadow-[0_24px_60px_-28px_rgba(6,182,212,0.38)]"
              innerClassName="space-y-5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#06B6D4]">
                  PARA QUEM USA MAIS
                </span>
                <div className="inline-flex rounded-lg border border-zinc-800 bg-[#0D0F14] p-0.5 text-xs">
                  {(['monthly', 'annual'] as const).map((opt) => {
                    const active = cycle === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setCycle(opt)}
                        className={`relative rounded px-2.5 py-1 font-medium cursor-pointer ${
                          active ? 'text-white' : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId={`pro-hero-cycle-${cycleGroupId}`}
                            transition={DAX_SPRING_SNAPPY}
                            className="absolute inset-0 rounded bg-[#2563EB]"
                          />
                        )}
                        <span className="relative z-10">
                          {opt === 'monthly' ? 'Mensal' : 'Anual'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h2 className="font-display text-2xl font-bold text-white">{proPlan.name}</h2>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="font-mono text-4xl font-bold text-white tabular-nums">
                    {formatCurrencyBrl(proDisplayCents)}
                  </span>
                  <span className="text-sm text-zinc-400">/mês</span>
                </div>
                <p className="mt-1 text-xs text-zinc-400">
                  {cycle === 'annual'
                    ? `Cobrança anual de ${formatCurrencyBrl(proPlan.annualMonthlyPriceCents * 12)}`
                    : 'Pix instantâneo ou Stripe recorrente · Sem fidelidade'}
                </p>
              </div>

              <ul className="space-y-2.5 text-sm text-zinc-200 border-t border-zinc-800/85 pt-4">
                {[
                  `${proPlan.monthlyLimit} execuções mensais reais no DAX AI Engine`,
                  'Prompt Master (10 áreas) + Analisador Pro Score 0–100',
                  'Prompt Builder Guiado + AI Playground comparativo',
                  'Coleções organizadas + Controle de versões com restauração',
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <Check className="h-4 w-4 text-[#06B6D4] shrink-0 mt-0.5" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={() => onSelectPlan('pro', cycle)}
                className="dax-btn dax-btn-primary w-full rounded-lg bg-[#2563EB] px-4 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
              >
                ESCOLHER PLANO PRO
              </button>
            </DaxSpotlightCard>
          </div>
        </div>
      </section>

      {/* 2. Recursos Avançados PRO */}
      <section className="py-20 border-b border-zinc-800/80">
        <div className="mx-auto max-w-[1200px] px-6">
          <DaxReveal blur className="max-w-2xl mb-10">
            <p className="text-xs font-medium text-[#06B6D4] mb-2">Ecossistema PRO</p>
            <h2 className="font-display text-3xl font-bold text-white">
              Muito além de apenas aumentar o limite de execuções
            </h2>
            <p className="mt-2.5 text-sm text-zinc-300 leading-relaxed">
              O PRO combina capacidade 10× superior com ferramentas reais de produtividade, versionamento e comparação técnica no painel.
            </p>
          </DaxReveal>

          <DaxStaggerGrid className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {PRO_CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <DaxStaggerItem key={cap.title} variant="scale">
                  <DaxSpotlightCard
                    tilt
                    maxTiltDeg={1.8}
                    className="h-full rounded-xl border border-zinc-800 bg-[#161921] p-6"
                    innerClassName="space-y-3"
                  >
                    <Icon className="h-5 w-5 text-[#06B6D4]" aria-hidden="true" />
                    <h3 className="font-display text-base font-bold text-white">{cap.title}</h3>
                    <p className="text-xs text-zinc-300 leading-relaxed">{cap.desc}</p>
                  </DaxSpotlightCard>
                </DaxStaggerItem>
              );
            })}
          </DaxStaggerGrid>
        </div>
      </section>

      {/* 3. Calculadora Interativa de Capacidade */}
      <section id="calculadora-pro" className="py-20 border-b border-zinc-800/80 bg-[#111318]">
        <div className="mx-auto max-w-[1200px] px-6">
          <DaxReveal blur className="max-w-2xl mb-10">
            <p className="text-xs font-medium text-[#06B6D4] mb-2 inline-flex items-center gap-1.5">
              <Calculator className="h-3.5 w-3.5" /> Calculadora de Ritmo
            </p>
            <h2 className="font-display text-3xl font-bold text-white">
              Qual plano acompanha seu ritmo?
            </h2>
            <p className="mt-2 text-sm text-zinc-300">
              Ajuste quantas execuções você estima usar por mês (criação de prompts, auditorias, melhorias de respostas e testes comparativos).
            </p>
          </DaxReveal>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 rounded-xl border border-zinc-800 bg-[#161921] p-6 sm:p-7 space-y-6">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="usage-slider" className="text-sm font-semibold text-white">
                    Execuções mensais estimadas
                  </label>
                  <span className="font-mono text-xl font-bold text-[#06B6D4] tabular-nums">
                    {estimatedExecutions} / mês
                  </span>
                </div>
                <input
                  id="usage-slider"
                  type="range"
                  min={5}
                  max={600}
                  step={5}
                  value={estimatedExecutions}
                  onChange={(e) => handleSliderChange(Number(e.target.value))}
                  className="w-full accent-[#06B6D4] cursor-pointer"
                />
                <div className="mt-1.5 flex justify-between text-[11px] font-mono text-zinc-500">
                  <span>5</span>
                  <span>25 (Starter)</span>
                  <span>250 (PRO)</span>
                  <span>600+</span>
                </div>
              </div>

              <label className="flex items-start gap-3 rounded-lg border border-zinc-800 bg-[#0D0F14] p-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={needsProTools}
                  onChange={(e) => setNeedsProTools(e.target.checked)}
                  className="mt-0.5 rounded border-zinc-600 bg-[#161921] text-[#2563EB]"
                />
                <span className="text-xs text-zinc-300 leading-relaxed">
                  Preciso de <strong className="text-white">Prompt Master (10 áreas)</strong>,{' '}
                  <strong className="text-white">Analisador 0–100</strong>,{' '}
                  <strong className="text-white">Coleções</strong>,{' '}
                  <strong className="text-white">Versões</strong> e{' '}
                  <strong className="text-white">AI Playground</strong>.
                </span>
              </label>

              <div className="grid grid-cols-3 gap-3 text-center">
                {[15, 110, 320].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleSliderChange(preset)}
                    className={`rounded-lg border px-3 py-2 text-xs font-mono cursor-pointer transition-colors ${
                      estimatedExecutions === preset
                        ? 'border-[#06B6D4] bg-[#06B6D4]/15 text-white'
                        : 'border-zinc-800 bg-[#0D0F14] text-zinc-300 hover:border-zinc-600'
                    }`}
                  >
                    {preset} / mês
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6 rounded-xl border border-[#2563EB]/60 bg-gradient-to-b from-[#0E1E3A] to-[#13161E] p-6 sm:p-7 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#06B6D4]">
                    Plano recomendado para o seu volume
                  </span>
                  <span className="font-mono text-xs text-zinc-300 tabular-nums">
                    Uso do limite: {recommendation.utilizationPercent}%
                  </span>
                </div>
                <h3 className="font-display text-3xl font-bold text-white">
                  Plano {recommendation.recommendedName}
                </h3>
                <p className="text-sm text-zinc-200 leading-relaxed">{recommendation.reason}</p>
              </div>

              <div className="grid grid-cols-2 gap-4 rounded-lg border border-zinc-800 bg-[#0D0F14] p-4">
                <div>
                  <p className="text-[11px] text-zinc-400">Capacidade mensal</p>
                  <p className="font-mono text-lg font-bold text-white tabular-nums">
                    {recommendation.planLimit} execuções
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-400">Investimento mensal</p>
                  <p className="font-mono text-lg font-bold text-[#06B6D4] tabular-nums">
                    {recommendation.monthlyPriceCents === 0
                      ? 'Gratuito'
                      : formatCurrencyBrl(recommendation.monthlyPriceCents)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectPlan(recommendation.recommendedSlug, cycle)}
                className="dax-btn dax-btn-primary w-full rounded-lg bg-[#2563EB] px-4 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
              >
                Continuar com o plano {recommendation.recommendedName}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Comparador Inteligente (Starter 25 vs PRO 250 vs Studio 1500) */}
      <section className="py-20 border-b border-zinc-800/80">
        <div className="mx-auto max-w-[1200px] px-6">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-medium text-[#06B6D4] mb-2">Comparativo Completo</p>
            <h2 className="font-display text-3xl font-bold text-white">
              Starter (25) vs PRO (250) vs Studio (1.500)
            </h2>
          </div>

          <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-[#161921]">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#1B1F28]">
                <tr className="border-b border-zinc-800 text-xs font-semibold text-zinc-300">
                  <th className="py-4 px-5">Capacidade / Ferramenta</th>
                  <th className="py-4 px-5 text-right">{starterPlan.name}</th>
                  <th className="py-4 px-5 text-right text-[#06B6D4] bg-[#0E1E3A]/85">
                    {proPlan.name} (10×)
                  </th>
                  <th className="py-4 px-5 text-right">{studioPlan.name}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80 text-sm">
                <tr>
                  <td className="py-3.5 px-5 text-zinc-200">Execuções mensais no DAX AI Engine</td>
                  <td className="py-3.5 px-5 text-right font-mono text-white tabular-nums">
                    {starterPlan.monthlyLimit}
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono font-bold text-[#06B6D4] bg-[#0E1E3A]/55 tabular-nums">
                    {proPlan.monthlyLimit}
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono text-white tabular-nums">
                    {studioPlan.monthlyLimit}
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 px-5 text-zinc-200">Retenção de histórico</td>
                  <td className="py-3.5 px-5 text-right font-mono text-white tabular-nums">
                    {starterPlan.historyRetentionDays} dias
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono font-bold text-white bg-[#0E1E3A]/55 tabular-nums">
                    {proPlan.historyRetentionDays} dias
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono text-white tabular-nums">
                    {studioPlan.historyRetentionDays} dias
                  </td>
                </tr>
                {[
                  { label: 'Melhorador de Prompts & Respostas', s: true, p: true, st: true },
                  { label: 'Prompt Master (10 especialidades)', s: false, p: true, st: true },
                  { label: 'Analisador 0–100 + Pro Prompt Score', s: false, p: true, st: true },
                  { label: 'Prompt Builder Guiado & Coleções', s: false, p: true, st: true },
                  { label: 'Controle de Versões (snapshots + restaurar)', s: false, p: true, st: true },
                  { label: 'AI Playground Comparativo (A vs B)', s: false, p: true, st: true },
                ].map((row) => (
                  <tr key={row.label}>
                    <td className="py-3.5 px-5 text-zinc-200">{row.label}</td>
                    <td className="py-3.5 px-5 text-right">
                      {row.s ? (
                        <Check className="h-4 w-4 text-emerald-400 inline" />
                      ) : (
                        <Minus className="h-4 w-4 text-zinc-600 inline" />
                      )}
                    </td>
                    <td className="py-3.5 px-5 text-right bg-[#0E1E3A]/55">
                      {row.p ? (
                        <Check className="h-4 w-4 text-[#06B6D4] inline" />
                      ) : (
                        <Minus className="h-4 w-4 text-zinc-600 inline" />
                      )}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      {row.st ? (
                        <Check className="h-4 w-4 text-emerald-400 inline" />
                      ) : (
                        <Minus className="h-4 w-4 text-zinc-600 inline" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* 5. Demonstração Interativa PRO com 8 Nichos */}
      <section id="demo-pro" className="py-20 border-b border-zinc-800/80 bg-[#111318]">
        <div className="mx-auto max-w-[1200px] px-6 space-y-8">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#06B6D4] mb-2">Experimentação Real</p>
            <h2 className="font-display text-3xl font-bold text-white">
              Descubra o que você pode fazer com o DAXSites PRO.
            </h2>
            <p className="mt-2 text-sm text-zinc-300">
              Selecione um nicho abaixo ou escreva seu próprio cenário para testar o poder do Prompt Master e Analisador PRO em tempo real.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {PRO_NICHE_DEMOS.map((item) => {
              const active = selectedNicheId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNichePick(item)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'border-[#06B6D4] bg-[#2563EB]/20 text-white'
                      : 'border-zinc-700/80 bg-[#1B1F28] text-zinc-300 hover:bg-[#242934] hover:border-zinc-500'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <form
              onSubmit={runProDemo}
              className="lg:col-span-5 rounded-xl border border-zinc-800 bg-[#161921] p-6 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>
                    Motor:{' '}
                    <strong className="text-[#06B6D4]">
                      {demoTool === 'prompt_master'
                        ? `Prompt Master (${demoCategory})`
                        : demoTool === 'prompt_analyzer'
                          ? 'Analisador 0–100'
                          : 'Melhorador de Prompts'}
                    </strong>
                  </span>
                </div>

                <div>
                  <label htmlFor="pro-demo-detail" className="block text-xs text-zinc-300 mb-1.5">
                    Profundidade
                  </label>
                  <select
                    id="pro-demo-detail"
                    value={demoDetail}
                    onChange={(e) => setDemoDetail(e.target.value as DetailLevel)}
                    className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
                  >
                    <option value="concise">Conciso</option>
                    <option value="balanced">Equilibrado</option>
                    <option value="exhaustive">Exaustivo</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="pro-demo-input" className="block text-xs text-zinc-300 mb-1.5">
                    Instrução de teste
                  </label>
                  <textarea
                    id="pro-demo-input"
                    rows={5}
                    value={demoInput}
                    onChange={(e) => setDemoInput(e.target.value)}
                    className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2.5 text-sm text-white focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </div>

              {demoError && (
                <div className="rounded-lg border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200 flex items-center justify-between gap-2">
                  <span>{demoError}</span>
                  <button
                    type="button"
                    onClick={runProDemo}
                    className="inline-flex items-center gap-1 underline shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" /> Tentar
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={demoLoading || demoInput.trim().length < 5}
                className="dax-btn dax-btn-primary w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-4 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer"
              >
                {demoLoading ? <DaxSpinner className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
                {demoLoading ? 'Executando demo PRO...' : 'Executar demonstração PRO'}
              </button>
            </form>

            <div className="lg:col-span-7 rounded-xl border border-zinc-800 bg-[#161921] p-6 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-zinc-800">
                  <div>
                    <p className="text-sm font-semibold text-white">Saída estruturada do DAX AI Engine</p>
                    {demoModel && (
                      <p className="text-[11px] font-mono text-zinc-400">Modelo: {demoModel}</p>
                    )}
                  </div>
                  {demoOutput && (
                    <button
                      type="button"
                      onClick={copyOutput}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1B1F28] px-3 py-1.5 text-xs text-[#06B6D4] hover:bg-[#242934] hover:text-white cursor-pointer"
                    >
                      {demoCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {demoCopied ? 'Copiado' : 'Copiar'}
                    </button>
                  )}
                </div>

                <div className="mt-4 min-h-[240px] max-h-[380px] overflow-y-auto dax-scroll">
                  {demoLoading ? (
                    <DaxProcessingState
                      label="Processando no modo PRO..."
                      sublabel="Aplicando engenharia avançada de contexto e estrutura"
                    />
                  ) : demoOutput ? (
                    <MarkdownRenderer content={demoOutput} />
                  ) : (
                    <div className="h-[220px] flex flex-col items-center justify-center text-center text-sm text-zinc-400">
                      <Layers className="h-8 w-8 text-[#06B6D4] mb-2 opacity-80" />
                      Escolha um nicho acima e clique em <strong>Executar demonstração PRO</strong>.
                    </div>
                  )}
                </div>
              </div>

              {demoOutput && !demoLoading && (
                <div className="rounded-lg border border-[#2563EB]/40 bg-gradient-to-br from-[#0E1E3A] to-[#13161E] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-zinc-200">
                    <strong className="text-white block">Gostou dessa estrutura?</strong>
                    No plano PRO você salva em Coleções, versiona evoluções e tem{' '}
                    <span className="font-mono text-[#06B6D4]">{proPlan.monthlyLimit}</span> execuções/mês.
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectPlan('pro', cycle)}
                    className="dax-btn dax-btn-primary rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] shrink-0 cursor-pointer"
                  >
                    Desbloquear PRO
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 6. Transparência & CTA Final */}
      <section className="py-16">
        <div className="mx-auto max-w-[1200px] px-6">
          <div className="rounded-xl border border-zinc-800 bg-[#161921] p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#06B6D4]">
                <ShieldCheck className="h-4 w-4" /> Checkout transparente · Sem fidelidade
              </p>
              <h2 className="font-display text-2xl font-bold text-white">
                Pronto para produzir com 250 execuções mensais e todas as ferramentas PRO?
              </h2>
              <p className="text-sm text-zinc-300">
                Pague via Pix (QR Code + Copia e Cola) ou cartão Stripe. Cancele em 1 clique direto no painel a qualquer momento.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onSelectPlan('pro', cycle)}
                className="dax-btn dax-btn-primary rounded-lg bg-[#2563EB] px-6 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
              >
                QUERO MEU PRO
              </button>
              <button
                type="button"
                onClick={() => onNavigate('academy')}
                className="dax-btn rounded-lg border border-zinc-700 bg-[#1B1F28] px-5 py-3 text-sm font-semibold text-zinc-200 hover:bg-[#242934] hover:text-white cursor-pointer"
              >
                Ver DAXSites Academy
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
