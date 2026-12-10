import { useEffect, useState } from 'react';

/**
 * daxSites Ultra Motion 10X — Centralized Motion Tokens & Device Capabilities
 */

export const DAX_EASE = [0.22, 1, 0.36, 1] as const;
export const DAX_EXPO_OUT = [0.16, 1, 0.3, 1] as const;
export const DAX_EXIT_EASE = [0.4, 0, 1, 1] as const;

export const DAX_SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 34,
  mass: 0.85,
};

export const DAX_SPRING_GENTLE = {
  type: 'spring' as const,
  stiffness: 280,
  damping: 26,
  mass: 0.9,
};

export const DAX_DURATION = {
  micro: 0.14,
  fast: 0.22,
  medium: 0.36,
  slow: 0.54,
} as const;

export const DAX_STAGGER = {
  tight: 0.04,
  normal: 0.065,
  dramatic: 0.09,
} as const;

export const DAX_VIEWPORT = {
  once: true,
  amount: 0.1,
} as const;

/**
 * Detects whether the primary pointer supports fine hover (desktop mouse/trackpad).
 * Suppresses cursor-reactive tilt, spotlight, and magnetic pull on touch devices.
 */
export function useFinePointer(): boolean {
  const [finePointer, setFinePointer] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const onChange = (e: MediaQueryListEvent) => setFinePointer(e.matches);
    setFinePointer(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return finePointer;
}
