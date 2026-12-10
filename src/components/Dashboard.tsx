import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  BookOpen,
  CreditCard,
  FileSearch,
  FolderKanban,
  Gift,
  Globe,
  GraduationCap,
  History,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Search,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { DASHBOARD_TAB_STORAGE_KEY, useAuth } from '../context/AuthContext';
import { AiWorkspace } from './AiWorkspace';
import { hasProTierAccess } from '../domain/plans';
import {
  DAX_EASE,
  DAX_SPRING_SNAPPY,
  DaxMagneticButton,
  DaxSkeletonCard,
} from './motion/MotionPrimitives';
import {
  BillingCycle,
  GatewayStatus,
  GenerationItem,
  LibraryItem,
  PaymentItem,
  ProjectItem,
  ToolId,
} from '../types/api';
import { DashboardTab } from './dashboard/types';
import { DashboardOverview } from './dashboard/DashboardOverview';
import { ProOnboardingModal } from './dashboard/ProOnboardingModal';
import { NotificationsPopover } from './dashboard/NotificationsPopover';
import { CommandPalette } from './dashboard/CommandPalette';

const AdminPanel = React.lazy(() =>
  import('./AdminPanel').then((m) => ({ default: m.AdminPanel }))
);
const ProAcademyView = React.lazy(() =>
  import('./ProAcademyView').then((m) => ({ default: m.ProAcademyView }))
);
const ProjectsManager = React.lazy(() =>
  import('./dashboard/ProjectsManager').then((m) => ({ default: m.ProjectsManager }))
);
const HistoryView = React.lazy(() =>
  import('./dashboard/HistoryView').then((m) => ({ default: m.HistoryView }))
);
const LibraryView = React.lazy(() =>
  import('./dashboard/LibraryView').then((m) => ({ default: m.LibraryView }))
);
const BillingView = React.lazy(() =>
  import('./dashboard/BillingView').then((m) => ({ default: m.BillingView }))
);
const SupportView = React.lazy(() =>
  import('./dashboard/SupportView').then((m) => ({ default: m.SupportView }))
);
const SettingsView = React.lazy(() =>
  import('./dashboard/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const ProWorkspaceView = React.lazy(() =>
  import('./dashboard/ProWorkspaceView').then((m) => ({ default: m.ProWorkspaceView }))
);
const CreatorSitesView = React.lazy(() =>
  import('./dashboard/CreatorSitesView').then((m) => ({ default: m.CreatorSitesView }))
);
const ReferralsView = React.lazy(() =>
  import('./dashboard/ReferralsView').then((m) => ({ default: m.ReferralsView }))
);
const DaxAssistantDrawer = React.lazy(() =>
  import('./dashboard/DaxAssistantDrawer').then((m) => ({ default: m.DaxAssistantDrawer }))
);

export type { DashboardTab } from './dashboard/types';

interface DashboardProps {
  initialTab?: DashboardTab;
  pendingPlanIntent?: { slug: string; cycle: BillingCycle } | null;
  onClearPendingPlan?: () => void;
  onExitToSite: () => void;
}

export function Dashboard({
  initialTab = 'overview',
  pendingPlanIntent = null,
  onClearPendingPlan,
  onExitToSite,
}: DashboardProps) {
  const {
    user,
    plan,
    recentActivity,
    recentProjects,
    dailyUsage,
    projectCount,
    collectionCount,
    achievements,
    analytics,
    logout,
    authFetch,
    refreshMe,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<DashboardTab>(initialTab);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [proOnboardingOpen, setProOnboardingOpen] = useState(false);
  const [prefillPrompt, setPrefillPrompt] = useState('');

  // Sub-view data states
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [historyItems, setHistoryItems] = useState<GenerationItem[]>([]);
  const [libraryItems, setLibraryItems] = useState<LibraryItem[]>([]);
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [gateways, setGateways] = useState<GatewayStatus | null>(null);
  const [pixKeyConfigured, setPixKeyConfigured] = useState<string | null>(null);
  const [adminStatus, setAdminStatus] = useState<{
    needsInitialClaim: boolean;
    hasEnvPasscode: boolean;
  } | null>(null);

  const [subLoading, setSubLoading] = useState(false);
  const [subFeedback, setSubFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Keyboard shortcut Ctrl/Cmd + K for Command Palette
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const loadProjects = useCallback(async () => {
    setSubLoading(true);
    try {
      const res = await authFetch('/api/projects');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar projetos.');
      setProjects(data.projects || []);
    } catch (err) {
      setSubFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao carregar projetos.',
      });
    } finally {
      setSubLoading(false);
    }
  }, [authFetch]);

  const loadHistory = useCallback(async () => {
    setSubLoading(true);
    try {
      const res = await authFetch('/api/history');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar histórico.');
      setHistoryItems(data.items || []);
    } catch (err) {
      setSubFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao carregar histórico.',
      });
    } finally {
      setSubLoading(false);
    }
  }, [authFetch]);

  const loadLibrary = useCallback(async () => {
    setSubLoading(true);
    try {
      const res = await authFetch('/api/library');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar biblioteca.');
      setLibraryItems(data.items || []);
    } catch (err) {
      setSubFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao carregar biblioteca.',
      });
    } finally {
      setSubLoading(false);
    }
  }, [authFetch]);

  const loadBilling = useCallback(async () => {
    setSubLoading(true);
    try {
      const res = await authFetch('/api/billing/status');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar pagamentos.');
      setPayments(data.payments || []);
      setGateways(data.gateways || null);
      setPixKeyConfigured(data.pixKeyConfigured || null);
    } catch (err) {
      setSubFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao carregar cobrança.',
      });
    } finally {
      setSubLoading(false);
    }
  }, [authFetch]);

  const loadAdminBootstrap = useCallback(async () => {
    try {
      const res = await authFetch('/api/admin/bootstrap-status');
      if (res.ok) {
        const data = await res.json();
        setAdminStatus(data);
      }
    } catch {
      // Ignore network hiccup
    }
  }, [authFetch]);

  useEffect(() => {
    setSubFeedback(null);
    if (activeTab === 'projects' || activeTab === 'pro_workspace') loadProjects();
    if (activeTab === 'history') loadHistory();
    if (activeTab === 'library') loadLibrary();
    if (activeTab === 'plan') loadBilling();
    if (activeTab === 'settings') loadAdminBootstrap();
  }, [activeTab, loadProjects, loadHistory, loadLibrary, loadBilling, loadAdminBootstrap]);

  useEffect(() => {
    if (
      user &&
      hasProTierAccess(user.planSlug) &&
      user.subscriptionStatus === 'active' &&
      !user.proOnboardingSeenAt
    ) {
      setProOnboardingOpen(true);
    }
  }, [user]);

  const switchTab = (tab: DashboardTab) => {
    setActiveTab(tab);
    setSidebarOpen(false);
    try {
      window.localStorage.setItem(DASHBOARD_TAB_STORAGE_KEY, tab);
    } catch {
      // Ignore storage restriction
    }
  };

  const handlePrefillAndOpen = (prompt: string, tab: DashboardTab) => {
    setPrefillPrompt(prompt);
    switchTab(tab);
  };

  const navSections: {
    title: string;
    items: { id: DashboardTab; label: string; icon: React.ReactNode; badge?: string }[];
  }[] = [
    {
      title: 'Principal',
      items: [{ id: 'overview', label: 'Visão geral', icon: <LayoutDashboard className="h-4 w-4" /> }],
    },
    {
      title: 'DAX AI Engine',
      items: [
        { id: 'prompt_enhancer', label: 'Melhorar prompt', icon: <Wand2 className="h-4 w-4" /> },
        { id: 'response_enhancer', label: 'Melhorar resposta', icon: <Sliders className="h-4 w-4" /> },
        { id: 'prompt_master', label: 'Prompt Master', icon: <BarChart3 className="h-4 w-4" /> },
        { id: 'prompt_analyzer', label: 'Analisar prompt', icon: <FileSearch className="h-4 w-4" /> },
      ],
    },
    {
      title: 'Estúdio & Pro',
      items: [
        { id: 'creator_sites', label: 'Creator Sites', icon: <Globe className="h-4 w-4" />, badge: 'Studio' },
        { id: 'pro_workspace', label: 'PRO Workspace', icon: <Sparkles className="h-4 w-4" /> },
      ],
    },
    {
      title: 'Organização',
      items: [
        { id: 'projects', label: 'Meus projetos', icon: <FolderKanban className="h-4 w-4" /> },
        { id: 'history', label: 'Histórico', icon: <History className="h-4 w-4" /> },
        { id: 'library', label: 'Biblioteca', icon: <BookOpen className="h-4 w-4" /> },
        { id: 'academy', label: 'PRO Academy', icon: <GraduationCap className="h-4 w-4" /> },
      ],
    },
    {
      title: 'Conta',
      items: [
        { id: 'plan', label: 'Meu plano', icon: <CreditCard className="h-4 w-4" /> },
        { id: 'referrals', label: 'Indicações', icon: <Gift className="h-4 w-4" /> },
        { id: 'support', label: 'Suporte', icon: <LifeBuoy className="h-4 w-4" /> },
        { id: 'settings', label: 'Configurações', icon: <Settings className="h-4 w-4" /> },
      ],
    },
  ];

  if (user?.role === 'admin') {
    navSections.push({
      title: 'Administração',
      items: [{ id: 'admin', label: 'Painel Admin', icon: <Shield className="h-4 w-4" /> }],
    });
  }

  const monthlyLimit = plan?.monthlyLimit ?? 25;
  const usedCount = user?.monthlyUsageCount ?? 0;
  const remainingCount = Math.max(0, monthlyLimit - usedCount);

  return (
    <div className="min-h-screen bg-[#090B0F] text-zinc-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col justify-between border-r border-zinc-800 bg-[#111318] p-5">
        <div className="overflow-y-auto dax-scroll pr-1">
          <div className="flex items-center justify-between mb-5 px-2">
            <button
              type="button"
              onClick={onExitToSite}
              className="font-display text-lg font-bold text-white cursor-pointer"
            >
              daxSites
            </button>
          </div>
          <nav aria-label="Menu do painel" className="space-y-4">
            {navSections.map((section) => (
              <div key={section.title} className="space-y-1">
                <p className="px-3 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                  {section.title}
                </p>
                {section.items.map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => switchTab(item.id)}
                      className={`relative flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        active ? 'text-white' : 'text-zinc-300 hover:bg-[#1B1F28] hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="dashboard-sidebar-active"
                          transition={DAX_SPRING_SNAPPY}
                          className="absolute inset-0 rounded-lg bg-[#2563EB]"
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-2.5 min-w-0">
                        {item.icon}
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badge && (
                        <span
                          className={`relative z-10 text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded ${
                            active
                              ? 'bg-white/15 text-white'
                              : 'bg-[#1B1F28] text-[#06B6D4] border border-zinc-700'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        <div className="pt-4 border-t border-zinc-800 space-y-2.5 shrink-0">
          <div className="px-2">
            <p className="text-sm font-semibold text-white truncate">{user?.name}</p>
            <p className="text-xs text-zinc-400 truncate">{user?.email}</p>
            <p className="text-[11px] text-[#06B6D4] mt-1 font-mono tabular-nums whitespace-nowrap">
              {plan?.name || 'Starter'} · {remainingCount} restantes
            </p>
          </div>
          <button
            type="button"
            onClick={() => logout().then(onExitToSite)}
            className="dax-btn flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-[#1B1F28] hover:text-white cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Sair da conta
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      <AnimatePresence>
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-black/75 backdrop-blur-[2px]"
              onClick={() => setSidebarOpen(false)}
              aria-hidden="true"
            />
            <motion.aside
              initial={{ x: -290 }}
              animate={{ x: 0 }}
              exit={{ x: -290 }}
              transition={{ duration: 0.24, ease: DAX_EASE }}
              className="relative z-10 w-72 bg-[#111318] border-r border-zinc-800 p-5 flex flex-col justify-between overflow-y-auto"
            >
              <div>
                <div className="flex items-center justify-between mb-6">
                  <span className="font-display text-lg font-bold text-white">daxSites</span>
                  <button
                    type="button"
                    aria-label="Fechar menu"
                    onClick={() => setSidebarOpen(false)}
                    className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <nav aria-label="Menu mobile do painel" className="space-y-4">
                  {navSections.map((section) => (
                    <div key={section.title} className="space-y-1">
                      <p className="px-3 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                        {section.title}
                      </p>
                      {section.items.map((item, idx) => (
                        <motion.button
                          key={item.id}
                          type="button"
                          initial={{ opacity: 0, x: -12 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{
                            duration: 0.2,
                            delay: Math.min(idx * 0.025, 0.22),
                            ease: DAX_EASE,
                          }}
                          onClick={() => switchTab(item.id)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                            activeTab === item.id
                              ? 'bg-[#2563EB] text-white'
                              : 'text-zinc-300 hover:bg-[#1B1F28] hover:text-white'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2.5">
                            {item.icon}
                            <span>{item.label}</span>
                          </span>
                          {item.badge && (
                            <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#1B1F28] text-[#06B6D4] border border-zinc-700">
                              {item.badge}
                            </span>
                          )}
                        </motion.button>
                      ))}
                    </div>
                  ))}
                </nav>
              </div>
              <button
                type="button"
                onClick={() => logout().then(onExitToSite)}
                className="dax-btn mt-6 flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs font-medium text-zinc-300 hover:bg-[#1B1F28] hover:text-white cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                Sair da conta
              </button>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 border-b border-zinc-800/90 bg-[#090B0F]/90 backdrop-blur-md px-4 sm:px-8 flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Abrir menu lateral"
              onClick={() => setSidebarOpen(true)}
              className="dax-btn lg:hidden p-2 rounded-lg border border-zinc-800 bg-[#1B1F28] text-zinc-200 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="dax-btn hidden sm:inline-flex items-center gap-2.5 rounded-lg border border-zinc-700/85 bg-[#161921] px-3 py-1.5 text-xs text-zinc-400 hover:border-zinc-500 hover:text-white cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Busca rápida (ferramentas, projetos)...</span>
              <kbd className="rounded border border-zinc-700 bg-[#0D0F14] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                Ctrl+K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              aria-label="Abrir busca rápida"
              onClick={() => setCommandOpen(true)}
              className="dax-btn sm:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-700 bg-[#1B1F28] text-zinc-200 cursor-pointer"
            >
              <Search className="h-4 w-4" />
            </button>

            <span className="hidden md:inline-block text-xs font-mono text-zinc-400 tabular-nums">
              {usedCount}/{monthlyLimit} execuções
            </span>

            <button
              type="button"
              onClick={() => setAssistantOpen(true)}
              className="dax-btn inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1B1F28] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#06B6D4] hover:bg-[#242934] cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#06B6D4]" />
              <span className="hidden sm:inline">DAX Assistant</span>
            </button>

            <NotificationsPopover onNavigateTab={switchTab} />

            <DaxMagneticButton
              type="button"
              onClick={() => switchTab('prompt_enhancer')}
              className="dax-btn dax-btn-primary rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap"
            >
              Novo prompt
            </DaxMagneticButton>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto">
          <AnimatePresence>
            {subFeedback && (
              <motion.div
                role="status"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: DAX_EASE }}
                className={`mb-6 rounded-lg border px-4 py-3 text-xs ${
                  subFeedback.type === 'error'
                    ? 'border-red-500/40 bg-red-950/30 text-red-200'
                    : 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                }`}
              >
                {subFeedback.text}
              </motion.div>
            )}
          </AnimatePresence>

          <Suspense
            fallback={
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <DaxSkeletonCard className="h-44" />
                <DaxSkeletonCard className="h-44" />
              </div>
            }
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 10, scale: 0.994 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.996 }}
                transition={{ duration: 0.22, ease: DAX_EASE }}
              >
                {activeTab === 'overview' && (
                  <DashboardOverview
                    user={user}
                    plan={plan}
                    recentActivity={recentActivity}
                    recentProjects={recentProjects}
                    dailyUsage={dailyUsage}
                    projectCount={projectCount}
                    collectionCount={collectionCount}
                    achievements={achievements}
                    analytics={analytics}
                    onSwitchTab={switchTab}
                    onPrefillAndOpen={handlePrefillAndOpen}
                    onOpenAssistant={() => setAssistantOpen(true)}
                    onReopenProOnboarding={() => setProOnboardingOpen(true)}
                  />
                )}

                {(activeTab === 'prompt_enhancer' ||
                  activeTab === 'response_enhancer' ||
                  activeTab === 'prompt_master' ||
                  activeTab === 'prompt_analyzer') && (
                  <AiWorkspace
                    key={`${activeTab}-${prefillPrompt.slice(0, 24)}`}
                    activeTool={activeTab as ToolId}
                    initialPrompt={prefillPrompt}
                    onUpgradeClick={() => switchTab('plan')}
                    onSavedProject={() => {
                      refreshMe();
                      loadProjects();
                    }}
                    onSwitchToTool={(tool, prefillText) => {
                      setPrefillPrompt(prefillText);
                      switchTab(tool);
                    }}
                    onOpenAssistant={() => setAssistantOpen(true)}
                  />
                )}

                {activeTab === 'creator_sites' && (
                  <CreatorSitesView
                    onUpgradeClick={() => switchTab('plan')}
                    onNotify={setSubFeedback}
                  />
                )}

                {activeTab === 'pro_workspace' && (
                  <ProWorkspaceView
                    projects={projects}
                    onRefreshProjects={loadProjects}
                    onLaunchPrompt={handlePrefillAndOpen}
                    onUpgrade={() => switchTab('plan')}
                    onNotify={setSubFeedback}
                  />
                )}

                {activeTab === 'projects' && (
                  <ProjectsManager
                    projects={projects}
                    loading={subLoading}
                    onRefresh={loadProjects}
                    onOpenInAi={handlePrefillAndOpen}
                    onUpgrade={() => switchTab('plan')}
                    onNotify={setSubFeedback}
                  />
                )}

                {activeTab === 'history' && (
                  <HistoryView
                    items={historyItems}
                    plan={plan}
                    loading={subLoading}
                    onRefresh={loadHistory}
                    onOpenInAi={handlePrefillAndOpen}
                    onNotify={setSubFeedback}
                  />
                )}

                {activeTab === 'library' && (
                  <LibraryView
                    items={libraryItems}
                    loading={subLoading}
                    onOpenInAi={handlePrefillAndOpen}
                    onUpgrade={() => switchTab('plan')}
                    onNotify={setSubFeedback}
                    onSavedToProjects={() => {
                      refreshMe();
                      loadProjects();
                    }}
                  />
                )}

                {activeTab === 'academy' && (
                  <ProAcademyView
                    embeddedInDashboard
                    onTryPrompt={(tool, prompt) => handlePrefillAndOpen(prompt, tool)}
                    onExplorePro={() => switchTab('plan')}
                  />
                )}

                {activeTab === 'plan' && (
                  <BillingView
                    user={user}
                    plan={plan}
                    payments={payments}
                    gateways={gateways}
                    pixKeyConfigured={pixKeyConfigured}
                    pendingPlanIntent={pendingPlanIntent}
                    onClearPendingPlan={onClearPendingPlan}
                    onRefresh={loadBilling}
                    onNotify={setSubFeedback}
                  />
                )}

                {activeTab === 'referrals' && <ReferralsView />}

                {activeTab === 'support' && (
                  <SupportView user={user} onNotify={setSubFeedback} />
                )}

                {activeTab === 'settings' && (
                  <SettingsView
                    user={user}
                    adminStatus={adminStatus}
                    onPromotedToAdmin={() => switchTab('admin')}
                    onNotify={setSubFeedback}
                  />
                )}

                {activeTab === 'admin' && <AdminPanel />}
              </motion.div>
            </AnimatePresence>
          </Suspense>
        </main>
      </div>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        recentProjects={recentProjects}
        recentActivity={recentActivity}
        isAdmin={user?.role === 'admin'}
        onSelectTab={switchTab}
        onPrefillAndOpen={handlePrefillAndOpen}
      />

      {assistantOpen && (
        <Suspense fallback={null}>
          <DaxAssistantDrawer
            open={assistantOpen}
            activeTab={activeTab}
            onClose={() => setAssistantOpen(false)}
            onApplyResult={(readyPrompt, recommendedTool) =>
              handlePrefillAndOpen(readyPrompt, recommendedTool)
            }
            onUpgrade={() => switchTab('plan')}
          />
        </Suspense>
      )}

      <ProOnboardingModal
        open={proOnboardingOpen}
        onClose={() => setProOnboardingOpen(false)}
        onNavigateTab={switchTab}
      />
    </div>
  );
}
