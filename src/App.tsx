import React, { Suspense, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  ACTIVE_VIEW_STORAGE_KEY,
  AuthProvider,
  DASHBOARD_TAB_STORAGE_KEY,
  useAuth,
} from './context/AuthContext';
import { AppRoute, Navbar } from './components/Navbar';
import { PricingSection } from './components/PricingSection';
import type { DashboardTab } from './components/Dashboard';
import { CookieConsentBanner } from './components/legal/CookieConsentBanner';
import { LegalDocumentsModal } from './components/legal/LegalDocumentsModal';
import { LegalDocumentId } from './domain/compliance';
import { BillingCycle } from './types/api';
import { captureReferralCodeFromUrl } from './utils/funnel';
import { DAX_EASE, DaxSpinner } from './components/motion/MotionPrimitives';

const LandingPage = React.lazy(() =>
  import('./components/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const ProLandingPage = React.lazy(() =>
  import('./components/ProLandingPage').then((m) => ({ default: m.ProLandingPage }))
);
const PlanShowcaseView = React.lazy(() =>
  import('./components/PlanShowcaseView').then((m) => ({ default: m.PlanShowcaseView }))
);
const ProAcademyView = React.lazy(() =>
  import('./components/ProAcademyView').then((m) => ({ default: m.ProAcademyView }))
);
const AuthView = React.lazy(() =>
  import('./components/AuthView').then((m) => ({ default: m.AuthView }))
);
const Dashboard = React.lazy(() =>
  import('./components/Dashboard').then((m) => ({ default: m.Dashboard }))
);

const VALID_DASHBOARD_TABS = new Set<DashboardTab>([
  'overview',
  'prompt_enhancer',
  'response_enhancer',
  'prompt_master',
  'prompt_analyzer',
  'pro_workspace',
  'creator_sites',
  'projects',
  'history',
  'library',
  'academy',
  'plan',
  'referrals',
  'support',
  'settings',
  'admin',
]);

function readLocalStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocalStorage(key: string, value: string | null) {
  try {
    if (value === null) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage restriction
  }
}

const ROUTE_SEO: Record<AppRoute, { title: string; description: string }> = {
  landing: {
    title: 'daxSites — Plataforma SaaS de Engenharia de Prompts com IA',
    description:
      'Transforme ideias simples em prompts estruturados, audite instruções 0-100 e gerencie projetos com o DAX AI Engine.',
  },
  starter: {
    title: 'Plano Starter Gratuito (25/mês) — daxSites',
    description:
      'Comece gratuitamente no DAX AI Engine com 25 execuções mensais, Melhorador de Prompts, Melhorador de Respostas e Projetos na nuvem.',
  },
  pro: {
    title: 'DAXSites PRO — 250 Execuções Mensais e Ferramentas Avançadas de IA',
    description:
      'Desbloqueie Prompt Master, Analisador Pro Score, Coleções, Controle de Versões e AI Playground com 250 execuções mensais.',
  },
  studio: {
    title: 'Plano Studio (1.500/mês) + Creator Sites — daxSites',
    description:
      'Desbloqueie o Creator Sites para gerar e publicar sites completos com IA, 1.500 execuções mensais e 365 dias de retenção auditável no PostgreSQL.',
  },
  academy: {
    title: 'DAXSites PRO Academy — Guias Práticos de Engenharia de Prompts',
    description:
      'Aprenda técnicas práticas de engenharia de prompts, contexto, restrições e versionamento com testes diretos no DAX AI Engine.',
  },
  pricing: {
    title: 'Planos e Assinaturas — daxSites',
    description:
      'Compare Starter, PRO e Studio com pagamento via Pix ou Stripe e cancelamento a qualquer momento.',
  },
  login: {
    title: 'Entrar — daxSites',
    description: 'Acesse sua conta daxSites e o workspace do DAX AI Engine.',
  },
  register: {
    title: 'Criar conta gratuita — daxSites',
    description: 'Comece gratuitamente no plano Starter ou assine o plano PRO.',
  },
  reset: {
    title: 'Recuperar senha — daxSites',
    description: 'Redefina o acesso à sua conta daxSites com segurança.',
  },
  dashboard: {
    title: 'Painel do Assinante — daxSites',
    description: 'Workspace DAX AI Engine, projetos, coleções, histórico e assinatura.',
  },
  admin: {
    title: 'Admin Growth Center — daxSites',
    description: 'Gestão administrativa, funil comercial, Pix manual e cupons.',
  },
};

function resolveRouteFromHash(rawHash: string): AppRoute | null {
  const hash = rawHash.replace('#', '');
  if (hash === 'starter') return 'starter';
  if (hash === 'pro') return 'pro';
  if (hash === 'studio') return 'studio';
  if (hash === 'academy') return 'academy';
  if (hash === 'planos') return 'pricing';
  if (hash === 'painel') return 'dashboard';
  if (hash === 'inicio') return 'landing';
  if (hash === 'entrar') return 'login';
  if (hash === 'registrar') return 'register';
  return null;
}

function AppShell() {
  const { user, authReady, authFetch, refreshMe } = useAuth();
  const [route, setRoute] = useState<AppRoute>(() => {
    const hashRoute = resolveRouteFromHash(window.location.hash);
    if (hashRoute) return hashRoute;
    const savedView = readLocalStorage(ACTIVE_VIEW_STORAGE_KEY);
    if (savedView === 'dashboard') {
      return 'dashboard';
    }
    return 'landing';
  });
  const [dashboardTab, setDashboardTab] = useState<DashboardTab>(() => {
    const savedTab = readLocalStorage(DASHBOARD_TAB_STORAGE_KEY) as DashboardTab | null;
    if (savedTab && VALID_DASHBOARD_TABS.has(savedTab)) {
      return savedTab;
    }
    return 'overview';
  });
  const [pendingPlanIntent, setPendingPlanIntent] = useState<{
    slug: string;
    cycle: BillingCycle;
  } | null>(null);

  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [activeLegalDoc, setActiveLegalDoc] = useState<LegalDocumentId>('privacidade');
  const [cookieOpenCounter, setCookieOpenCounter] = useState(0);

  const openLegalDocument = (doc: LegalDocumentId) => {
    setActiveLegalDoc(doc);
    setLegalModalOpen(true);
  };

  useEffect(() => {
    captureReferralCodeFromUrl();
    const onHashChange = () => {
      const next = resolveRouteFromHash(window.location.hash);
      if (next) setRoute(next);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const onOpenLegal = (event: Event) => {
      const custom = event as CustomEvent<{ doc?: LegalDocumentId }>;
      openLegalDocument(custom.detail?.doc || 'privacidade');
    };
    const onOpenCookies = () => {
      setCookieOpenCounter((c) => c + 1);
    };
    window.addEventListener('daxsites:open-legal', onOpenLegal);
    window.addEventListener('daxsites:open-cookies', onOpenCookies);
    return () => {
      window.removeEventListener('daxsites:open-legal', onOpenLegal);
      window.removeEventListener('daxsites:open-cookies', onOpenCookies);
    };
  }, []);

  useEffect(() => {
    const seo = ROUTE_SEO[route] || ROUTE_SEO.landing;
    document.title = seo.title;
    const selectors = [
      { sel: 'meta[name="description"]', val: seo.description },
      { sel: 'meta[property="og:title"]', val: seo.title },
      { sel: 'meta[property="og:description"]', val: seo.description },
      { sel: 'meta[name="twitter:title"]', val: seo.title },
      { sel: 'meta[name="twitter:description"]', val: seo.description },
    ];
    for (const item of selectors) {
      const el = document.querySelector(item.sel);
      if (el) el.setAttribute('content', item.val);
    }
  }, [route]);

  useEffect(() => {
    if (!authReady) return;
    if (user) {
      if (route === 'login' || route === 'register' || route === 'reset') {
        writeLocalStorage(ACTIVE_VIEW_STORAGE_KEY, 'dashboard');
        setRoute('dashboard');
        window.history.replaceState(null, '', '#painel');
      } else if (route === 'dashboard' && dashboardTab === 'admin' && user.role !== 'admin') {
        setDashboardTab('overview');
        writeLocalStorage(DASHBOARD_TAB_STORAGE_KEY, 'overview');
      }
    } else if (route === 'dashboard' || route === 'admin') {
      writeLocalStorage(ACTIVE_VIEW_STORAGE_KEY, null);
      setRoute('login');
      window.history.replaceState(null, '', '#entrar');
    }
  }, [authReady, user, route, dashboardTab]);

  const navigate = (nextRoute: AppRoute, hash?: string) => {
    if ((nextRoute === 'dashboard' || nextRoute === 'admin') && !user) {
      setRoute('login');
      return;
    }
    if (nextRoute === 'admin') {
      writeLocalStorage(ACTIVE_VIEW_STORAGE_KEY, 'dashboard');
      writeLocalStorage(DASHBOARD_TAB_STORAGE_KEY, 'admin');
      setDashboardTab('admin');
      setRoute('dashboard');
      window.history.replaceState(null, '', '#painel');
      return;
    }
    if (nextRoute === 'dashboard') {
      writeLocalStorage(ACTIVE_VIEW_STORAGE_KEY, 'dashboard');
      setRoute('dashboard');
      window.history.replaceState(null, '', '#painel');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (
      nextRoute === 'landing' ||
      nextRoute === 'starter' ||
      nextRoute === 'pro' ||
      nextRoute === 'studio' ||
      nextRoute === 'academy' ||
      nextRoute === 'pricing'
    ) {
      writeLocalStorage(ACTIVE_VIEW_STORAGE_KEY, 'site');
    }

    setRoute(nextRoute);
    if (nextRoute === 'starter') window.history.replaceState(null, '', '#starter');
    else if (nextRoute === 'pro') window.history.replaceState(null, '', '#pro');
    else if (nextRoute === 'studio') window.history.replaceState(null, '', '#studio');
    else if (nextRoute === 'academy') window.history.replaceState(null, '', '#academy');
    else if (nextRoute === 'pricing') window.history.replaceState(null, '', '#planos');
    else if (nextRoute === 'landing' && !hash) window.history.replaceState(null, '', '#inicio');

    if (hash) {
      setTimeout(() => {
        document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');
    if (tab === 'plan' && user) {
      writeLocalStorage(ACTIVE_VIEW_STORAGE_KEY, 'dashboard');
      writeLocalStorage(DASHBOARD_TAB_STORAGE_KEY, 'plan');
      setDashboardTab('plan');
      setRoute('dashboard');
      window.history.replaceState(null, '', '#painel');
    }
  }, [user]);

  const handleSelectPlan = (planSlug: string, cycle: BillingCycle) => {
    setPendingPlanIntent({ slug: planSlug, cycle });
    if (!user) {
      setRoute('register');
      return;
    }
    writeLocalStorage(ACTIVE_VIEW_STORAGE_KEY, 'dashboard');
    writeLocalStorage(DASHBOARD_TAB_STORAGE_KEY, 'plan');
    setDashboardTab('plan');
    setRoute('dashboard');
    window.history.replaceState(null, '', '#painel');
  };

  const handleAuthSuccess = () => {
    const nextTab: DashboardTab = pendingPlanIntent ? 'plan' : 'overview';
    writeLocalStorage(ACTIVE_VIEW_STORAGE_KEY, 'dashboard');
    writeLocalStorage(DASHBOARD_TAB_STORAGE_KEY, nextTab);
    setDashboardTab(nextTab);
    setRoute('dashboard');
    window.history.replaceState(null, '', '#painel');
  };

  const handleSyncServerConsent = async (analyticsConsent: boolean) => {
    if (!user) return;
    await authFetch('/api/privacy/consent', {
      method: 'POST',
      body: JSON.stringify({ analyticsConsent }),
    });
    await refreshMe();
  };

  const renderGlobalComplianceOverlays = () => (
    <>
      <CookieConsentBanner
        isAuthenticated={Boolean(user)}
        onSyncServerConsent={handleSyncServerConsent}
        onOpenLegalDoc={openLegalDocument}
        externalOpenRequest={cookieOpenCounter}
      />
      <LegalDocumentsModal
        open={legalModalOpen}
        activeDoc={activeLegalDoc}
        onSelectDoc={setActiveLegalDoc}
        onClose={() => setLegalModalOpen(false)}
      />
    </>
  );

  if (!authReady && (route === 'dashboard' || readLocalStorage(ACTIVE_VIEW_STORAGE_KEY) === 'dashboard')) {
    return (
      <div className="min-h-screen bg-[#090B0F] flex flex-col items-center justify-center gap-3 text-sm text-zinc-300">
        <DaxSpinner className="h-6 w-6 text-[#06B6D4]" />
        <span>Restaurando sua conta daxSites...</span>
      </div>
    );
  }

  if (route === 'dashboard' && user) {
    return (
      <>
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#090B0F] flex flex-col items-center justify-center gap-3 text-sm text-zinc-300">
              <DaxSpinner className="h-6 w-6 text-[#06B6D4]" />
              <span>Carregando painel daxSites...</span>
            </div>
          }
        >
          <motion.div
            key="dashboard-shell"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.25, ease: DAX_EASE }}
          >
            <Dashboard
              key={dashboardTab}
              initialTab={dashboardTab}
              pendingPlanIntent={pendingPlanIntent}
              onClearPendingPlan={() => setPendingPlanIntent(null)}
              onExitToSite={() => {
                writeLocalStorage(ACTIVE_VIEW_STORAGE_KEY, 'site');
                setRoute('landing');
                window.history.replaceState(null, '', '#inicio');
              }}
            />
          </motion.div>
        </Suspense>
        {renderGlobalComplianceOverlays()}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#090B0F] text-[#F1F5F9]">
      <Navbar currentRoute={route} onNavigate={navigate} />

      <Suspense
        fallback={
          <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-sm text-zinc-300">
            <DaxSpinner className="h-6 w-6 text-[#06B6D4]" />
            <span>Carregando página daxSites...</span>
          </div>
        }
      >
        <AnimatePresence mode="wait">
          {route === 'landing' && (
            <motion.div
              key="route-landing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: DAX_EASE }}
            >
              <LandingPage
                onNavigate={navigate}
                onSelectPlan={handleSelectPlan}
                onOpenLegalDoc={openLegalDocument}
                onOpenCookiePrefs={() => setCookieOpenCounter((c) => c + 1)}
              />
            </motion.div>
          )}

          {(route === 'starter' || route === 'studio') && (
            <motion.div
              key={`route-plan-${route}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: DAX_EASE }}
            >
              <PlanShowcaseView
                slug={route}
                onNavigate={navigate}
                onSelectPlan={handleSelectPlan}
                currentPlanSlug={user?.planSlug}
              />
            </motion.div>
          )}

          {route === 'pro' && (
            <motion.div
              key="route-pro"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: DAX_EASE }}
            >
              <ProLandingPage
                onNavigate={navigate}
                onSelectPlan={handleSelectPlan}
                currentPlanSlug={user?.planSlug}
              />
            </motion.div>
          )}

          {route === 'academy' && (
            <motion.main
              key="route-academy"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: DAX_EASE }}
            >
              <ProAcademyView
                onExplorePro={() => navigate('pro')}
                onTryPrompt={
                  user
                    ? () => {
                        setDashboardTab('prompt_enhancer');
                        setRoute('dashboard');
                      }
                    : undefined
                }
              />
            </motion.main>
          )}

          {route === 'pricing' && (
            <motion.main
              key="route-pricing"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: DAX_EASE }}
            >
              <PricingSection
                onSelectPlan={handleSelectPlan}
                onOpenProPage={() => navigate('pro')}
                onOpenPlanPage={(slug) => navigate(slug)}
                currentPlanSlug={user?.planSlug}
              />
            </motion.main>
          )}

          {(route === 'login' || route === 'register' || route === 'reset') && (
            <motion.div
              key={`route-auth-${route}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: DAX_EASE }}
            >
              <AuthView
                mode={route}
                pendingPlan={pendingPlanIntent}
                onNavigate={navigate}
                onSuccess={handleAuthSuccess}
                onOpenLegalDoc={openLegalDocument}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </Suspense>

      {renderGlobalComplianceOverlays()}
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </MotionConfig>
  );
}
