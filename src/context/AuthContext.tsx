import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import {
  AchievementBadge,
  DailyUsagePoint,
  GenerationItem,
  PlanItem,
  ProjectItem,
  UserAnalyticsSummary,
  UserProfile,
} from '../types/api';
import { clearStoredReferralCode, getStoredReferralCode } from '../utils/funnel';

export const ACTIVE_VIEW_STORAGE_KEY = 'daxsites_active_view';
export const DASHBOARD_TAB_STORAGE_KEY = 'daxsites_dashboard_tab';
const LEGACY_TOKEN_STORAGE_KEY = 'daxsites_token';

function writeStorage(key: string, value: string | null) {
  try {
    if (value === null) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage restriction in private browsing
  }
}

interface AuthContextValue {
  user: UserProfile | null;
  plan: PlanItem | null;
  recentActivity: GenerationItem[];
  recentProjects: ProjectItem[];
  dailyUsage: DailyUsagePoint[];
  projectCount: number;
  collectionCount: number;
  achievements: AchievementBadge[];
  analytics: UserAnalyticsSummary | null;
  enabledTools: Record<string, boolean>;
  loading: boolean;
  authReady: boolean;
  refreshMe: () => Promise<boolean>;
  loginWithEmail: (
    email: string,
    password: string,
    totpCode?: string
  ) => Promise<{ requiresMfa?: boolean }>;
  registerWithEmail: (
    name: string,
    email: string,
    password: string
  ) => Promise<{ previewVerificationToken?: string }>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  authFetch: (url: string, options?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const loggedOutRef = useRef<boolean>(false);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [plan, setPlan] = useState<PlanItem | null>(null);
  const [recentActivity, setRecentActivity] = useState<GenerationItem[]>([]);
  const [recentProjects, setRecentProjects] = useState<ProjectItem[]>([]);
  const [dailyUsage, setDailyUsage] = useState<DailyUsagePoint[]>([]);
  const [projectCount, setProjectCount] = useState<number>(0);
  const [collectionCount, setCollectionCount] = useState<number>(0);
  const [achievements, setAchievements] = useState<AchievementBadge[]>([]);
  const [analytics, setAnalytics] = useState<UserAnalyticsSummary | null>(null);
  const [enabledTools, setEnabledTools] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState<boolean>(false);
  const [authReady, setAuthReady] = useState<boolean>(false);

  const applyAccountPayload = useCallback((data: Record<string, unknown>) => {
    setUser((data.user as UserProfile) || null);
    setPlan((data.plan as PlanItem) || null);
    setRecentActivity((data.recentActivity as GenerationItem[]) || []);
    setRecentProjects((data.recentProjects as ProjectItem[]) || []);
    setDailyUsage((data.dailyUsage as DailyUsagePoint[]) || []);
    setProjectCount(typeof data.projectCount === 'number' ? data.projectCount : 0);
    setCollectionCount(typeof data.collectionCount === 'number' ? data.collectionCount : 0);
    setAchievements((data.achievements as AchievementBadge[]) || []);
    setAnalytics((data.analytics as UserAnalyticsSummary) || null);
    setEnabledTools((data.enabledTools as Record<string, boolean>) || {});
  }, []);

  const clearAccountState = useCallback(() => {
    setUser(null);
    setPlan(null);
    setRecentActivity([]);
    setRecentProjects([]);
    setDailyUsage([]);
    setProjectCount(0);
    setCollectionCount(0);
    setAchievements([]);
    setAnalytics(null);
  }, []);

  const authFetch = useCallback(async (url: string, options: RequestInit = {}) => {
    const headers = new Headers(options.headers || {});
    if (!headers.has('X-Requested-With')) {
      headers.set('X-Requested-With', 'XMLHttpRequest');
    }
    if (!headers.has('Content-Type') && options.body && typeof options.body === 'string') {
      headers.set('Content-Type', 'application/json');
    }
    return fetch(url, {
      ...options,
      credentials: 'include',
      headers,
    });
  }, []);

  const refreshMe = useCallback(async (): Promise<boolean> => {
    setLoading(true);
    try {
      const res = await authFetch('/api/auth/session');
      if (!res.ok) {
        return false;
      }
      const data = await res.json();
      if (!data?.authenticated || !data?.user) {
        clearAccountState();
        return false;
      }
      applyAccountPayload(data);
      return true;
    } catch {
      return false;
    } finally {
      setLoading(false);
    }
  }, [applyAccountPayload, authFetch, clearAccountState]);

  useEffect(() => {
    // Purge legacy plaintext token from localStorage (migrated to HttpOnly cookie sessions)
    writeStorage(LEGACY_TOKEN_STORAGE_KEY, null);

    let active = true;
    let unsubscribeFirebase: (() => void) | null = null;
    let safetyTimer: ReturnType<typeof setTimeout> | null = null;

    const finishReady = () => {
      if (safetyTimer) {
        clearTimeout(safetyTimer);
        safetyTimer = null;
      }
      if (active) setAuthReady(true);
    };

    const hydrateSession = async () => {
      const authenticated = await refreshMe();
      if (!active) return;
      if (authenticated) {
        finishReady();
        return;
      }

      // Check if Firebase Auth holds a persisted Google session and exchange for HttpOnly cookie
      safetyTimer = setTimeout(() => {
        finishReady();
      }, 1400);

      unsubscribeFirebase = onAuthStateChanged(auth, async (fbUser) => {
        if (!active) return;
        if (!fbUser || loggedOutRef.current) {
          finishReady();
          return;
        }
        try {
          const idToken = await fbUser.getIdToken();
          const res = await fetch('/api/auth/firebase-session', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'XMLHttpRequest',
            },
            body: JSON.stringify({ idToken }),
          });
          if (res.ok) {
            await refreshMe();
          }
        } catch {
          // Ignore transient Firebase exchange errors on startup
        } finally {
          finishReady();
        }
      });
    };

    hydrateSession();

    return () => {
      active = false;
      if (safetyTimer) clearTimeout(safetyTimer);
      if (unsubscribeFirebase) unsubscribeFirebase();
    };
  }, [refreshMe]);

  const loginWithEmail = useCallback(
    async (email: string, password: string, totpCode?: string) => {
      loggedOutRef.current = false;
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          email,
          password,
          ...(totpCode ? { totpCode } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Falha ao entrar na conta.');
      }
      if (data.requiresMfa) {
        return { requiresMfa: true };
      }
      await refreshMe();
      setAuthReady(true);
      return {};
    },
    [refreshMe]
  );

  const registerWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      loggedOutRef.current = false;
      const referralCode = getStoredReferralCode();
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          name,
          email,
          password,
          ...(referralCode ? { referralCode } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Falha ao criar conta.');
      }
      clearStoredReferralCode();
      await refreshMe();
      setAuthReady(true);
      return { previewVerificationToken: data.previewVerificationToken };
    },
    [refreshMe]
  );

  const loginWithGoogle = useCallback(async () => {
    loggedOutRef.current = false;
    const result = await signInWithPopup(auth, googleAuthProvider);
    const idToken = await result.user.getIdToken();
    const referralCode = getStoredReferralCode();
    const res = await fetch('/api/auth/firebase-session', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({
        idToken,
        ...(referralCode ? { referralCode } : {}),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Falha ao autenticar com Google.');
    }
    clearStoredReferralCode();
    await refreshMe();
    setAuthReady(true);
  }, [refreshMe]);

  const logout = useCallback(async () => {
    loggedOutRef.current = true;
    writeStorage(ACTIVE_VIEW_STORAGE_KEY, null);
    writeStorage(DASHBOARD_TAB_STORAGE_KEY, null);
    writeStorage(LEGACY_TOKEN_STORAGE_KEY, null);
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
    } catch {
      // Ignore logout network errors
    }
    try {
      await signOut(auth);
    } catch {
      // Ignore if not signed into Firebase
    }
    clearAccountState();
  }, [clearAccountState]);

  return (
    <AuthContext.Provider
      value={{
        user,
        plan,
        recentActivity,
        recentProjects,
        dailyUsage,
        projectCount,
        collectionCount,
        achievements,
        analytics,
        enabledTools,
        loading,
        authReady,
        refreshMe,
        loginWithEmail,
        registerWithEmail,
        loginWithGoogle,
        logout,
        authFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser utilizado dentro de AuthProvider.');
  return ctx;
}
