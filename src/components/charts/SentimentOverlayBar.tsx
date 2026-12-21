import React, { useMemo, useState } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import {
  aggregateDailySentiment,
  type DailySentimentBar,
} from '../../services/sentiment/sentimentStore';
import type { ScoredSentiment } from '../../services/sentiment/types';

interface SentimentOverlayBarProps {
  symbol: string;
  scoredItems: ScoredSentiment[];
  totalHeadlineCount: number;
  unscoredCount: number;
  scoring: boolean;
  scoreError: string | null;
  onScoreHeadlines: () => void;
}

export const SentimentOverlayBar: React.FC<SentimentOverlayBarProps> = ({
  symbol,
  scoredItems,
  totalHeadlineCount,
  unscoredCount,
  scoring,
  scoreError,
  onScoreHeadlines,
}) => {
  const dailyBars = useMemo(() => aggregateDailySentiment(scoredItems), [scoredItems]);
  const [hoveredBar, setHoveredBar] = useState<DailySentimentBar | null>(null);

  return (
    <div className="mt-4 rounded-md border border-[rgba(28,25,21,0.08)] bg-[#EBE6DA]/50 p-4 dark:border-[rgba(244,239,229,0.12)] dark:bg-[#282520]/70">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
            Daily Sentiment Overlay ({symbol})
          </h3>
          <p className="mt-0.5 text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
            {scoredItems.length} scored / {unscoredCount} unscored headlines ({totalHeadlineCount} linked).
            Only days with scored headlines are plotted.
          </p>
        </div>

        {unscoredCount > 0 && (
          <button
            type="button"
            onClick={onScoreHeadlines}
            disabled={scoring}
            className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md border border-[#EC72C5]/45 bg-[#EC72C5]/12 px-2.5 text-[11px] font-semibold text-[#A91E73] hover:bg-[#EC72C5]/20 disabled:opacity-60 dark:text-[#EC72C5]"
          >
            {scoring ? (
              <RefreshCw className="h-3 w-3 animate-spin" />
            ) : (
              <Sparkles className="h-3 w-3" />
            )}
            {scoring ? 'Scoring...' : `Score ${unscoredCount} Headline${unscoredCount === 1 ? '' : 's'}`}
          </button>
        )}
      </div>

      {scoreError && (
        <p className="mt-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">
          {scoreError}
        </p>
      )}

      {dailyBars.length === 0 ? (
        <div className="mt-3 rounded-lg border border-dashed border-[rgba(28,25,21,0.14)] bg-[#EFECE3] px-3 py-4 text-center text-[11px] text-[#635B50] dark:border-[rgba(244,239,229,0.18)] dark:bg-[#1A1815]/60 dark:text-[#C6BEB0]">
          0 scored headlines cached for {symbol}. Run scoring above to classify linked news headlines (positive, negative, neutral) and store results locally.
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          <div className="flex items-end gap-2 overflow-x-auto pb-1">
            {dailyBars.map((bar) => {
              const magPct = Math.max(18, Math.round(Math.abs(bar.avgScore) * 100));
              const isPos = bar.avgScore > 0.1;
              const isNeg = bar.avgScore < -0.1;
              const isActive = hoveredBar?.date === bar.date;

              return (
                <button
                  key={bar.date}
                  type="button"
                  onMouseEnter={() => setHoveredBar(bar)}
                  onFocus={() => setHoveredBar(bar)}
                  onClick={() => setHoveredBar(bar)}
                  aria-label={`${bar.date}: average sentiment ${bar.avgScore.toFixed(2)} across ${bar.count} headline${bar.count === 1 ? '' : 's'}`}
                  className={`flex min-w-[68px] cursor-pointer flex-col items-center rounded-lg border p-2 transition-colors ${
                    isActive
                      ? 'border-[#2563EB] bg-[#FCFBF7] dark:border-[#60A5FA] dark:bg-[#1A1815]'
                      : 'border-transparent bg-[#EFECE3] hover:bg-[#FCFBF7] dark:bg-[#1A1815]/60 dark:hover:bg-[#1A1815]'
                  }`}
                >
                  <span className="font-mono-tabular text-[10px] font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                    {bar.avgScore >= 0 ? '+' : ''}
                    {bar.avgScore.toFixed(2)}
                  </span>
                  <div className="relative mt-1 flex h-12 w-5 flex-col items-center justify-center rounded bg-[#DDD6C6]/70 dark:bg-[#282520]">
                    <div
                      aria-hidden="true"
                      className="absolute right-0 left-0 top-1/2 h-px bg-slate-400/70"
                    />
                    <div
                      style={{ height: `${Math.round(magPct / 2)}%` }}
                      className={`absolute w-3.5 rounded-sm ${
                        isPos
                          ? 'bottom-1/2 bg-emerald-500'
                          : isNeg
                            ? 'top-1/2 bg-rose-500'
                            : 'bottom-1/2 bg-amber-400'
                      }`}
                    />
                  </div>
                  <span className="mt-1 font-mono-tabular text-[10px] text-[#635B50] dark:text-[#C6BEB0]">
                    {bar.date.slice(5)}
                  </span>
                  <span className="text-[9px] text-[#635B50] dark:text-[#9D9587]">
                    n={bar.count}
                  </span>
                </button>
              );
            })}
          </div>

          {hoveredBar && (
            <div className="rounded-lg border border-[rgba(28,25,21,0.1)] bg-[#FCFBF7] p-3 text-xs dark:border-[rgba(244,239,229,0.15)] dark:bg-[#1A1815]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(28,25,21,0.06)] pb-1.5 dark:border-[rgba(244,239,229,0.1)]">
                <span className="font-mono-tabular font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                  {hoveredBar.date}
                </span>
                <span
                  className={`font-mono-tabular font-semibold ${
                    hoveredBar.avgScore > 0.1
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : hoveredBar.avgScore < -0.1
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  Avg {hoveredBar.avgScore >= 0 ? '+' : ''}
                  {hoveredBar.avgScore.toFixed(2)} ({hoveredBar.count} scored)
                </span>
              </div>
              <ul className="mt-2 space-y-1.5">
                {hoveredBar.items.map((item) => (
                  <li key={`${item.id}-${item.date}`} className="text-[11px]">
                    <div className="font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                      {item.headline}{' '}
                      <span className="font-mono-tabular text-[#A91E73] dark:text-[#EC72C5]">
                        ({item.score >= 0 ? '+' : ''}
                        {item.score.toFixed(2)})
                      </span>
                    </div>
                    <p className="text-[#635B50] dark:text-[#C6BEB0]">{item.rationale}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
