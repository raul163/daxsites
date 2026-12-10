import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'motion/react';
import {
  DAX_DURATION,
  DAX_EASE,
  DAX_EXPO_OUT,
  DAX_SPRING_GENTLE,
  DAX_SPRING_SNAPPY,
  DAX_STAGGER,
  DAX_VIEWPORT,
  useFinePointer,
} from './motionConfig';

export {
  DAX_DURATION,
  DAX_EASE,
  DAX_EXPO_OUT,
  DAX_SPRING_GENTLE,
  DAX_SPRING_SNAPPY,
  DAX_STAGGER,
  DAX_VIEWPORT,
  useFinePointer,
};

interface DaxMaskedWordRevealProps {
  text: string;
  className?: string;
  highlightWords?: string[];
  delay?: number;
  wordDelay?: number;
}

/**
 * Word-by-word masked vertical slide reveal for primary Hero headlines.
 * Falls back immediately to static crisp typography under prefers-reduced-motion.
 */
export function DaxMaskedWordReveal({
  text,
  className = '',
  highlightWords = [],
  delay = 0.06,
  wordDelay = 0.045,
}: DaxMaskedWordRevealProps) {
  const prefersReduced = useReducedMotion();
  const words = text.split(' ');
  const highlightSet = new Set(highlightWords.map((w) => w.toLowerCase()));

  if (prefersReduced) {
    return (
      <h1 className={className}>
        {words.map((word, idx) => {
          const clean = word.replace(/[.,!?;:]/g, '').toLowerCase();
          const isHighlight = highlightSet.has(clean);
          return (
            <span
              key={`${word}-${idx}`}
              className={
                isHighlight
                  ? 'bg-gradient-to-r from-[#60A5FA] via-[#38BDF8] to-[#06B6D4] bg-clip-text text-transparent'
                  : undefined
              }
            >
              {word}
              {idx < words.length - 1 ? ' ' : ''}
            </span>
          );
        })}
      </h1>
    );
  }

  return (
    <h1 className={className} aria-label={text}>
      {words.map((word, idx) => {
        const clean = word.replace(/[.,!?;:]/g, '').toLowerCase();
        const isHighlight = highlightSet.has(clean);
        return (
          <span
            key={`${word}-${idx}`}
            aria-hidden="true"
            className="inline-block overflow-hidden align-bottom pb-[0.06em] -mb-[0.06em]"
          >
            <motion.span
              initial={{ y: '108%', opacity: 0 }}
              animate={{ y: '0%', opacity: 1 }}
              transition={{
                duration: 0.48,
                delay: delay + idx * wordDelay,
                ease: DAX_EASE,
              }}
              className={`inline-block ${
                isHighlight
                  ? 'bg-gradient-to-r from-[#60A5FA] via-[#38BDF8] to-[#06B6D4] bg-clip-text text-transparent'
                  : ''
              }`}
            >
              {word}
            </motion.span>
            {idx < words.length - 1 ? '\u00A0' : ''}
          </span>
        );
      })}
    </h1>
  );
}

interface DaxRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  blur?: boolean;
}

/**
 * Scroll-triggered entrance animation for sections and blocks.
 * Uses subtle depth and blur-settle on desktop fine pointers.
 */
export function DaxReveal({
  children,
  className = '',
  delay = 0,
  y = 18,
  blur = false,
}: DaxRevealProps) {
  const prefersReduced = useReducedMotion();
  const finePointer = useFinePointer();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  const useBlur = blur && finePointer;
  return (
    <motion.div
      initial={{
        opacity: 0,
        y,
        ...(useBlur ? { filter: 'blur(4px)' } : {}),
      }}
      whileInView={{
        opacity: 1,
        y: 0,
        ...(useBlur ? { filter: 'blur(0px)' } : {}),
      }}
      viewport={DAX_VIEWPORT}
      transition={{ duration: DAX_DURATION.medium, delay, ease: DAX_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface DaxStaggerGridProps {
  children: React.ReactNode;
  className?: string;
  stagger?: number;
}

export function DaxStaggerGrid({
  children,
  className = '',
  stagger = DAX_STAGGER.normal,
}: DaxStaggerGridProps) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={DAX_VIEWPORT}
      variants={{
        hidden: {},
        visible: {
          transition: { staggerChildren: stagger },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function DaxStaggerItem({
  children,
  className = '',
  variant = 'rise',
}: {
  children: React.ReactNode;
  className?: string;
  variant?: 'rise' | 'scale' | 'slideLeft';
}) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  const hiddenState =
    variant === 'scale'
      ? { opacity: 0, y: 12, scale: 0.96 }
      : variant === 'slideLeft'
        ? { opacity: 0, x: -16 }
        : { opacity: 0, y: 16 };

  const visibleState =
    variant === 'scale'
      ? { opacity: 1, y: 0, scale: 1 }
      : variant === 'slideLeft'
        ? { opacity: 1, x: 0 }
        : { opacity: 1, y: 0 };

  return (
    <motion.div
      variants={{
        hidden: hiddenState,
        visible: {
          ...visibleState,
          transition: { duration: 0.36, ease: DAX_EASE },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface DaxSpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  tilt?: boolean;
  maxTiltDeg?: number;
}

/**
 * Interactive premium SaaS card with pointer-tracked spotlight sheen and optional
 * restrained 3D micro-tilt (<= 2.2deg) exclusively on desktop fine pointers.
 * Zero React re-renders during pointer movement via direct CSS custom properties.
 */
export function DaxSpotlightCard({
  children,
  className = '',
  innerClassName = 'h-full flex flex-col justify-between',
  tilt = false,
  maxTiltDeg = 2.2,
}: DaxSpotlightCardProps) {
  const prefersReduced = useReducedMotion();
  const finePointer = useFinePointer();
  const cardRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);

  const enableInteractive = finePointer && !prefersReduced;

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!enableInteractive || e.pointerType !== 'mouse') return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      el.style.setProperty('--dax-mx', `${x}px`);
      el.style.setProperty('--dax-my', `${y}px`);
      el.style.setProperty('--dax-spot-opacity', '1');
      if (tilt && rect.width > 0 && rect.height > 0) {
        const nx = (x / rect.width - 0.5) * 2;
        const ny = (y / rect.height - 0.5) * 2;
        const rx = (-ny * maxTiltDeg).toFixed(2);
        const ry = (nx * maxTiltDeg).toFixed(2);
        el.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translate3d(0, -2.5px, 0)`;
      }
    });
  };

  const handlePointerLeave = () => {
    const el = cardRef.current;
    if (!el) return;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    el.style.setProperty('--dax-spot-opacity', '0');
    if (tilt) {
      el.style.transform = '';
    }
  };

  return (
    <div
      ref={cardRef}
      onPointerMove={enableInteractive ? handlePointerMove : undefined}
      onPointerLeave={enableInteractive ? handlePointerLeave : undefined}
      className={`dax-card relative overflow-hidden ${className}`}
    >
      {enableInteractive && (
        <div
          aria-hidden="true"
          style={{ opacity: 'var(--dax-spot-opacity, 0)' }}
          className="dax-spotlight-layer pointer-events-none absolute inset-0 z-0"
        />
      )}
      <div className={`relative z-10 ${innerClassName}`}>{children}</div>
    </div>
  );
}

interface DaxMagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  strength?: number;
}

/**
 * Primary CTA button with subtle <= 4px magnetic pull on fine desktop pointers
 * via MotionValues (no React state re-renders) + crisp tactile press.
 */
export function DaxMagneticButton({
  children,
  className = '',
  strength = 4,
  disabled,
  onPointerMove,
  onPointerLeave,
  ...rest
}: DaxMagneticButtonProps) {
  const prefersReduced = useReducedMotion();
  const finePointer = useFinePointer();
  const btnRef = useRef<HTMLButtonElement>(null);

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, DAX_SPRING_GENTLE);
  const y = useSpring(rawY, DAX_SPRING_GENTLE);

  const enableMagnetic = finePointer && !prefersReduced && !disabled;

  const handleMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    onPointerMove?.(e);
    if (!enableMagnetic || e.pointerType !== 'mouse' || !btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const offsetX = ((e.clientX - rect.left) / rect.width - 0.5) * 2 * strength;
    const offsetY = ((e.clientY - rect.top) / rect.height - 0.5) * 2 * strength;
    rawX.set(offsetX);
    rawY.set(offsetY);
  };

  const handleLeave = (e: React.PointerEvent<HTMLButtonElement>) => {
    onPointerLeave?.(e);
    rawX.set(0);
    rawY.set(0);
  };

  if (prefersReduced) {
    return (
      <button ref={btnRef} disabled={disabled} className={className} {...rest}>
        {children}
      </button>
    );
  }

  return (
    <motion.button
      ref={btnRef}
      style={enableMagnetic ? { x, y } : undefined}
      whileTap={disabled ? undefined : { scale: 0.975 }}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      disabled={disabled}
      className={className}
      {...(rest as Record<string, unknown>)}
    >
      {children}
    </motion.button>
  );
}

interface AnimatedNumberProps {
  value: number;
  durationMs?: number;
  formatter?: (val: number) => string;
  className?: string;
}

/**
 * Smooth numeric count-up preserving tabular-nums and respecting reduced-motion.
 */
export function AnimatedNumber({
  value,
  durationMs = 540,
  formatter = (v) => String(Math.round(v)),
  className = '',
}: AnimatedNumberProps) {
  const prefersReduced = useReducedMotion();
  const [displayValue, setDisplayValue] = useState(value);
  const previousRef = useRef(0);

  useEffect(() => {
    if (prefersReduced) {
      previousRef.current = value;
      setDisplayValue(value);
      return;
    }

    const startValue = previousRef.current;
    const delta = value - startValue;
    if (delta === 0) {
      setDisplayValue(value);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.max(0, Math.min(1, elapsed / durationMs));
      const eased = 1 - Math.pow(1 - t, 3);
      const next = startValue + delta * eased;
      setDisplayValue(next);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        previousRef.current = value;
        setDisplayValue(value);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs, prefersReduced]);

  return <span className={`tabular-nums ${className}`}>{formatter(displayValue)}</span>;
}

export function DaxSpinner({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      className={`animate-spin text-current ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeOpacity="0.22"
        strokeWidth="2.5"
      />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Animated SVG radial gauge (0-100) for Prompt Analyzer scores.
 */
export function DaxCircularGauge({
  score,
  size = 76,
}: {
  score: number;
  size?: number;
}) {
  const prefersReduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, score));
  const strokeWidth = 6;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    clamped >= 80 ? '#10B981' : clamped >= 55 ? '#06B6D4' : '#F59E0B';

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(63, 63, 70, 0.85)"
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={prefersReduced ? { strokeDashoffset: targetOffset } : { strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: targetOffset }}
          transition={{ duration: 0.72, ease: DAX_EASE }}
        />
      </svg>
      <span className="absolute font-mono text-base font-bold text-white tabular-nums">
        <AnimatedNumber value={clamped} durationMs={650} />
      </span>
    </div>
  );
}

/**
 * Bespoke DAX AI Engine neural/orbital processing visual.
 * Displays during real backend processing and transitions cleanly out on completion.
 */
export function DaxProcessingState({
  label = 'Processando no DAX AI Engine...',
  sublabel = 'Estruturando contexto, requisitos e formatação em Markdown.',
}: {
  label?: string;
  sublabel?: string;
}) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.22, ease: DAX_EASE }}
      className="space-y-4 py-3"
    >
      <div className="relative overflow-hidden rounded-xl border border-zinc-700/80 bg-gradient-to-br from-[#161921] via-[#111318] to-[#0D0F14] p-5 space-y-3.5 shadow-[0_14px_34px_-18px_rgba(0,0,0,0.65)]">
        <div className="flex items-center gap-4">
          <div className="relative flex h-11 w-11 shrink-0 items-center justify-center">
            <svg viewBox="0 0 48 48" className="h-11 w-11" aria-hidden="true">
              <circle
                cx="24"
                cy="24"
                r="20"
                fill="none"
                stroke="rgba(37, 99, 235, 0.22)"
                strokeWidth="1.5"
              />
              <circle
                cx="24"
                cy="24"
                r="20"
                fill="none"
                stroke="#06B6D4"
                strokeWidth="2"
                strokeDasharray="34 92"
                strokeLinecap="round"
                className={prefersReduced ? '' : 'dax-neural-orbit'}
              />
              <circle
                cx="24"
                cy="24"
                r="13"
                fill="none"
                stroke="#2563EB"
                strokeWidth="1.75"
                strokeDasharray="24 58"
                strokeLinecap="round"
                className={prefersReduced ? '' : 'dax-neural-orbit-reverse'}
              />
              <circle cx="24" cy="24" r="4" fill="#06B6D4" />
            </svg>
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-xs sm:text-sm font-semibold text-white truncate">{label}</p>
            <p className="text-[11px] text-zinc-300 mt-0.5 leading-relaxed">{sublabel}</p>
          </div>
        </div>

        <div className="h-1 w-full rounded-full bg-zinc-800/90 dax-beam-line" />
      </div>

      <div className="space-y-2.5 px-1">
        <div className="h-4 w-3/4 rounded dax-shimmer" />
        <div className="h-4 w-full rounded dax-shimmer" />
        <div className="h-4 w-5/6 rounded dax-shimmer" />
        <div className="h-4 w-2/3 rounded dax-shimmer" />
      </div>
    </motion.div>
  );
}

export function DaxSkeletonCard({ className = 'h-44' }: { className?: string }) {
  return <div className={`rounded-xl border border-zinc-800 dax-shimmer ${className}`} />;
}

interface DaxModalShellProps {
  open: boolean;
  onClose: () => void;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  maxWidthClass?: string;
  alignTop?: boolean;
  children: React.ReactNode;
}

export function DaxModalShell({
  open,
  onClose,
  ariaLabel,
  ariaLabelledBy,
  maxWidthClass = 'max-w-lg',
  alignTop = false,
  children,
}: DaxModalShellProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className={`fixed inset-0 z-50 flex justify-center bg-black/75 backdrop-blur-[3px] p-4 ${
            alignTop ? 'items-start pt-20' : 'items-center'
          }`}
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.955, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.24, ease: DAX_EASE }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full ${maxWidthClass} rounded-xl border border-zinc-700/80 bg-[#161921] shadow-[0_24px_60px_-15px_rgba(0,0,0,0.85)] overflow-hidden`}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
