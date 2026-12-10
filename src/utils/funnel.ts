import { hasAnalyticsConsent } from '../components/legal/CookieConsentBanner';

const SESSION_KEY = 'daxsites_funnel_session';
const REF_STORAGE_KEY = 'daxsites_referral_code';

export function getOrCreateFunnelSessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const generated = `dax_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem(SESSION_KEY, generated);
    return generated;
  } catch {
    return 'dax_anon';
  }
}

export async function trackFunnelEvent(params: {
  eventType:
    | 'landing_view'
    | 'pro_page_view'
    | 'academy_view'
    | 'demo_run'
    | 'calculator_used'
    | 'checkout_started'
    | 'coupon_applied'
    | 'referral_shared';
  planSlug?: string;
  source?: string;
}) {
  try {
    // LGPD Opt-In Guard: only transmit non-essential funnel telemetry with user consent
    if (!hasAnalyticsConsent()) return;

    await fetch('/api/funnel/event', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({
        eventType: params.eventType,
        sessionId: getOrCreateFunnelSessionId(),
        planSlug: params.planSlug,
        source: params.source,
      }),
    });
  } catch {
    // Non-blocking funnel telemetry
  }
}

export function captureReferralCodeFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref')?.trim().toUpperCase();
    if (ref && /^[A-Z0-9]{4,20}$/.test(ref)) {
      sessionStorage.setItem(REF_STORAGE_KEY, ref);
      return ref;
    }
    return sessionStorage.getItem(REF_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function getStoredReferralCode(): string | null {
  try {
    return sessionStorage.getItem(REF_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function clearStoredReferralCode(): void {
  try {
    sessionStorage.removeItem(REF_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
