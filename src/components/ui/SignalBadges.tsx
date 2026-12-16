import React, { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Info, Minus } from 'lucide-react';
import type { Direction } from '../../types/market';

export const DirectionIndicator: React.FC<{
  direction: Direction;
  compact?: boolean;
}> = ({ direction, compact = false }) => {
  if (direction === 'Bullish') {
    return (
      <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
        <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{compact ? 'Bull' : 'Bullish'}</span>
      </span>
    );
  }
  if (direction === 'Bearish') {
    return (
      <span className="inline-flex items-center gap-1 font-medium text-rose-600 dark:text-rose-400">
        <ArrowDownRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{compact ? 'Bear' : 'Bearish'}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
      <Minus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{compact ? 'Neut' : 'Neutral'}</span>
    </span>
  );
};

export const SignedDeltaText: React.FC<{
  value: number;
  formatted: string;
  showArrow?: boolean;
}> = ({ value, formatted, showArrow = true }) => {
  const isPos = value > 0;
  const isNeg = value < 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 font-mono-tabular font-medium ${
        isPos
          ? 'text-emerald-600 dark:text-emerald-400'
          : isNeg
            ? 'text-rose-600 dark:text-rose-400'
            : 'text-slate-600 dark:text-slate-400'
      }`}
    >
      {showArrow && isPos && <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {showArrow && isNeg && <ArrowDownRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      <span>{formatted}</span>
    </span>
  );
};

export const InfoTooltip: React.FC<{
  label: string;
  text: string;
}> = ({ label, text }) => {
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        aria-label={`Explanation for ${label}`}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="inline-flex cursor-pointer items-center justify-center rounded p-0.5 text-slate-400 transition-colors hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-slate-500 dark:hover:text-slate-200"
      >
        <Info className="h-3.5 w-3.5" />
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute bottom-full left-1/2 z-40 mb-2 w-60 -translate-x-1/2 rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] leading-relaxed font-normal text-slate-700 shadow-lg dark:border-white/10 dark:bg-[#1B202B] dark:text-slate-200"
        >
          {text}
        </span>
      )}
    </span>
  );
};

export const DemoDisclosure: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <span className="text-xs text-slate-500 dark:text-slate-400">
    {compact
      ? 'Simulated Demo Data · Illustrative only'
      : 'Simulated Demo Data · Illustrative estimates, not financial advice or live exchange quotes.'}
  </span>
);
