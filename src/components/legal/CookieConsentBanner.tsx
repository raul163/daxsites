import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import {
  COOKIE_CONSENT_STORAGE_KEY,
  COOKIE_CONSENT_VERSION,
  CookieConsentPreference,
  LegalDocumentId,
  sanitizeCookiePreference,
} from '../../domain/compliance';
import { DAX_EASE } from '../motion/MotionPrimitives';

export function readStoredCookiePreference(): CookieConsentPreference | null {
  try {
    const raw = window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    if (!raw) return null;
    return sanitizeCookiePreference(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function hasAnalyticsConsent(): boolean {
  const pref = readStoredCookiePreference();
  return Boolean(pref?.analytics);
}

interface CookieConsentBannerProps {
  isAuthenticated: boolean;
  onSyncServerConsent?: (analyticsConsent: boolean) => Promise<void>;
  onOpenLegalDoc: (doc: LegalDocumentId) => void;
  externalOpenRequest?: number;
}

export function CookieConsentBanner({
  isAuthenticated,
  onSyncServerConsent,
  onOpenLegalDoc,
  externalOpenRequest = 0,
}: CookieConsentBannerProps) {
  const [savedPref, setSavedPref] = useState<CookieConsentPreference | null>(() =>
    readStoredCookiePreference()
  );
  const [showCustomize, setShowCustomize] = useState(false);
  const [analyticsChecked, setAnalyticsChecked] = useState(false);
  const [forceVisible, setForceVisible] = useState(false);

  useEffect(() => {
    if (externalOpenRequest > 0) {
      const latest = readStoredCookiePreference();
      setAnalyticsChecked(Boolean(latest?.analytics));
      setShowCustomize(true);
      setForceVisible(true);
    }
  }, [externalOpenRequest]);

  const persistChoice = async (analytics: boolean) => {
    const nextPref: CookieConsentPreference = {
      essential: true,
      analytics,
      updatedAt: new Date().toISOString(),
      version: COOKIE_CONSENT_VERSION,
    };
    try {
      window.localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, JSON.stringify(nextPref));
    } catch {
      // Ignore storage error
    }
    setSavedPref(nextPref);
    setForceVisible(false);
    setShowCustomize(false);

    if (isAuthenticated && onSyncServerConsent) {
      try {
        await onSyncServerConsent(analytics);
      } catch {
        // Non-blocking sync
      }
    }
  };

  const visible = forceVisible || !savedPref;

  return (
    <AnimatePresence>
      {visible && (
        <motion.aside
          aria-label="Preferências de cookies e privacidade"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          transition={{ duration: 0.24, ease: DAX_EASE }}
          className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-3xl rounded-xl border border-zinc-700/85 bg-[#161921]/96 p-4 sm:p-5 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.85)] backdrop-blur-md"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="h-5 w-5 text-[#06B6D4] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-display text-sm font-bold text-white">
                  Privacidade e Cookies (LGPD)
                </p>
                <p className="text-xs text-zinc-300 mt-1 leading-relaxed">
                  Utilizamos cookies estritamente necessários (HttpOnly) para manter sua sessão
                  protegida ao sair e retornar ao site. A medição de funil e analytics é opcional
                  e só é ativada se você concordar.{' '}
                  <button
                    type="button"
                    onClick={() => onOpenLegalDoc('cookies')}
                    className="text-[#06B6D4] hover:underline cursor-pointer font-medium"
                  >
                    Ler Política de Cookies
                  </button>
                </p>
              </div>
            </div>
            {savedPref && (
              <button
                type="button"
                aria-label="Fechar preferências de cookies"
                onClick={() => setForceVisible(false)}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {showCustomize && (
            <div className="mt-4 space-y-2.5 rounded-lg border border-zinc-800 bg-[#0D0F14] p-3.5 text-xs">
              <label className="flex items-start justify-between gap-3">
                <div>
                  <span className="font-semibold text-white">
                    Cookies Essenciais de Autenticação e Segurança
                  </span>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Necessários para login persistente seguro, proteção CSRF e checkout.
                  </p>
                </div>
                <span className="font-mono text-[11px] text-emerald-400 shrink-0">
                  Sempre ativo
                </span>
              </label>

              <label className="flex items-start justify-between gap-3 pt-2.5 border-t border-zinc-800/80 cursor-pointer">
                <div>
                  <span className="font-semibold text-white">
                    Métricas e Melhoria de Produto (Opcional)
                  </span>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Eventos agregados de navegação e uso da calculadora para aprimorar o daxSites.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={analyticsChecked}
                  onChange={(e) => setAnalyticsChecked(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-zinc-600 bg-[#161921] text-[#2563EB] focus:ring-[#06B6D4]"
                />
              </label>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5">
            {!showCustomize ? (
              <button
                type="button"
                onClick={() => {
                  setAnalyticsChecked(Boolean(savedPref?.analytics));
                  setShowCustomize(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1B1F28] px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-[#242934] hover:text-white cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                Personalizar
              </button>
            ) : (
              <button
                type="button"
                onClick={() => persistChoice(analyticsChecked)}
                className="rounded-lg border border-[#06B6D4]/60 bg-[#06B6D4]/10 px-3.5 py-2 text-xs font-semibold text-[#06B6D4] hover:bg-[#06B6D4]/20 cursor-pointer whitespace-nowrap"
              >
                Salvar preferências
              </button>
            )}
            <button
              type="button"
              onClick={() => persistChoice(false)}
              className="rounded-lg border border-zinc-700 bg-[#1B1F28] px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-[#242934] hover:border-zinc-500 cursor-pointer whitespace-nowrap"
            >
              Somente essenciais
            </button>
            <button
              type="button"
              onClick={() => persistChoice(true)}
              className="dax-btn dax-btn-primary rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap"
            >
              Aceitar todos
            </button>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
