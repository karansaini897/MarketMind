import React, { useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, ExternalLink, Info, Sparkles, X } from 'lucide-react';
import type { ExplainMoveData, GroundedSource } from '../../services/analystService';
import type { CandlePoint } from '../../types/market';
import { formatCompactVolume, formatINR, formatSignedPercent } from '../../utils/formatters';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { AISignalTag } from '../ui/SignalBadges';
import { useMotionEnabled } from '../motion/MotionPrimitives';

interface ExplainMoveDrawerProps {
  open: boolean;
  onClose: () => void;
  symbol: string;
  companyName: string;
  candle: CandlePoint | null;
  changePct?: number;
  loading: boolean;
  error: string | null;
  data: ExplainMoveData | null;
  sources: GroundedSource[];
  cached?: boolean;
  onRetry: () => void;
}

export const ExplainMoveDrawer: React.FC<ExplainMoveDrawerProps> = ({
  open,
  onClose,
  symbol,
  companyName,
  candle,
  changePct,
  loading,
  error,
  data,
  sources,
  cached,
  onRetry,
}) => {
  const motionEnabled = useMotionEnabled();
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const drawerTrapRef = useFocusTrap<HTMLElement>({
    active: open,
    onEscape: onClose,
    initialFocusRef: closeBtnRef,
  });

  const directionTone = (dir: string) => {
    if (dir === 'positive') return 'text-emerald-600 dark:text-emerald-400';
    if (dir === 'negative') return 'text-rose-600 dark:text-rose-400';
    if (dir === 'mixed') return 'text-amber-600 dark:text-amber-400';
    return 'text-[#635B50] dark:text-[#C6BEB0]';
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`AI move explanation for ${symbol}`}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#141311]/65"
          />
          <motion.aside
            ref={drawerTrapRef}
            tabIndex={-1}
            initial={motionEnabled ? { x: '100%' } : { opacity: 0 }}
            animate={motionEnabled ? { x: 0 } : { opacity: 1 }}
            exit={motionEnabled ? { x: '100%' } : { opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 36 }}
            className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] focus:outline-none dark:border-[rgba(244,239,229,0.15)] dark:bg-[#1A1815]"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[rgba(28,25,21,0.09)] px-5 py-4 dark:border-[rgba(244,239,229,0.12)]">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <AISignalTag label="Gemini Analyst" compact />
                  {cached && (
                    <span className="font-mono-tabular text-[10px] text-[#635B50] dark:text-[#9D9587]">
                      Cached
                    </span>
                  )}
                </div>
                <h2 className="mt-1.5 font-display text-lg font-bold text-[#1C1915] dark:text-[#F4EFE5]">
                  Why did {symbol} move?
                </h2>
                <p className="truncate text-xs text-[#635B50] dark:text-[#C6BEB0]">
                  {companyName} {candle ? `· ${candle.time}` : ''}
                </p>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                aria-label="Close AI explanation drawer"
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[rgba(28,25,21,0.12)] text-[#474139] hover:bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.16)] dark:text-[#C6BEB0] dark:hover:bg-[#282520]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {candle && (
              <div className="grid grid-cols-3 gap-2 border-b border-[rgba(28,25,21,0.08)] bg-[#F6F3EC] px-5 py-3 text-[11px] font-mono-tabular dark:border-[rgba(244,239,229,0.1)] dark:bg-[#201E1A]">
                <div>
                  <span className="block text-[#635B50] dark:text-[#9D9587]">Close</span>
                  <span className="font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                    {formatINR(candle.close)}
                  </span>
                </div>
                <div>
                  <span className="block text-[#635B50] dark:text-[#9D9587]">Move</span>
                  <span
                    className={`font-semibold ${
                      (changePct ?? 0) >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {typeof changePct === 'number' ? formatSignedPercent(changePct) : 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="block text-[#635B50] dark:text-[#9D9587]">Volume</span>
                  <span className="font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                    {formatCompactVolume(candle.volume)}
                  </span>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {loading && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs text-[#C83D9A] dark:text-[#EC72C5]">
                    <Sparkles className="h-4 w-4 animate-pulse" />
                    <span>Checking grounded sources and technical context...</span>
                  </div>
                  <div className="shimmer-wave h-16 rounded-md bg-[#EBE6DA] dark:bg-[#282520]" />
                  <div className="shimmer-wave h-24 rounded-md bg-[#EBE6DA] dark:bg-[#282520]" />
                  <div className="shimmer-wave h-20 rounded-md bg-[#EBE6DA] dark:bg-[#282520]" />
                </div>
              )}

              {!loading && error && (
                <div className="rounded-md border border-amber-500/35 bg-amber-500/10 p-4 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>AI unavailable</span>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-[#474139] dark:text-[#C6BEB0]">
                    {error}
                  </p>
                  <button
                    type="button"
                    onClick={onRetry}
                    className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-500/40 bg-[#FCFBF7] px-3 py-1.5 font-medium text-amber-800 hover:bg-amber-50 dark:bg-[#201E1A] dark:text-amber-300 dark:hover:bg-[#312D27]"
                  >
                    Try again
                  </button>
                </div>
              )}

              {!loading && !error && data && (
                <>
                  <div className="rounded-md border border-[#EC72C5]/30 bg-[#EC72C5]/6 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#C83D9A] dark:text-[#EC72C5]">
                        Grounded Summary
                      </span>
                      <span className="font-mono-tabular text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
                        Confidence: {data.confidence}
                      </span>
                    </div>
                    <h3 className="mt-1.5 font-display text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                      {data.headline}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#474139] dark:text-[#C6BEB0]">
                      {data.summary}
                    </p>
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                      Possible Drivers
                    </h4>
                    <ul className="mt-2 space-y-2">
                      {data.drivers.map((drv, idx) => (
                        <li
                          key={`${drv.factor}-${idx}`}
                          className="rounded-lg border border-[rgba(28,25,21,0.08)] bg-[#F6F3EC]/80 p-3 text-xs dark:border-[rgba(244,239,229,0.1)] dark:bg-[#201E1A]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                              {drv.factor}
                            </span>
                            <span className={`font-mono-tabular text-[10px] font-semibold uppercase ${directionTone(drv.direction)}`}>
                              {drv.direction}
                            </span>
                          </div>
                          <p className="mt-1 text-[#474139] dark:text-[#C6BEB0]">{drv.evidence}</p>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-[rgba(28,25,21,0.08)] bg-[#FCFBF7] p-3 text-xs dark:border-[rgba(244,239,229,0.1)] dark:bg-[#201E1A]">
                      <div className="font-semibold text-[#0E90A0] dark:text-[#4CC9D6]">
                        Technical Context
                      </div>
                      <p className="mt-1 leading-relaxed text-[#474139] dark:text-[#C6BEB0]">
                        {data.technicalContext}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[rgba(28,25,21,0.08)] bg-[#FCFBF7] p-3 text-xs dark:border-[rgba(244,239,229,0.1)] dark:bg-[#201E1A]">
                      <div className="font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                        Sector Context
                      </div>
                      <p className="mt-1 leading-relaxed text-[#474139] dark:text-[#C6BEB0]">
                        {data.sectorContext}
                      </p>
                    </div>
                  </div>

                  {sources.length > 0 && (
                    <div>
                      <h4 className="text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                        Cited Sources
                      </h4>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {sources.map((src) => (
                          <a
                            key={src.url}
                            href={src.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] px-2.5 py-1 text-[11px] text-[#2563EB] hover:underline dark:border-[rgba(244,239,229,0.14)] dark:bg-[#201E1A] dark:text-[#60A5FA]"
                          >
                            <span className="max-w-[180px] truncate">{src.title}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="rounded-lg border border-[rgba(28,25,21,0.08)] bg-[#EBE6DA]/70 p-3 text-[11px] text-[#474139] dark:border-[rgba(244,239,229,0.1)] dark:bg-[#282520] dark:text-[#C6BEB0]">
                    <div className="flex items-center gap-1.5 font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                      <Info className="h-3.5 w-3.5 text-amber-500" />
                      <span>Caveats</span>
                    </div>
                    <ul className="mt-1 space-y-1">
                      {data.caveats.map((c) => (
                        <li key={c}>· {c}</li>
                      ))}
                    </ul>
                  </div>
                </>
              )}
            </div>

            <div className="border-t border-[rgba(28,25,21,0.09)] bg-[#F6F3EC] px-5 py-2.5 text-[11px] text-[#635B50] dark:border-[rgba(244,239,229,0.12)] dark:bg-[#141311] dark:text-[#9D9587]">
              AI-generated, not advice. Verify with official NSE/BSE filings.
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
