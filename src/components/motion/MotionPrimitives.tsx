import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  useVelocity,
} from 'motion/react';
import { Check, Search, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export function useMotionEnabled(): boolean {
  const systemReduced = useReducedMotion();
  const { preferences } = useApp();
  return !systemReduced && !preferences.reducedMotion;
}

/* ============================================================================
 * 18.1 TOGGLE SQUASH
 * ========================================================================== */
interface ToggleSquashProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  id?: string;
}

export const ToggleSquash: React.FC<ToggleSquashProps> = ({
  checked,
  onChange,
  label,
  id,
}) => {
  const motionEnabled = useMotionEnabled();
  const [pulseKey, setPulseKey] = useState(0);

  const handleToggle = () => {
    setPulseKey((k) => k + 1);
    onChange(!checked);
  };

  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={handleToggle}
      className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer items-center rounded-full border p-0.5 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3478F6] ${
        checked
          ? 'border-[#4CA5FF]/60 bg-[#3478F6]'
          : 'border-[rgba(11,16,32,0.14)] bg-slate-200 dark:border-[rgba(155,177,215,0.18)] dark:bg-[#131E33]'
      }`}
    >
      <motion.span
        key={motionEnabled ? pulseKey : 'static'}
        initial={false}
        animate={{
          x: checked ? 24 : 0,
          scaleX: motionEnabled && pulseKey > 0 ? [1, 1.42, 0.92, 1] : 1,
          scaleY: motionEnabled && pulseKey > 0 ? [1, 0.78, 1.05, 1] : 1,
        }}
        transition={{
          x: { type: 'spring', stiffness: 520, damping: 28, mass: 0.8 },
          scaleX: { duration: 0.32, times: [0, 0.35, 0.75, 1], ease: [0.16, 1, 0.3, 1] },
          scaleY: { duration: 0.32, times: [0, 0.35, 0.75, 1], ease: [0.16, 1, 0.3, 1] },
        }}
        style={{
          originX: checked ? 0 : 1,
        }}
        className="pointer-events-none block h-5.5 w-5.5 rounded-full bg-white shadow-sm"
      />
    </button>
  );
};

/* ============================================================================
 * 18.2 MAGNETIC BUTTON
 * ========================================================================== */
interface MagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'ghost';
  strength?: number;
}

export const MagneticButton: React.FC<MagneticButtonProps> = ({
  children,
  variant = 'primary',
  strength = 10,
  className = '',
  disabled,
  ...rest
}) => {
  const motionEnabled = useMotionEnabled();
  const ref = useRef<HTMLButtonElement>(null);
  const [isFinePointer, setIsFinePointer] = useState(false);

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const outerX = useSpring(rawX, { stiffness: 320, damping: 22, mass: 0.6 });
  const outerY = useSpring(rawY, { stiffness: 320, damping: 22, mass: 0.6 });
  const innerX = useTransform(outerX, (v) => v * 0.45);
  const innerY = useTransform(outerY, (v) => v * 0.45);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      setIsFinePointer(window.matchMedia('(pointer: fine)').matches);
    }
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!motionEnabled || !isFinePointer || disabled || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = ((e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)) * strength;
    const dy = ((e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)) * strength;
    rawX.set(dx);
    rawY.set(dy);
  };

  const handleMouseLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  const variantClasses =
    variant === 'primary'
      ? 'bg-[#3478F6] text-white hover:bg-[#4CA5FF] border border-[#4CA5FF]/40 shadow-sm'
      : variant === 'secondary'
        ? 'bg-white dark:bg-[#131E33] text-[#0A1020] dark:text-[#F5F7FF] border border-[rgba(11,16,32,0.12)] dark:border-[rgba(155,177,215,0.16)] hover:bg-[#EDF2FA] dark:hover:bg-[#1A2942]'
        : 'bg-transparent text-[#465570] dark:text-[#A5B1C7] hover:bg-slate-100 dark:hover:bg-[#131E33] border border-transparent';

  return (
    <motion.button
      ref={ref}
      style={motionEnabled && isFinePointer ? { x: outerX, y: outerY } : undefined}
      whileTap={motionEnabled && !disabled ? { scale: 0.97 } : undefined}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3478F6] disabled:opacity-50 disabled:cursor-not-allowed ${variantClasses} ${className}`}
      {...(rest as Record<string, unknown>)}
    >
      <motion.span
        style={motionEnabled && isFinePointer ? { x: innerX, y: innerY } : undefined}
        className="inline-flex items-center gap-2"
      >
        {children}
      </motion.span>
    </motion.button>
  );
};

/* ============================================================================
 * 18.3 TAB PILL GUIDE
 * ========================================================================== */
export interface TabOption<T extends string> {
  value: T;
  label: string;
}

interface TabPillGuideProps<T extends string> {
  options: TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
}

export function TabPillGuide<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'sm',
}: TabPillGuideProps<T>) {
  const motionEnabled = useMotionEnabled();
  const containerRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const leftVal = useMotionValue(0);
  const rightVal = useMotionValue(0);
  const prevLeftRef = useRef(0);

  const [ready, setReady] = useState(false);

  const leftSpring = useSpring(leftVal, { stiffness: 460, damping: 32 });
  const rightSpring = useSpring(rightVal, { stiffness: 460, damping: 32 });
  const widthSpring = useTransform([leftSpring, rightSpring], ([l, r]) =>
    Math.max(16, (r as number) - (l as number))
  );

  useEffect(() => {
    const btn = btnRefs.current[value];
    const container = containerRef.current;
    if (!btn || !container) return;

    const targetLeft = btn.offsetLeft;
    const targetRight = btn.offsetLeft + btn.offsetWidth;
    const movingRight = targetLeft >= prevLeftRef.current;
    prevLeftRef.current = targetLeft;

    if (!ready || !motionEnabled) {
      leftVal.jump(targetLeft);
      rightVal.jump(targetRight);
      leftSpring.jump(targetLeft);
      rightSpring.jump(targetRight);
      setReady(true);
      return;
    }

    if (movingRight) {
      rightVal.set(targetRight);
      const timer = setTimeout(() => leftVal.set(targetLeft), 55);
      return () => clearTimeout(timer);
    } else {
      leftVal.set(targetLeft);
      const timer = setTimeout(() => rightVal.set(targetRight), 55);
      return () => clearTimeout(timer);
    }
  }, [value, options, motionEnabled, ready, leftVal, rightVal, leftSpring, rightSpring]);

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className="relative inline-flex items-center rounded-lg border border-[rgba(11,16,32,0.10)] bg-[#EDF2FA] p-1 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#0B1020]"
    >
      {ready && (
        <motion.div
          aria-hidden="true"
          style={{ left: leftSpring, width: widthSpring }}
          className="pointer-events-none absolute top-1 bottom-1 rounded-md bg-white shadow-xs dark:bg-[#1A2942] dark:ring-1 dark:ring-[#4CA5FF]/25"
        />
      )}
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              btnRefs.current[opt.value] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`relative z-10 cursor-pointer rounded-md font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#3478F6] ${
              size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-1.5 text-sm'
            } ${
              active
                ? 'text-[#0A1020] dark:text-[#F5F7FF]'
                : 'text-[#465570] hover:text-[#0A1020] dark:text-[#A5B1C7] dark:hover:text-[#F5F7FF]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
};

/* ============================================================================
 * 18.4 SKELETON HANDOFF
 * ========================================================================== */
interface SkeletonHandoffProps {
  loading: boolean;
  skeleton: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const SkeletonHandoff: React.FC<SkeletonHandoffProps> = ({
  loading,
  skeleton,
  children,
  className = '',
}) => {
  const motionEnabled = useMotionEnabled();

  return (
    <div className={`relative ${className}`}>
      <AnimatePresence mode="wait">
        {loading ? (
          <motion.div
            key="skeleton"
            initial={{ opacity: 0.9 }}
            exit={
              motionEnabled
                ? {
                    opacity: 0,
                    filter: 'blur(2px)',
                    transition: { duration: 0.22, ease: [0.16, 1, 0.3, 1] },
                  }
                : { opacity: 0 }
            }
            className="shimmer-wave rounded-xl"
          >
            {skeleton}
          </motion.div>
        ) : (
          <motion.div
            key="content"
            initial={
              motionEnabled
                ? {
                    opacity: 0,
                    clipPath: 'inset(0 100% 0 0)',
                  }
                : { opacity: 1 }
            }
            animate={{
              opacity: 1,
              clipPath: 'inset(0 0% 0 0)',
            }}
            transition={{
              duration: motionEnabled ? 0.38 : 0,
              ease: [0.16, 1, 0.3, 1],
            }}
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

/* ============================================================================
 * 18.5 BUTTON TO PROGRESS
 * ========================================================================== */
interface ButtonToProgressProps {
  label: string;
  runningLabel?: string;
  doneLabel?: string;
  icon?: React.ReactNode;
  onRun: () => Promise<void> | void;
  durationMs?: number;
  className?: string;
}

export const ButtonToProgress: React.FC<ButtonToProgressProps> = ({
  label,
  runningLabel = 'Evaluating',
  doneLabel = 'Updated',
  icon,
  onRun,
  durationMs = 880,
  className = '',
}) => {
  const motionEnabled = useMotionEnabled();
  const [phase, setPhase] = useState<'idle' | 'running' | 'done'>('idle');
  const [progress, setProgress] = useState(0);

  const handleClick = async () => {
    if (phase === 'running') return;
    setPhase('running');
    setProgress(8);

    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      const pct = Math.min(96, Math.round((elapsed / durationMs) * 96));
      setProgress(pct);
      if (elapsed < durationMs) {
        requestAnimationFrame(tick);
      }
    };
    requestAnimationFrame(tick);

    await Promise.all([
      Promise.resolve(onRun()),
      new Promise((res) => setTimeout(res, durationMs)),
    ]);

    setProgress(100);
    setPhase('done');
    setTimeout(() => {
      setPhase('idle');
      setProgress(0);
    }, 1500);
  };

  return (
    <motion.button
      type="button"
      onClick={handleClick}
      whileTap={motionEnabled && phase === 'idle' ? { scale: 0.96 } : undefined}
      aria-live="polite"
      className={`relative inline-flex h-9 min-w-[156px] cursor-pointer items-center justify-center overflow-hidden rounded-lg border px-4 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#3478F6] ${
        phase === 'done'
          ? 'border-emerald-500/40 bg-emerald-600 text-white'
          : phase === 'running'
            ? 'border-[#3478F6]/50 bg-[#EDF2FA] text-[#0A1020] dark:bg-[#131E33] dark:text-[#F5F7FF]'
            : 'border-[#4CA5FF]/40 bg-[#3478F6] text-white hover:bg-[#4CA5FF]'
      } ${className}`}
    >
      {phase === 'running' && (
        <motion.span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 bg-[#3478F6]/25 dark:bg-[#4CA5FF]/35"
          initial={{ width: '0%' }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.12, ease: 'linear' }}
        />
      )}

      <AnimatePresence mode="wait">
        {phase === 'idle' && (
          <motion.span
            key="idle"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            className="relative z-10 inline-flex items-center gap-2"
          >
            {icon}
            {label}
          </motion.span>
        )}
        {phase === 'running' && (
          <motion.span
            key="running"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="relative z-10 inline-flex items-center gap-2 font-mono-tabular"
          >
            <span>{runningLabel}</span>
            <span>{progress}%</span>
          </motion.span>
        )}
        {phase === 'done' && (
          <motion.span
            key="done"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="relative z-10 inline-flex items-center gap-1.5"
          >
            <Check className="h-3.5 w-3.5" />
            {doneLabel}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
};

/* ============================================================================
 * 18.6 ORIGIN-AWARE MENU
 * ========================================================================== */
interface OriginAwareMenuProps {
  open: boolean;
  onClose: () => void;
  origin?: 'top-right' | 'top-left' | 'bottom-left' | 'bottom-right';
  children: React.ReactNode;
  className?: string;
  align?: 'right' | 'left';
}

export const OriginAwareMenu: React.FC<OriginAwareMenuProps> = ({
  open,
  onClose,
  origin = 'top-right',
  children,
  className = '',
  align = 'right',
}) => {
  const motionEnabled = useMotionEnabled();
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open, onClose]);

  const originStyle: Record<string, string> = {
    'top-right': 'top right',
    'top-left': 'top left',
    'bottom-left': 'bottom left',
    'bottom-right': 'bottom right',
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={menuRef}
          initial={motionEnabled ? { opacity: 0, scale: 0.88, y: -4 } : { opacity: 1 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={motionEnabled ? { opacity: 0, scale: 0.88, y: -4 } : { opacity: 0 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          style={{ transformOrigin: originStyle[origin] }}
          className={`absolute z-50 mt-2 rounded-xl border border-[rgba(11,16,32,0.12)] bg-white shadow-2xl dark:border-[rgba(155,177,215,0.16)] dark:bg-[#131E33] ${
            align === 'right' ? 'right-0' : 'left-0'
          } ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/* ============================================================================
 * 18.7 SEARCH EXPAND
 * ========================================================================== */
interface SearchExpandResult {
  id: string;
  title: string;
  subtitle: string;
  badge?: string;
}

interface SearchExpandProps {
  placeholder?: string;
  results: SearchExpandResult[];
  query: string;
  onQueryChange: (q: string) => void;
  onSelect: (id: string) => void;
  onOpenCommandPalette?: () => void;
}

export const SearchExpand: React.FC<SearchExpandProps> = ({
  placeholder = 'Search ticker, index, or view...',
  results,
  query,
  onQueryChange,
  onSelect,
  onOpenCommandPalette,
}) => {
  const motionEnabled = useMotionEnabled();
  const [expanded, setExpanded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (expanded) {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [expanded]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        if (!query) setExpanded(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [query]);

  return (
    <div ref={wrapperRef} className="relative flex items-center">
      <motion.div
        layout={motionEnabled}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className={`flex items-center overflow-hidden rounded-lg border transition-colors ${
          expanded
            ? 'w-56 sm:w-72 border-[#3478F6]/60 bg-white dark:bg-[#131E33]'
            : 'w-9 border-[rgba(11,16,32,0.12)] bg-white hover:bg-[#EDF2FA] dark:border-[rgba(155,177,215,0.14)] dark:bg-[#10182B] dark:hover:bg-[#1A2942]'
        }`}
      >
        <button
          type="button"
          aria-label={expanded ? 'Submit search' : 'Expand global search'}
          onClick={() => {
            if (!expanded) setExpanded(true);
            else inputRef.current?.focus();
          }}
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center text-[#465570] dark:text-[#A5B1C7]"
        >
          <Search className="h-4 w-4" />
        </button>

        {expanded && (
          <>
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  onQueryChange('');
                  setExpanded(false);
                } else if (e.key === 'Enter' && results[0]) {
                  onSelect(results[0].id);
                  onQueryChange('');
                  setExpanded(false);
                }
              }}
              placeholder={placeholder}
              aria-label="Quick search"
              className="w-full bg-transparent pr-2 text-xs text-[#0A1020] placeholder:text-[#6E7D96] focus:outline-none dark:text-[#F5F7FF] dark:placeholder:text-[#697790]"
            />
            {query ? (
              <button
                type="button"
                aria-label="Clear quick search"
                onClick={() => {
                  onQueryChange('');
                  inputRef.current?.focus();
                }}
                className="mr-1.5 rounded p-1 text-[#697790] hover:text-[#0A1020] dark:hover:text-[#F5F7FF]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              onOpenCommandPalette && (
                <button
                  type="button"
                  onClick={onOpenCommandPalette}
                  aria-label="Open command palette"
                  className="mr-2 rounded border border-[rgba(11,16,32,0.12)] px-1.5 py-0.5 font-mono-tabular text-[10px] text-[#465570] dark:border-[rgba(155,177,215,0.16)] dark:text-[#A5B1C7]"
                >
                  ⌘K
                </button>
              )
            )}
          </>
        )}
      </motion.div>

      <AnimatePresence>
        {expanded && query.trim().length > 0 && (
          <motion.div
            initial={motionEnabled ? { opacity: 0, y: -4, scale: 0.97 } : { opacity: 1 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            className="absolute top-11 right-0 z-50 w-72 sm:w-80 overflow-hidden rounded-xl border border-[rgba(11,16,32,0.12)] bg-white shadow-2xl dark:border-[rgba(155,177,215,0.16)] dark:bg-[#131E33]"
          >
            {results.length === 0 ? (
              <div className="px-4 py-3 text-xs text-[#6E7D96] dark:text-[#A5B1C7]">
                No matches for "{query}"
              </div>
            ) : (
              <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto dark:divide-[rgba(155,177,215,0.08)]">
                {results.slice(0, 6).map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(r.id);
                        onQueryChange('');
                        setExpanded(false);
                      }}
                      className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left transition-colors hover:bg-[#EDF2FA] dark:hover:bg-[#1A2942]"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                          {r.title}
                        </div>
                        <div className="truncate text-[11px] text-[#465570] dark:text-[#A5B1C7]">
                          {r.subtitle}
                        </div>
                      </div>
                      {r.badge && (
                        <span className="ml-2 shrink-0 font-mono-tabular text-[11px] text-[#3478F6] dark:text-[#4CA5FF]">
                          {r.badge}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

/* ============================================================================
 * 18.8 VELOCITY TILT
 * ========================================================================== */
interface VelocityTiltProps {
  children: React.ReactNode;
  className?: string;
}

export const VelocityTilt: React.FC<VelocityTiltProps> = ({ children, className = '' }) => {
  const motionEnabled = useMotionEnabled();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const vx = useVelocity(x);
  const vy = useVelocity(y);

  const rotateZRaw = useTransform(vx, [-1200, 0, 1200], [-6, 0, 6]);
  const rotateXRaw = useTransform(vy, [-1200, 0, 1200], [5, 0, -5]);
  const rotateZ = useSpring(rotateZRaw, { stiffness: 220, damping: 18 });
  const rotateX = useSpring(rotateXRaw, { stiffness: 220, damping: 18 });

  if (!motionEnabled) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      drag
      dragConstraints={{ top: -14, bottom: 14, left: -18, right: 18 }}
      dragElastic={0.25}
      dragTransition={{ bounceStiffness: 260, bounceDamping: 18 }}
      style={{ x, y, rotateZ, rotateX, transformPerspective: 900 }}
      whileDrag={{ scale: 1.01, cursor: 'grabbing' }}
      className={`cursor-grab touch-none ${className}`}
    >
      {children}
    </motion.div>
  );
};

/* ============================================================================
 * 18.9 LIQUID HEART (Pink AI Watchlist Accent)
 * ========================================================================== */
interface LiquidHeartProps {
  active: boolean;
  onToggle: () => void;
  symbol: string;
  size?: number;
}

export const LiquidHeart: React.FC<LiquidHeartProps> = ({
  active,
  onToggle,
  symbol,
  size = 19,
}) => {
  const motionEnabled = useMotionEnabled();
  const clipId = useId();
  const [sloshing, setSloshing] = useState(false);

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSloshing(true);
    onToggle();
    setTimeout(() => setSloshing(false), 750);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={active ? `Remove ${symbol} from watchlist` : `Add ${symbol} to watchlist`}
      aria-pressed={active}
      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-[#EDF2FA] focus-visible:outline-2 focus-visible:outline-[#3478F6] dark:hover:bg-[#1A2942]"
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="overflow-visible"
      >
        <defs>
          <clipPath id={clipId}>
            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
          </clipPath>
        </defs>

        <g clipPath={`url(#${clipId})`}>
          <motion.g
            initial={false}
            animate={{
              y: active ? -2 : 24,
              rotate: motionEnabled && sloshing ? [0, -7, 5, -2, 0] : 0,
            }}
            transition={{
              y: { duration: motionEnabled ? 0.55 : 0, ease: [0.16, 1, 0.3, 1] },
              rotate: { duration: 0.65, ease: 'easeInOut' },
            }}
            style={{ originX: '12px', originY: '12px' }}
          >
            <motion.path
              d="M-12 2 Q -6 -1 0 2 T 12 2 T 24 2 T 36 2 L 36 28 L -12 28 Z"
              fill="#F16BC8"
              className="dark:fill-[#F16BC8]"
              animate={
                motionEnabled && sloshing
                  ? { x: [0, -10, 4, 0] }
                  : { x: 0 }
              }
              transition={{ duration: 0.65, ease: 'easeInOut' }}
            />
          </motion.g>
        </g>

        <motion.path
          d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
          stroke={active ? '#F16BC8' : 'currentColor'}
          strokeWidth={1.75}
          strokeLinejoin="round"
          className={active ? 'dark:stroke-[#F16BC8]' : 'text-[#6E7D96] dark:text-[#697790]'}
          animate={motionEnabled && sloshing && active ? { scale: [1, 1.15, 1] } : { scale: 1 }}
          transition={{ duration: 0.35 }}
          style={{ originX: '12px', originY: '12px' }}
        />
      </svg>
    </button>
  );
};

/* ============================================================================
 * SIGNATURE MarketPulse AI EFFECTS: SignalSweepPanel & IntelligencePulse
 * ========================================================================== */
export const SignalSweepPanel: React.FC<{
  sweepKey: number | string;
  children: React.ReactNode;
  className?: string;
}> = ({ sweepKey, children, className = '' }) => {
  const motionEnabled = useMotionEnabled();
  const [sweeping, setSweeping] = useState(false);

  useEffect(() => {
    if (!motionEnabled) return;
    setSweeping(true);
    const t = setTimeout(() => setSweeping(false), 920);
    return () => clearTimeout(t);
  }, [sweepKey, motionEnabled]);

  return (
    <div
      className={`relative overflow-hidden ${sweeping ? 'signal-sweep-active' : ''} ${className}`}
    >
      {children}
    </div>
  );
};

export const IntelligencePulse: React.FC<{
  triggerKey: number | string;
  color?: 'pink' | 'blue';
}> = ({ triggerKey, color = 'pink' }) => {
  const motionEnabled = useMotionEnabled();
  if (!motionEnabled) return null;

  return (
    <motion.span
      key={triggerKey}
      aria-hidden="true"
      initial={{ scale: 0.85, opacity: 0.85 }}
      animate={{ scale: 1.75, opacity: 0 }}
      transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
      className={`pointer-events-none absolute inset-0 rounded-lg border ${
        color === 'pink' ? 'border-[#F16BC8]' : 'border-[#4CA5FF]'
      }`}
    />
  );
};

/* ============================================================================
 * NAVIGATION & DATA TRANSITIONS
 * ========================================================================== */
export const PageTransition: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const motionEnabled = useMotionEnabled();
  return (
    <motion.div
      initial={motionEnabled ? { opacity: 0, y: 6 } : { opacity: 1 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: motionEnabled ? 0.22 : 0, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
};

interface AnimatedNumberProps {
  value: number;
  formatter: (val: number) => string;
  className?: string;
}

export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  formatter,
  className = '',
}) => {
  const motionEnabled = useMotionEnabled();
  const [display, setDisplay] = useState(value);
  const animatedOnceRef = useRef(false);

  useEffect(() => {
    if (!motionEnabled || animatedOnceRef.current) {
      setDisplay(value);
      return;
    }
    animatedOnceRef.current = true;
    const startVal = value * 0.94;
    const startTime = performance.now();
    const duration = 480;
    let rafId = 0;

    const frame = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(startVal + (value - startVal) * eased);
      if (t < 1) {
        rafId = requestAnimationFrame(frame);
      } else {
        setDisplay(value);
      }
    };
    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [value, motionEnabled]);

  return <span className={`font-mono-tabular ${className}`}>{formatter(display)}</span>;
};

export const ToastViewport: React.FC = () => {
  const { toasts, dismissToast } = useApp();
  const motionEnabled = useMotionEnabled();

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
    >
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={motionEnabled ? { opacity: 0, x: 24, scale: 0.96 } : { opacity: 1 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={motionEnabled ? { opacity: 0, x: 24, scale: 0.96 } : { opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            className="pointer-events-auto flex items-start justify-between gap-3 rounded-xl border border-[rgba(11,16,32,0.12)] bg-white p-3.5 shadow-2xl dark:border-[rgba(155,177,215,0.16)] dark:bg-[#131E33]"
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                {toast.title}
              </div>
              {toast.description && (
                <div className="mt-0.5 text-[11px] text-[#465570] dark:text-[#A5B1C7]">
                  {toast.description}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-[#697790] hover:text-[#0A1020] dark:hover:text-[#F5F7FF]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};
