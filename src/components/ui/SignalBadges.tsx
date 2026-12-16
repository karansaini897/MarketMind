import React, { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Info, Minus, Radio } from 'lucide-react';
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
            : 'text-[#465570] dark:text-[#A5B1C7]'
      }`}
    >
      {showArrow && isPos && <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {showArrow && isNeg && <ArrowDownRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      <span>{formatted}</span>
    </span>
  );
};

/**
 * Pink semantic AI signal indicator — strictly for AI insights / forecast annotations,
 * never used for normal market gains/losses.
 */
export const AISignalTag: React.FC<{ label: string; compact?: boolean }> = ({
  label,
  compact = false,
}) => (
  <span
    className={`inline-flex whitespace-nowrap shrink-0 items-center gap-1.5 font-medium text-[#C82688] dark:text-[#F16BC8] ${
      compact ? 'text-[10.5px]' : 'text-[11px]'
    }`}
  >
    <Radio className="h-3 w-3 shrink-0" aria-hidden="true" />
    <span>{label}</span>
  </span>
);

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
        className="inline-flex cursor-pointer items-center justify-center rounded p-0.5 text-[#6E7D96] transition-colors hover:text-[#0A1020] focus-visible:outline-2 focus-visible:outline-[#3478F6] dark:text-[#697790] dark:hover:text-[#F5F7FF]"
      >
        <Info className="h-3.5 w-3.5" />
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute bottom-full left-1/2 z-40 mb-2 w-60 -translate-x-1/2 rounded-lg border border-[rgba(11,16,32,0.12)] bg-white p-2.5 text-[11px] leading-relaxed font-normal text-[#0A1020] shadow-xl dark:border-[rgba(155,177,215,0.16)] dark:bg-[#131E33] dark:text-[#F5F7FF]"
        >
          {text}
        </span>
      )}
    </span>
  );
};

export const DemoDisclosure: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <span className="text-xs text-[#6E7D96] dark:text-[#697790]">
    {compact
      ? 'Simulated Demo Data · Illustrative only'
      : 'Simulated Demo Data · Illustrative research estimates, not live quotes or financial advice.'}
  </span>
);
