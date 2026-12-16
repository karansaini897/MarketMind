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
      className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer items-center rounded-full border p-0.5 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
        checked
          ? 'border-indigo-500/60 bg-indigo-600'
          : 'border-slate-300 bg-slate-200 dark:border-white/15 dark:bg-slate-800'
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
      ? 'bg-indigo-600 text-white hover:bg-indigo-500 border border-indigo-500/50 shadow-sm'
      : variant === 'secondary'
        ? 'bg-white dark:bg-[#181C24] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-[#1f2430]'
        : 'bg-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 border border-transparent';

  return (
    <motion.button
      ref={ref}
      style={motionEnabled && isFinePointer ? { x: outerX, y: outerY } : undefined}
      whileTap={motionEnabled && !disabled ? { scale: 0.97 } : undefined}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed ${variantClasses} ${className}`}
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
 * 18.3 TAB PILL GUIDE (Leading edge moves faster, trailing edge catches up)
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

  // Independent springs allow leading edge to accelerate ahead of trailing edge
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
      // Leading edge (right) shoots ahead; trailing edge (left) catches up 55ms later
      rightVal.set(targetRight);
      const timer = setTimeout(() => leftVal.set(targetLeft), 55);
      return () => clearTimeout(timer);
    } else {
      // Leading edge (left) shoots ahead; trailing edge (right) catches up 55ms later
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
      className="relative inline-flex items-center rounded-lg border border-slate-200 bg-slate-100/90 p-1 dark:border-white/10 dark:bg-[#12151B]"
    >
      {ready && (
        <motion.div
          aria-hidden="true"
          style={{ left: leftSpring, width: widthSpring }}
          className="pointer-events-none absolute top-1 bottom-1 rounded-md bg-white shadow-xs dark:bg-[#232836] dark:ring-1 dark:ring-white/10"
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
            className={`relative z-10 cursor-pointer rounded-md font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-indigo-500 ${
              size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-1.5 text-sm'
            } ${
              active
                ? 'text-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/* ============================================================================
 * 18.4 SKELETON HANDOFF (Shimmer uncovers content via gradient mask + fade)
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
                    transition: { duration: 0.25, ease: [0.16, 1, 0.3, 1] },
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
              duration: motionEnabled ? 0.42 : 0,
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
  runningLabel = 'Analyzing',
  doneLabel = 'Updated',
  icon,
  onRun,
  durationMs = 950,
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
      className={`relative inline-flex h-9 min-w-[164px] cursor-pointer items-center justify-center overflow-hidden rounded-lg border px-4 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-indigo-500 ${
        phase === 'done'
          ? 'border-emerald-500/40 bg-emerald-600 text-white'
          : phase === 'running'
            ? 'border-indigo-500/40 bg-slate-100 text-slate-900 dark:bg-[#181C24] dark:text-slate-100'
            : 'border-indigo-500/50 bg-indigo-600 text-white hover:bg-indigo-500'
      } ${className}`}
    >
      {phase === 'running' && (
        <motion.span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 bg-indigo-600/25 dark:bg-indigo-500/35"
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
          initial={motionEnabled ? { opacity: 0, scale: 0.86, y: -4 } : { opacity: 1 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={motionEnabled ? { opacity: 0, scale: 0.86, y: -4 } : { opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          style={{ transformOrigin: originStyle[origin] }}
          className={`absolute z-50 mt-2 rounded-xl border border-slate-200 bg-white shadow-xl dark:border-white/10 dark:bg-[#161A22] ${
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
  placeholder = 'Search ticker, index, or page...',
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
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className={`flex items-center overflow-hidden rounded-lg border transition-colors ${
          expanded
            ? 'w-56 sm:w-72 border-indigo-500/50 bg-white dark:bg-[#161A22]'
            : 'w-9 border-slate-200 bg-white hover:bg-slate-50 dark:border-white/10 dark:bg-[#161A22] dark:hover:bg-[#1E232E]'
        }`}
      >
        <button
          type="button"
          aria-label={expanded ? 'Submit search' : 'Expand global search'}
          onClick={() => {
            if (!expanded) setExpanded(true);
            else inputRef.current?.focus();
          }}
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center text-slate-500 dark:text-slate-400"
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
              className="w-full bg-transparent pr-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
            />
            {query ? (
              <button
                type="button"
                aria-label="Clear quick search"
                onClick={() => {
                  onQueryChange('');
                  inputRef.current?.focus();
                }}
                className="mr-1.5 rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              onOpenCommandPalette && (
                <button
                  type="button"
                  onClick={onOpenCommandPalette}
                  aria-label="Open command palette"
                  className="mr-2 rounded border border-slate-200 px-1.5 py-0.5 font-mono-tabular text-[10px] text-slate-500 dark:border-white/10 dark:text-slate-400"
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
            className="absolute top-11 right-0 z-50 w-72 sm:w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-white/10 dark:bg-[#161A22]"
          >
            {results.length === 0 ? (
              <div className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                No matches for "{query}"
              </div>
            ) : (
              <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto dark:divide-white/5">
                {results.slice(0, 6).map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(r.id);
                        onQueryChange('');
                        setExpanded(false);
                      }}
                      className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-white/5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {r.title}
                        </div>
                        <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {r.subtitle}
                        </div>
                      </div>
                      {r.badge && (
                        <span className="ml-2 shrink-0 font-mono-tabular text-[11px] text-indigo-600 dark:text-indigo-400">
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
 * 18.8 VELOCITY TILT (Draggable interactive element reacting to drag velocity)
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

  const rotateZRaw = useTransform(vx, [-1200, 0, 1200], [-7, 0, 7]);
  const rotateXRaw = useTransform(vy, [-1200, 0, 1200], [6, 0, -6]);
  const rotateZ = useSpring(rotateZRaw, { stiffness: 220, damping: 18 });
  const rotateX = useSpring(rotateXRaw, { stiffness: 220, damping: 18 });

  if (!motionEnabled) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      drag
      dragConstraints={{ top: -18, bottom: 18, left: -24, right: 24 }}
      dragElastic={0.28}
      dragTransition={{ bounceStiffness: 260, bounceDamping: 18 }}
      style={{ x, y, rotateZ, rotateX, transformPerspective: 900 }}
      whileDrag={{ scale: 1.015, cursor: 'grabbing' }}
      className={`cursor-grab touch-none ${className}`}
    >
      {children}
    </motion.div>
  );
};

/* ============================================================================
 * 18.9 LIQUID HEART (SVG clipped rising liquid level + slosh wave)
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
  size = 20,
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
      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:hover:bg-white/10"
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

        {/* Liquid fill clipped to heart silhouette */}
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
            {/* Wave crest + body */}
            <motion.path
              d="M-12 2 Q -6 -1 0 2 T 12 2 T 24 2 T 36 2 L 36 28 L -12 28 Z"
              fill="#4F46E5"
              className="dark:fill-indigo-500"
              animate={
                motionEnabled && sloshing
                  ? { x: [0, -10, 4, 0] }
                  : { x: 0 }
              }
              transition={{ duration: 0.65, ease: 'easeInOut' }}
            />
          </motion.g>
        </g>

        {/* Crisp heart stroke */}
        <motion.path
          d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
          stroke={active ? '#4F46E5' : 'currentColor'}
          strokeWidth={1.75}
          strokeLinejoin="round"
          className={active ? 'dark:stroke-indigo-400' : 'text-slate-400 dark:text-slate-500'}
          animate={motionEnabled && sloshing && active ? { scale: [1, 1.15, 1] } : { scale: 1 }}
          transition={{ duration: 0.35 }}
          style={{ originX: '12px', originY: '12px' }}
        />
      </svg>
    </button>
  );
};

/* ============================================================================
 * ADDITIONAL MOTION UTILITIES: PageTransition, AnimatedNumber, ToastViewport
 * ========================================================================== */
export const PageTransition: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const motionEnabled = useMotionEnabled();
  return (
    <motion.div
      initial={motionEnabled ? { opacity: 0, y: 8 } : { opacity: 1 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: motionEnabled ? 0.24 : 0, ease: [0.16, 1, 0.3, 1] }}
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
    const startVal = value * 0.92;
    const startTime = performance.now();
    const duration = 520;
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
            className="pointer-events-auto flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-lg dark:border-white/10 dark:bg-[#161A22]"
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {toast.title}
              </div>
              {toast.description && (
                <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {toast.description}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};
