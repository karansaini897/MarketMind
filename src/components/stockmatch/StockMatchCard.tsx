import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  GitCompareArrows,
  Loader2,
  Scale,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type {
  StockMatchAlternative,
  StockMatchPreferences,
  StockMatchResult,
} from '../../utils/stockmatch';
import type { StockPrediction } from '../../types/market';
import type { MatchExplainData, NewsSentimentItem } from '../../services/analystService';
import { formatINR, formatSignedNumber, formatSignedPercent } from '../../utils/formatters';
import { LiquidHeart, useMotionEnabled } from '../motion/MotionPrimitives';
import { AISignalTag } from '../ui/SignalBadges';
import { usePaper } from '../../context/PaperContext';

interface StockMatchCardProps {
  rank: number;
  result: StockMatchResult;
  outlook: StockPrediction;
  outlookHorizonLabel: string;
  mlOutlook?: {
    probUp: number;
    direction: 'Bullish' | 'Bearish' | 'Neutral';
    confidence: 'Low' | 'Moderate' | 'High';
    sourceLabel: string;
    isMl: boolean;
  };
  alternatives: StockMatchAlternative[];
  preferences: StockMatchPreferences;
  sentiment: NewsSentimentItem | undefined;
  sentimentLoading: boolean;
  onScoreSentiment: () => void;
  canAutoScoreSentiment: boolean;
  explanation: MatchExplainData | undefined;
  explainLoading: boolean;
  onExplain: () => void;
  watchlisted: boolean;
  onToggleWatchlist: () => void;
  compared: boolean;
  compareDisabled: boolean;
  onToggleCompare: () => void;
  onOpenStock: (symbol: string) => void;
}

const riskBadgeTone = (riskClass: StockMatchResult['riskClass']) => {
  if (riskClass === 'Low') return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
  if (riskClass === 'Moderate') return 'border-[#60A5FA]/35 bg-[#2563EB]/10 text-[#1D5AD1] dark:text-[#60A5FA]';
  if (riskClass === 'Elevated') return 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300';
  return 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300';
};

export const StockMatchCard: React.FC<StockMatchCardProps> = ({
  rank,
  result,
  outlook,
  outlookHorizonLabel,
  mlOutlook,
  alternatives,
  sentiment,
  sentimentLoading,
  onScoreSentiment,
  canAutoScoreSentiment,
  explanation,
  explainLoading,
  onExplain,
  watchlisted,
  onToggleWatchlist,
  compared,
  compareDisabled,
  onToggleCompare,
  onOpenStock,
}) => {
  const motionEnabled = useMotionEnabled();
  const { openOrderTicket } = usePaper();
  const [showAllFactors, setShowAllFactors] = useState(false);

  const sortedFactors = [...result.components].sort(
    (a, b) => Math.abs(b.contribution) - Math.abs(a.contribution)
  );
  const topFactors = showAllFactors ? sortedFactors : sortedFactors.slice(0, 3);
  const maxAbsContrib = Math.max(12, ...sortedFactors.map((f) => Math.abs(f.contribution)));

  const lowPct =
    outlook.currentPrice > 0
      ? ((outlook.expectedLow - outlook.currentPrice) / outlook.currentPrice) * 100
      : 0;
  const highPct =
    outlook.currentPrice > 0
      ? ((outlook.expectedHigh - outlook.currentPrice) / outlook.currentPrice) * 100
      : 0;

  return (
    <motion.article
      layout={motionEnabled ? 'position' : false}
      transition={motionEnabled ? { type: 'spring', stiffness: 360, damping: 32 } : { duration: 0 }}
      className="flex min-w-0 flex-col rounded-md border border-[rgba(28,25,21,0.1)] bg-[#FCFBF7] p-4 transition-colors hover:border-[#2563EB]/40 dark:border-[rgba(244,239,229,0.14)] dark:bg-[#201E1A]"
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex h-6 min-w-6 items-center justify-center rounded-md px-1.5 font-mono-tabular text-[11px] font-bold ${
                rank === 1
                  ? 'border border-[#9A7420]/60 bg-transparent text-[#9A7420] dark:border-[#D9B15C]/70 dark:text-[#D9B15C]'
                  : 'bg-[#2563EB]/12 text-[#1D5AD1] dark:text-[#60A5FA]'
              }`}
            >
              #{rank}
            </span>
            {rank === 1 && (
              <span className="inline-flex items-center rounded border border-[#9A7420]/50 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold uppercase tracking-wide text-[#9A7420] dark:border-[#D9B15C]/60 dark:text-[#D9B15C]">
                Top match
              </span>
            )}
            <button
              type="button"
              onClick={() => onOpenStock(result.symbol)}
              className="cursor-pointer font-display text-base font-bold text-[#1C1915] hover:text-[#2563EB] dark:text-[#F4EFE5] dark:hover:text-[#60A5FA]"
            >
              {result.symbol}
            </button>
            <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${riskBadgeTone(result.riskClass)}`}>
              {result.riskClass} Risk
            </span>
            <span
              className={`rounded-md border px-1.5 py-0.5 font-mono-tabular text-[10px] font-medium ${
                result.source === 'live'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : result.source === 'delayed'
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'border-slate-300 bg-[#EBE6DA] text-slate-600 dark:border-[rgba(244,239,229,0.2)] dark:bg-[#282520] dark:text-[#C6BEB0]'
              }`}
            >
              {result.source === 'seed' ? 'Seed' : result.source === 'live' ? 'Live' : 'Delayed'}
            </span>
          </div>
          <p className="mt-1 truncate text-xs text-[#635B50] dark:text-[#C6BEB0]">
            {result.name} · {result.sector} · {result.capTier} · {formatINR(result.price)}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleCompare}
            disabled={!compared && compareDisabled}
            title={compared ? 'Remove from compare' : compareDisabled ? 'Max 3 stocks in compare' : 'Add to compare (max 3)'}
            className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
              compared
                ? 'border-[#2563EB]/60 bg-[#2563EB]/15 text-[#1D5AD1] dark:text-[#60A5FA]'
                : 'border-[rgba(28,25,21,0.12)] text-[#474139] hover:bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.16)] dark:text-[#C6BEB0] dark:hover:bg-[#282520]'
            }`}
          >
            <GitCompareArrows className="h-3 w-3" />
            {compared ? 'Added' : 'Compare'}
          </button>
          <LiquidHeart
            symbol={result.symbol}
            active={watchlisted}
            onToggle={onToggleWatchlist}
            size={18}
          />
        </div>
      </div>

      {/* Dual Meters: Match (Blue) vs Outlook (Neon Pink) */}
      <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-[#2563EB]/20 bg-[#2563EB]/[0.05] p-2.5 dark:border-[#60A5FA]/25 dark:bg-[#0B1426]">
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1 font-semibold text-[#1D5AD1] dark:text-[#60A5FA]">
              <Scale className="h-3 w-3" />
              Match (Preferences)
            </span>
            <span className="font-mono-tabular text-sm font-bold text-[#1C1915] dark:text-[#F4EFE5]">
              {result.matchScore}/100
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#DDD6C6] dark:bg-[#282520]">
            <div
              style={{ width: `${Math.max(2, result.matchScore)}%` }}
              className="h-full rounded-full bg-[#2563EB] transition-all duration-300 dark:bg-[#60A5FA]"
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between font-mono-tabular text-[10px] text-[#635B50] dark:text-[#C6BEB0]">
            <span>Vol {result.realizedVol60d !== null ? `${result.realizedVol60d.toFixed(1)}%` : 'N/A'}</span>
            <span>Beta {result.beta !== null ? result.beta.toFixed(2) : 'N/A'}</span>
            <span>
              Yield {result.trailingDividendYield !== null ? `${result.trailingDividendYield.toFixed(2)}%` : 'N/A'}
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-[#EC72C5]/25 bg-[#EC72C5]/[0.05] p-2.5 dark:border-[#EC72C5]/25 dark:bg-[#191124]">
          <div className="flex items-center justify-between gap-1 text-[11px]">
            <span className="inline-flex items-center gap-1 font-semibold text-[#A91E73] dark:text-[#EC72C5]">
              <Sparkles className="h-3 w-3 shrink-0" />
              Outlook ({outlookHorizonLabel})
            </span>
            <span className="font-mono-tabular text-xs font-bold text-[#1C1915] dark:text-[#F4EFE5]">
              {mlOutlook
                ? `${Math.round(mlOutlook.probUp * 100)}% Up · ${mlOutlook.confidence}`
                : `${outlook.directionalProbability}% ${outlook.predictedDirection === 'Bullish' ? 'Up' : outlook.predictedDirection === 'Bearish' ? 'Dn' : 'Flat'}`}
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#DDD6C6] dark:bg-[#282520]">
            <div
              style={{
                width: `${Math.max(4, mlOutlook ? Math.round(mlOutlook.probUp * 100) : outlook.directionalProbability)}%`,
              }}
              className="h-full rounded-full bg-[#EC72C5] transition-all duration-300"
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 font-mono-tabular text-[10px] text-[#635B50] dark:text-[#C6BEB0]">
            <span className="truncate">
              Vol band: {formatSignedPercent(lowPct)} to {formatSignedPercent(highPct)}
            </span>
            <span
              className={`shrink-0 rounded px-1 py-px text-[9px] font-semibold ${
                mlOutlook?.isMl
                  ? 'bg-[#EC72C5]/15 text-[#A91E73] dark:text-[#EC72C5]'
                  : 'bg-[#DDD6C6]/80 text-slate-600 dark:bg-[#282520] dark:text-[#C6BEB0]'
              }`}
            >
              {mlOutlook?.sourceLabel ?? 'Baseline'}
            </span>
          </div>
        </div>
      </div>

      {/* Sentiment Row + Trailing Returns */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[rgba(28,25,21,0.07)] bg-[#EFECE3] px-3 py-2 text-[11px] dark:border-[rgba(244,239,229,0.1)] dark:bg-[#1A1815]">
        <div className="flex flex-wrap items-center gap-3 font-mono-tabular text-[#474139] dark:text-[#C6BEB0]">
          <span>
            3M:{' '}
            <strong className={result.trailingReturn3M !== null && result.trailingReturn3M >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
              {result.trailingReturn3M !== null ? formatSignedPercent(result.trailingReturn3M) : 'N/A'}
            </strong>
          </span>
          <span>
            6M:{' '}
            <strong className={result.trailingReturn6M !== null && result.trailingReturn6M >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
              {result.trailingReturn6M !== null ? formatSignedPercent(result.trailingReturn6M) : 'N/A'}
            </strong>
          </span>
          <span>
            DD 1Y:{' '}
            <strong>{result.maxDrawdown1Y !== null ? `-${result.maxDrawdown1Y.toFixed(1)}%` : 'N/A'}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[#635B50] dark:text-[#9D9587]">Sentiment:</span>
          {sentiment ? (
            <span
              title={sentiment.rationale}
              className={`inline-flex items-center gap-1 font-mono-tabular font-semibold ${
                sentiment.score > 0.15
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : sentiment.score < -0.15
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {sentiment.score > 0.15 ? (
                <TrendingUp className="h-3 w-3" />
              ) : sentiment.score < -0.15 ? (
                <TrendingDown className="h-3 w-3" />
              ) : null}
              {sentiment.label} ({formatSignedNumber(sentiment.score, 2)})
            </span>
          ) : (
            <>
              <span className="text-[#635B50] dark:text-[#C6BEB0]">Not scored</span>
              {canAutoScoreSentiment && (
                <button
                  type="button"
                  disabled={sentimentLoading}
                  onClick={onScoreSentiment}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#EC72C5]/40 bg-[#EC72C5]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#A91E73] hover:bg-[#EC72C5]/20 disabled:opacity-50 dark:text-[#EC72C5]"
                >
                  {sentimentLoading ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : null}
                  Score
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Why this stock: Top 3 Signed Contribution Bars */}
      <div className="mt-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-semibold tracking-wide text-[#474139] uppercase dark:text-[#C6BEB0]">
            Why this stock (vs neutral 50)
          </h3>
          {sortedFactors.length > 3 && (
            <button
              type="button"
              onClick={() => setShowAllFactors((v) => !v)}
              className="cursor-pointer text-[10px] font-medium text-[#2563EB] hover:underline dark:text-[#60A5FA]"
            >
              {showAllFactors ? 'Top 3' : `All ${sortedFactors.length}`}
            </button>
          )}
        </div>
        <div className="mt-2 space-y-2">
          {topFactors.map((factor) => {
            const positive = factor.contribution >= 0;
            const widthPct = Math.min(100, (Math.abs(factor.contribution) / maxAbsContrib) * 100);
            return (
              <div key={factor.key} className="grid grid-cols-[110px_1fr_48px] items-center gap-2 text-[11px]">
                <span className="truncate font-medium text-[#1C1915] dark:text-[#F4EFE5]" title={factor.detail}>
                  {factor.label}
                </span>
                <div className="relative h-2 overflow-hidden rounded-full bg-[#DDD6C6] dark:bg-[#1A1815]">
                  <div
                    aria-hidden="true"
                    className="absolute top-0 bottom-0 left-1/2 w-px bg-slate-400/60 dark:bg-slate-600"
                  />
                  <div
                    style={{
                      width: `${widthPct / 2}%`,
                      left: positive ? '50%' : `${50 - widthPct / 2}%`,
                    }}
                    className={`absolute top-0 bottom-0 rounded-full transition-all duration-300 ${
                      positive ? 'bg-[#2563EB] dark:bg-[#60A5FA]' : 'bg-rose-500'
                    }`}
                  />
                </div>
                <span
                  className={`text-right font-mono-tabular font-semibold ${
                    positive ? 'text-[#1D5AD1] dark:text-[#60A5FA]' : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {positive ? '+' : ''}
                  {factor.contribution.toFixed(1)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Gemini 2-Sentence Match Explanation */}
      <div className="mt-3 rounded-lg border border-[#EC72C5]/25 bg-[#EC72C5]/[0.04] p-2.5">
        {explanation ? (
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <AISignalTag
                label={explanation.source === 'ai' ? 'Gemini Summary' : 'Template Summary'}
                compact
              />
              <button
                type="button"
                onClick={onExplain}
                disabled={explainLoading}
                className="cursor-pointer text-[10px] font-medium text-[#A91E73] hover:underline dark:text-[#EC72C5]"
              >
                Refresh
              </button>
            </div>
            <p className="text-[11px] leading-relaxed text-[#474139] dark:text-[#C6BEB0]">
              {explanation.explanation}
            </p>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
              2-sentence numeric summary from matched factors
            </span>
            <button
              type="button"
              disabled={explainLoading}
              onClick={onExplain}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[#EC72C5]/45 bg-[#EC72C5]/12 px-2 py-1 text-[10px] font-semibold text-[#A91E73] hover:bg-[#EC72C5]/20 disabled:opacity-50 dark:text-[#EC72C5]"
            >
              {explainLoading ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Sparkles className="h-3 w-3" />
              )}
              Explain match
            </button>
          </div>
        )}
      </div>

      {/* 3 Alternatives */}
      {alternatives.length > 0 && (
        <div className="mt-3.5 border-t border-[rgba(28,25,21,0.08)] pt-3 dark:border-[rgba(244,239,229,0.12)]">
          <div className="text-[10px] font-semibold tracking-wide text-[#635B50] uppercase dark:text-[#9D9587]">
            Alternatives to consider
          </div>
          <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
            {alternatives.map((alt) => (
              <button
                key={`${result.symbol}-${alt.kind}`}
                type="button"
                onClick={() => onOpenStock(alt.symbol)}
                className="flex cursor-pointer flex-col rounded-md border border-[rgba(28,25,21,0.09)] bg-[#EFECE3] px-2 py-1.5 text-left transition-colors hover:border-[#2563EB]/45 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#1A1815]"
              >
                <span className="truncate text-[9px] text-[#635B50] dark:text-[#9D9587]">
                  {alt.label}
                </span>
                <span className="mt-0.5 flex items-center justify-between gap-1 text-[11px] font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                  <span>{alt.symbol}</span>
                  <span className="font-mono-tabular text-[10px] text-[#2563EB] dark:text-[#60A5FA]">
                    {alt.matchScore}
                  </span>
                </span>
                <span className="truncate font-mono-tabular text-[9px] text-[#635B50] dark:text-[#C6BEB0]">
                  {alt.metricLabel}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Card Footer Action */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[rgba(28,25,21,0.06)] pt-2.5 dark:border-[rgba(244,239,229,0.09)]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openOrderTicket({ symbol: result.symbol, side: 'BUY', quantity: 1 })}
            className="cursor-pointer rounded border border-[#2563EB]/40 bg-[#2563EB]/10 px-2 py-0.5 text-[11px] font-semibold text-[#1D5AD1] hover:bg-[#2563EB]/20 dark:text-[#60A5FA]"
          >
            Paper Buy
          </button>
          <button
            type="button"
            onClick={() => openOrderTicket({ symbol: result.symbol, side: 'SELL', quantity: 1 })}
            className="cursor-pointer rounded border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
          >
            Paper Sell
          </button>
        </div>
        <button
          type="button"
          onClick={() => onOpenStock(result.symbol)}
          className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
        >
          Open research terminal
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </motion.article>
  );
};
