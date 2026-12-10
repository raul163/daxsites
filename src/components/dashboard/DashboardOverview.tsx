import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Award, CheckCircle2, Circle, Globe, Lock, Sparkles, X } from 'lucide-react';
import {
  AchievementBadge,
  DailyUsagePoint,
  GenerationItem,
  PlanItem,
  ProjectItem,
  UserAnalyticsSummary,
  UserProfile,
} from '../../types/api';
import {
  ALL_TOOLS,
  canUseCreatorSites,
  getDetailLevelLabel,
  getSubscriptionStatusLabel,
  getToolLabel,
  hasProTierAccess,
} from '../../domain/plans';
import { computeOnboardingSteps } from '../../domain/aiPrompts';
import { DashboardTab } from './types';
import {
  AnimatedNumber,
  DAX_EASE,
  DaxSpotlightCard,
  DaxStaggerGrid,
  DaxStaggerItem,
} from '../motion/MotionPrimitives';

interface DashboardOverviewProps {
  user: UserProfile | null;
  plan: PlanItem | null;
  recentActivity: GenerationItem[];
  recentProjects: ProjectItem[];
  dailyUsage: DailyUsagePoint[];
  projectCount: number;
  collectionCount?: number;
  achievements?: AchievementBadge[];
  analytics?: UserAnalyticsSummary | null;
  onSwitchTab: (tab: DashboardTab) => void;
  onPrefillAndOpen: (prompt: string, tab: DashboardTab) => void;
  onOpenAssistant?: () => void;
  onReopenProOnboarding?: () => void;
}

export function DashboardOverview({
  user,
  plan,
  recentActivity,
  recentProjects,
  dailyUsage,
  projectCount,
  collectionCount = 0,
  achievements = [],
  analytics = null,
  onSwitchTab,
  onPrefillAndOpen,
  onOpenAssistant,
  onReopenProOnboarding,
}: DashboardOverviewProps) {
  const dismissKey = user ? `daxsites_onboarding_dismissed_${user.id}` : 'daxsites_onboarding_dismissed';
  const [onboardingDismissed, setOnboardingDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(dismissKey) === '1';
    } catch {
      return false;
    }
  });
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);

  const monthlyLimit = plan?.monthlyLimit ?? 25;
  const usedCount = user?.monthlyUsageCount ?? 0;
  const remainingCount = Math.max(0, monthlyLimit - usedCount);
  const usagePct = Math.min(100, Math.round((usedCount / monthlyLimit) * 100));
  const maxDailyCount = Math.max(1, ...dailyUsage.map((d) => d.count));
  const total7dUsage = dailyUsage.reduce((acc, d) => acc + d.count, 0);

  const onboardingSteps = useMemo(
    () =>
      computeOnboardingSteps({
        emailVerified: Boolean(user?.emailVerified),
        generationCount: Math.max(usedCount, recentActivity.length),
        projectCount,
        hasUsedLibraryOrPaidPlan: user?.planSlug !== 'starter' || projectCount >= 2,
      }),
    [projectCount, recentActivity.length, usedCount, user?.emailVerified, user?.planSlug]
  );

  const isPro = hasProTierAccess(user?.planSlug);
  const isStudio = canUseCreatorSites(user?.planSlug);
  const completedSteps = onboardingSteps.filter((s) => s.completed).length;
  const showOnboarding = !onboardingDismissed && completedSteps < onboardingSteps.length;

  const handleDismissOnboarding = () => {
    setOnboardingDismissed(true);
    try {
      localStorage.setItem(dismissKey, '1');
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-white">
            Olá, {user?.name}
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Resumo real da sua conta, assinatura, projetos e execuções no DAX AI Engine.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          {onOpenAssistant && (
            <button
              type="button"
              onClick={onOpenAssistant}
              className="dax-btn inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1B1F28] px-3.5 py-2 text-xs font-semibold text-white hover:border-[#06B6D4] hover:bg-[#242934] cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#06B6D4]" />
              DAX Assistant
            </button>
          )}
          {isPro && onReopenProOnboarding && (
            <button
              type="button"
              onClick={onReopenProOnboarding}
              className="dax-btn inline-flex items-center gap-1.5 rounded-lg border border-[#06B6D4]/40 bg-[#161921] px-3.5 py-2 text-xs font-medium text-[#06B6D4] hover:text-white hover:bg-[#1B1F28] cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Recursos PRO
            </button>
          )}
          <button
            type="button"
            onClick={() => onSwitchTab('support')}
            className="dax-btn rounded-lg border border-zinc-700 bg-[#1B1F28] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-500 hover:bg-[#242934] cursor-pointer"
          >
            Precisa de ajuda? Abrir suporte
          </button>
        </div>
      </div>

      {/* Plan-personalized Spotlight Banner */}
      {isStudio ? (
        <div className="rounded-xl border border-[#06B6D4]/45 bg-gradient-to-r from-[#0E1E3A] via-[#13161E] to-[#161921] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-lg border border-[#06B6D4]/40 bg-[#0D0F14] flex items-center justify-center shrink-0">
              <Globe className="h-4 w-4 text-[#06B6D4]" />
            </div>
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-[#06B6D4]">
                Studio Ativo · Creator Sites Liberado
              </p>
              <p className="text-sm text-white font-semibold mt-0.5">
                Gere e publique sites completos com preview isolado, histórico de versões e exportação .zip.
              </p>
              <p className="text-xs text-zinc-300 mt-1">
                Você conta com {monthlyLimit} execuções mensais e 365 dias de histórico persistido.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSwitchTab('creator_sites')}
            className="dax-btn rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Abrir Creator Sites
          </button>
        </div>
      ) : isPro ? (
        <div className="rounded-xl border border-[#2563EB]/45 bg-gradient-to-r from-[#0E1E3A] to-[#13161E] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-[#06B6D4]">
              PRO Ativo · DAX AI Engine Completo
            </p>
            <p className="text-sm text-white font-semibold mt-0.5">
              Todas as 4 ferramentas de engenharia de prompts, Coleções e Playground A/B estão desbloqueados.
            </p>
            <p className="text-xs text-zinc-300 mt-1">
              Quer também gerar sites multipáginas com código e link público? Conheça o plano Studio.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSwitchTab('pro_workspace')}
              className="dax-btn rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap cursor-pointer"
            >
              Abrir PRO Workspace
            </button>
            <button
              type="button"
              onClick={() => onSwitchTab('creator_sites')}
              className="dax-btn rounded-lg border border-zinc-700 bg-[#1B1F28] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-[#06B6D4] hover:bg-[#242934] whitespace-nowrap cursor-pointer"
            >
              Ver Creator Sites
            </button>
          </div>
        </div>
      ) : null}

      {/* Starter >= 75% Quota Contextual Nudge */}
      {!isPro && usagePct >= 75 && (
        <div className="rounded-xl border border-[#2563EB]/45 bg-gradient-to-r from-[#0E1E3A] to-[#13161E] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#06B6D4]">Capacidade do plano Starter</p>
            <p className="text-sm text-white font-semibold mt-0.5">
              Seu ritmo está crescendo — você já utilizou {usagePct}% ({usedCount}/{monthlyLimit}) este mês.
            </p>
            <p className="text-xs text-zinc-300 mt-1">
              No plano PRO você passa para 250 execuções mensais (10× mais) e libera Prompt Master, Analisador 0–100, Coleções e AI Playground.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSwitchTab('plan')}
            className="dax-btn rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Conhecer plano PRO
          </button>
        </div>
      )}

      {/* Onboarding Checklist */}
      <AnimatePresence>
        {showOnboarding && (
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, height: 0, marginTop: 0 }}
            transition={{ duration: 0.24, ease: DAX_EASE }}
            aria-label="Primeiros passos no daxSites"
            className="rounded-xl border border-zinc-800 bg-[#161921] p-5 space-y-4 overflow-hidden"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#06B6D4] font-mono tabular-nums">
                  Primeiros passos · {completedSteps}/{onboardingSteps.length} concluídos
                </p>
                <h2 className="font-display text-base font-bold text-white mt-0.5">
                  Configure sua área de trabalho DAX AI
                </h2>
              </div>
              <button
                type="button"
                onClick={handleDismissOnboarding}
                aria-label="Dispensar checklist inicial"
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {onboardingSteps.map((step) => (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => onSwitchTab(step.targetTab)}
                  className={`dax-card group text-left rounded-lg border p-3.5 cursor-pointer ${
                    step.completed
                      ? 'border-emerald-500/30 bg-[#0D0F14]/80'
                      : 'border-zinc-700 bg-[#0D0F14] hover:border-[#06B6D4]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    {step.completed ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Circle className="h-4 w-4 text-zinc-500 shrink-0" />
                    )}
                    <ArrowRight className="h-3.5 w-3.5 text-zinc-500 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </div>
                  <p
                    className={`text-xs font-semibold ${
                      step.completed ? 'text-zinc-300 line-through' : 'text-white'
                    }`}
                  >
                    {step.title}
                  </p>
                  <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                    {step.description}
                  </p>
                </button>
              ))}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* KPIs */}
      <DaxStaggerGrid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <DaxStaggerItem>
          <DaxSpotlightCard tilt maxTiltDeg={1.6} className="h-full rounded-xl border border-zinc-800 bg-[#161921] p-5">
            <p className="text-xs text-zinc-400">Plano atual</p>
            <p className="mt-2 font-display text-2xl font-bold text-white">
              {plan?.name || 'Starter'}
            </p>
            <p className="mt-1 text-xs text-[#06B6D4]">
              Assinatura {getSubscriptionStatusLabel(user?.subscriptionStatus || 'active')}
            </p>
          </DaxSpotlightCard>
        </DaxStaggerItem>

        <DaxStaggerItem>
          <DaxSpotlightCard tilt maxTiltDeg={1.6} className="h-full rounded-xl border border-zinc-800 bg-[#161921] p-5">
            <p className="text-xs text-zinc-400">Utilizações disponíveis</p>
            <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
              <AnimatedNumber value={remainingCount} />
            </p>
            <p className="mt-1 text-xs text-zinc-400 font-mono tabular-nums">
              de {monthlyLimit} mensais
            </p>
          </DaxSpotlightCard>
        </DaxStaggerItem>

        <DaxStaggerItem>
          <DaxSpotlightCard tilt maxTiltDeg={1.6} className="h-full rounded-xl border border-zinc-800 bg-[#161921] p-5">
            <p className="text-xs text-zinc-400">Utilizações realizadas</p>
            <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
              <AnimatedNumber value={usedCount} />
            </p>
            <div className="mt-2 h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${usagePct}%` }}
                transition={{ duration: 0.6, ease: DAX_EASE }}
                className="h-full bg-[#2563EB]"
              />
            </div>
          </DaxSpotlightCard>
        </DaxStaggerItem>

        <DaxStaggerItem>
          <DaxSpotlightCard tilt maxTiltDeg={1.6} className="h-full rounded-xl border border-zinc-800 bg-[#161921] p-5">
            <p className="text-xs text-zinc-400">Próxima renovação</p>
            <p className="mt-2 font-mono text-lg font-bold text-white tabular-nums">
              {user?.renewalDate
                ? new Date(user.renewalDate).toLocaleDateString('pt-BR')
                : 'Ciclo mensal'}
            </p>
            <p className="mt-1 text-xs text-zinc-400 font-mono tabular-nums">
              <AnimatedNumber value={projectCount} /> projetos · {collectionCount} coleções
            </p>
          </DaxSpotlightCard>
        </DaxStaggerItem>
      </DaxStaggerGrid>

      {/* Usage Chart + Tools Status */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-zinc-800 bg-[#161921] p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Uso diário nos últimos 7 dias
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Contagem real de execuções registradas no PostgreSQL
              </p>
            </div>
            <span className="font-mono text-xs text-[#06B6D4] tabular-nums">
              <AnimatedNumber value={total7dUsage} /> execuções
            </span>
          </div>

          {dailyUsage.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-400">
              Sem dados diários registrados nesta sessão.
            </div>
          ) : (
            <div className="pt-2">
              <svg
                viewBox="0 0 420 150"
                className="w-full h-40 overflow-visible"
                role="img"
                aria-label="Gráfico de barras de execuções nos últimos 7 dias"
              >
                {dailyUsage.map((pt, idx) => {
                  const barWidth = 34;
                  const slotWidth = 60;
                  const x = idx * slotWidth + (slotWidth - barWidth) / 2;
                  const maxBarH = 95;
                  const h =
                    pt.count > 0 ? Math.max(8, Math.round((pt.count / maxDailyCount) * maxBarH)) : 4;
                  const y = 115 - h;
                  const isHovered = hoveredBarIdx === idx;
                  return (
                    <g
                      key={pt.dateKey}
                      onMouseEnter={() => setHoveredBarIdx(idx)}
                      onMouseLeave={() => setHoveredBarIdx(null)}
                      className="cursor-pointer"
                    >
                      <motion.rect
                        x={x}
                        width={barWidth}
                        rx={5}
                        fill={
                          isHovered
                            ? '#06B6D4'
                            : pt.count > 0
                              ? '#2563EB'
                              : '#27272A'
                        }
                        initial={{ y: 115, height: 0 }}
                        animate={{ y, height: h }}
                        transition={{ duration: 0.45, delay: idx * 0.045, ease: DAX_EASE }}
                      />
                      <text
                        x={x + barWidth / 2}
                        y={y - 6}
                        textAnchor="middle"
                        fill={isHovered ? '#06B6D4' : pt.count > 0 ? '#E4E4E7' : '#71717A'}
                        fontSize="11"
                        fontFamily="monospace"
                        fontWeight={isHovered ? '700' : '400'}
                      >
                        {pt.count}
                      </text>
                      <text
                        x={x + barWidth / 2}
                        y={138}
                        textAnchor="middle"
                        fill={isHovered ? '#FAFAFA' : '#A1A1AA'}
                        fontSize="11"
                        fontFamily="monospace"
                      >
                        {pt.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-white">
              Ferramentas no seu plano
            </h2>
            {user?.planSlug === 'starter' && (
              <button
                type="button"
                onClick={() => onSwitchTab('plan')}
                className="text-xs font-semibold text-[#06B6D4] hover:underline cursor-pointer"
              >
                Desbloquear todas →
              </button>
            )}
          </div>
          <div className="space-y-2.5">
            {ALL_TOOLS.map((tool) => {
              const unlocked = plan?.allowedTools.includes(tool.id) ?? true;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => onSwitchTab(unlocked ? tool.id : 'plan')}
                  className="w-full flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#0D0F14] px-3.5 py-2.5 text-left hover:border-zinc-600 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{tool.name}</p>
                    <p className="text-[11px] text-zinc-400 truncate">{tool.shortDesc}</p>
                  </div>
                  {unlocked ? (
                    <span className="text-[11px] font-medium text-[#06B6D4] shrink-0">
                      Liberada
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-400 shrink-0">
                      <Lock className="h-3 w-3" /> Pro/Studio
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* DAX Analytics — Real DB Insights */}
      {analytics && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  DAX Analytics — Distribuição por ferramenta
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Proporção real das últimas {analytics.totalGenerations} gerações registradas
                </p>
              </div>
              <span className="font-mono text-xs text-zinc-400 tabular-nums">
                {analytics.favoritesCount} favoritos
              </span>
            </div>

            <div className="space-y-3">
              {analytics.toolDistribution.map((item) => (
                <div key={item.tool} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-200">{getToolLabel(item.tool)}</span>
                    <span className="font-mono text-zinc-400 tabular-nums">
                      {item.count} ({item.percent}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#2563EB] transition-all duration-500"
                      style={{ width: `${item.percent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-zinc-800 bg-[#161921] p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <h2 className="font-display text-base font-bold text-white">
                Projeção & Qualidade de Prompts
              </h2>

              <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
                <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3">
                  <p className="text-zinc-400">Média 7 dias</p>
                  <p className="font-mono text-lg font-bold text-white mt-0.5">
                    {analytics.avg7dPerDay}/dia
                  </p>
                </div>
                <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3">
                  <p className="text-zinc-400">Projeção 30 dias</p>
                  <p
                    className={`font-mono text-lg font-bold mt-0.5 ${
                      analytics.projectedMonthlyUsage > monthlyLimit
                        ? 'text-amber-400'
                        : 'text-[#06B6D4]'
                    }`}
                  >
                    {analytics.projectedMonthlyUsage} / {monthlyLimit}
                  </p>
                </div>
              </div>

              {analytics.analyzedCount > 0 ? (
                <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3.5 space-y-2 text-xs tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-300 font-medium">
                      Notas do Analisador ({analytics.analyzedCount} auditorias)
                    </span>
                    <span className="font-mono text-[#06B6D4]">
                      Última: {analytics.latestScore}/100
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-zinc-400">
                    <span>
                      Média geral:{' '}
                      <strong className="font-mono text-white">{analytics.averageScore}/100</strong>
                    </span>
                    <span className="text-right">
                      Recorde:{' '}
                      <strong className="font-mono text-emerald-400">{analytics.bestScore}/100</strong>
                    </span>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3.5 flex items-center justify-between gap-3 text-xs">
                  <span className="text-zinc-400">
                    Nenhuma auditoria 0–100 registrada ainda.
                  </span>
                  <button
                    type="button"
                    onClick={() => onSwitchTab(isPro ? 'prompt_analyzer' : 'plan')}
                    className="font-semibold text-[#06B6D4] hover:underline shrink-0 cursor-pointer"
                  >
                    {isPro ? 'Auditar agora →' : 'Ver PRO →'}
                  </button>
                </div>
              )}
            </div>

            {analytics.topProjectCategories.length > 0 && (
              <div className="pt-3 border-t border-zinc-800/80 flex flex-wrap items-center gap-2 text-[11px]">
                <span className="text-zinc-400">Top categorias:</span>
                {analytics.topProjectCategories.map((cat) => (
                  <span
                    key={cat.category}
                    className="rounded border border-zinc-800 bg-[#0D0F14] px-2 py-0.5 font-mono text-zinc-300 tabular-nums"
                  >
                    {cat.category} ({cat.count})
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Shortcuts */}
      <div>
        <h2 className="font-display text-lg font-bold text-white mb-4">
          Atalhos do DAX AI Engine
        </h2>
        <DaxStaggerGrid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(
            [
              {
                tab: 'prompt_enhancer',
                title: 'Melhorar Prompt',
                desc: 'Estruture um pedido simples em 9 seções.',
              },
              {
                tab: 'response_enhancer',
                title: 'Melhorar Resposta',
                desc: 'Refine clareza, detalhes e tom.',
              },
              {
                tab: 'prompt_master',
                title: 'Prompt Master',
                desc: 'Crie prompts para 10 especialidades.',
              },
              {
                tab: 'prompt_analyzer',
                title: 'Analisar Prompt',
                desc: 'Receba diagnóstico e nota de 0 a 100.',
              },
            ] as const
          ).map((sc) => (
            <DaxStaggerItem key={sc.tab} variant="scale">
              <DaxSpotlightCard tilt maxTiltDeg={1.6} className="h-full rounded-xl border border-zinc-800 bg-[#161921] hover:border-zinc-600">
                <button
                  type="button"
                  onClick={() => onSwitchTab(sc.tab)}
                  className="w-full h-full text-left p-5 cursor-pointer"
                >
                  <h3 className="font-display text-base font-bold text-white">{sc.title}</h3>
                  <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">{sc.desc}</p>
                </button>
              </DaxSpotlightCard>
            </DaxStaggerItem>
          ))}
        </DaxStaggerGrid>
      </div>

      {/* Creator Sites, PRO Workspace, Academy & Referrals Shortcuts */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onSwitchTab('creator_sites')}
          className="dax-card text-left rounded-xl border border-[#06B6D4]/40 bg-gradient-to-br from-[#0E1E3A] to-[#13161E] p-5 hover:border-[#06B6D4] cursor-pointer"
        >
          <p className="text-xs font-medium text-[#06B6D4]">
            {isStudio ? 'Liberado no Studio' : 'Exclusivo Studio'}
          </p>
          <h3 className="font-display text-base font-bold text-white mt-1">Creator Sites</h3>
          <p className="text-xs text-zinc-300 mt-1">
            Crie sites multipáginas com IA, edite por comando, visualize e exporte em .zip.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onSwitchTab('pro_workspace')}
          className="dax-card text-left rounded-xl border border-zinc-800 bg-[#161921] p-5 hover:border-zinc-600 cursor-pointer"
        >
          <p className="text-xs font-medium text-[#06B6D4]">Produtividade Avançada</p>
          <h3 className="font-display text-base font-bold text-white mt-1">DAXSites PRO Workspace</h3>
          <p className="text-xs text-zinc-400 mt-1">
            Prompt Builder guiado, Coleções, Playground A/B e Controle de Versões.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onSwitchTab('academy')}
          className="dax-card text-left rounded-xl border border-zinc-800 bg-[#161921] p-5 hover:border-zinc-600 cursor-pointer"
        >
          <p className="text-xs font-medium text-[#06B6D4]">Treinamento Prático</p>
          <h3 className="font-display text-base font-bold text-white mt-1">DAXSites PRO Academy</h3>
          <p className="text-xs text-zinc-400 mt-1">
            Guias passo a passo com exemplos testáveis diretamente no DAX AI Engine.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onSwitchTab('referrals')}
          className="dax-card text-left rounded-xl border border-zinc-800 bg-[#161921] p-5 hover:border-zinc-600 cursor-pointer"
        >
          <p className="text-xs font-medium text-[#06B6D4]">Indicações</p>
          <h3 className="font-display text-base font-bold text-white mt-1">Indique o daxSites</h3>
          <p className="text-xs text-zinc-400 mt-1">
            Compartilhe seu link único e acompanhe cadastros e conversões reais.
          </p>
        </button>
      </div>

      {/* Real DB Achievements */}
      {achievements.length > 0 && (
        <div className="rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-[#06B6D4]" />
              <h2 className="font-display text-lg font-bold text-white">Conquistas na plataforma</h2>
            </div>
            <span className="text-xs font-mono text-zinc-400 tabular-nums">
              {achievements.filter((a) => a.unlocked).length}/{achievements.length} desbloqueadas
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {achievements.map((badge) => (
              <div
                key={badge.id}
                className={`rounded-lg border p-3.5 ${
                  badge.unlocked
                    ? 'border-[#06B6D4]/40 bg-[#1B1F28]'
                    : 'border-zinc-800 bg-[#0D0F14] opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-white">{badge.title}</p>
                  <span
                    className={`font-mono text-[10px] ${
                      badge.unlocked ? 'text-emerald-400' : 'text-zinc-500'
                    }`}
                  >
                    {badge.unlocked ? 'Conquistada' : badge.tier === 'pro' ? 'PRO' : 'Pendente'}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                  {badge.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Projects & Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-zinc-800 bg-[#161921] p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-bold text-white">Projetos recentes</h2>
            <button
              type="button"
              onClick={() => onSwitchTab('projects')}
              className="text-xs font-medium text-[#06B6D4] hover:underline cursor-pointer"
            >
              Abrir projetos
            </button>
          </div>
          {recentProjects.length === 0 ? (
            <p className="py-6 text-center text-xs text-zinc-400">
              Nenhum projeto salvo ainda. Salve prompts a partir do editor de resultados.
            </p>
          ) : (
            <div className="divide-y divide-zinc-800/80">
              {recentProjects.map((proj) => (
                <div key={proj.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{proj.title}</p>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {proj.category} ·{' '}
                      {new Date(proj.updatedAt).toLocaleDateString('pt-BR')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPrefillAndOpen(proj.promptContent, 'prompt_enhancer')}
                    className="text-xs font-medium text-[#06B6D4] hover:underline shrink-0 cursor-pointer"
                  >
                    Carregar
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#161921] p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-bold text-white">Últimas atividades</h2>
            <button
              type="button"
              onClick={() => onSwitchTab('history')}
              className="text-xs font-medium text-[#06B6D4] hover:underline cursor-pointer"
            >
              Ver histórico completo
            </button>
          </div>

          {recentActivity.length === 0 ? (
            <p className="py-6 text-center text-xs text-zinc-400">
              Você ainda não executou nenhuma ferramenta. Comece no Melhorador de Prompts!
            </p>
          ) : (
            <div className="divide-y divide-zinc-800/80">
              {recentActivity.slice(0, 5).map((act) => (
                <div key={act.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{act.title}</p>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {getToolLabel(act.tool)} · {getDetailLevelLabel(act.detailLevel)} ·{' '}
                      {new Date(act.createdAt).toLocaleString('pt-BR')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPrefillAndOpen(act.inputText, act.tool as DashboardTab)}
                    className="text-xs font-medium text-[#06B6D4] hover:underline shrink-0 cursor-pointer"
                  >
                    Reabrir
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
