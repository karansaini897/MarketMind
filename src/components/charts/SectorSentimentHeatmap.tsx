import React, { useMemo, useRef, useState } from 'react';
import { Minus, RefreshCw, Sparkles, TrendingDown, TrendingUp, X } from 'lucide-react';
import {
  buildSectorSentimentHeatmap,
  getAllCachedSentiments,
  partitionCachedHeadlines,
  upsertSentiments,
} from '../../services/sentiment/sentimentStore';
import { defaultSentimentProvider } from '../../services/sentiment/geminiSentimentProvider';
import type { HeadlineInput, ScoredSentiment } from '../../services/sentiment/types';

interface SectorSentimentHeatmapProps {
  sectors: string[];
  candidateHeadlines: HeadlineInput[];
  onScoresUpdated?: (all: ScoredSentiment[]) => void;
}

const MAX_BATCH_HEADLINES = 20;
const CHUNK_SIZE = 10;

export const SectorSentimentHeatmap: React.FC<SectorSentimentHeatmapProps> = ({
  sectors,
  candidateHeadlines,
  onScoresUpdated,
}) => {
  const [scoredItems, setScoredItems] = useState<ScoredSentiment[]>(() => getAllCachedSentiments());
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const cells = useMemo(
    () => buildSectorSentimentHeatmap(sectors, scoredItems, 3),
    [sectors, scoredItems]
  );

  const uncachedCount = useMemo(
    () => partitionCachedHeadlines(candidateHeadlines.slice(0, MAX_BATCH_HEADLINES)).uncached.length,
    [candidateHeadlines, scoredItems]
  );

  const handleScoreBatch = async () => {
    const batch = candidateHeadlines.slice(0, MAX_BATCH_HEADLINES);
    const { uncached } = partitionCachedHeadlines(batch);
    if (uncached.length === 0) {
      setStatusMessage('All top headlines are already scored and cached locally.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setStatusMessage(null);
    setProgress({ done: 0, total: uncached.length });

    let completed = 0;
    let totalSaved = 0;

    for (let i = 0; i < uncached.length; i += CHUNK_SIZE) {
      if (controller.signal.aborted) break;
      const chunk = uncached.slice(i, i + CHUNK_SIZE);
      const res = await defaultSentimentProvider.scoreBatch(chunk, {
        signal: controller.signal,
      });

      if (!res.ok) {
        if (res.code === 'ABORTED') {
          setStatusMessage(`Canceled after scoring ${totalSaved} headline${totalSaved === 1 ? '' : 's'}.`);
        } else {
          setStatusMessage(`AI unavailable: ${res.error} (${totalSaved} cached before stop).`);
        }
        break;
      }

      upsertSentiments(res.items);
      totalSaved += res.items.length;
      completed += chunk.length;
      const updated = getAllCachedSentiments();
      setScoredItems(updated);
      onScoresUpdated?.(updated);
      setProgress({ done: Math.min(completed, uncached.length), total: uncached.length });
    }

    if (!controller.signal.aborted && completed === uncached.length) {
      setStatusMessage(`Scored and cached ${totalSaved} new headline${totalSaved === 1 ? '' : 's'}.`);
    }

    abortRef.current = null;
    setRunning(false);
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  return (
    <section
      aria-label="Sector sentiment heatmap"
      className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[rgba(28,25,21,0.08)] pb-3 dark:border-[rgba(244,239,229,0.12)]">
        <div>
          <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
            Sector Sentiment Heatmap
          </h2>
          <p className="mt-0.5 text-xs text-[#635B50] dark:text-[#C6BEB0]">
            Computed from locally cached scored headlines ({scoredItems.length} total). Cells with fewer than 3 scored headlines show Low coverage.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {running && (
            <button
              type="button"
              onClick={handleCancel}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
            >
              <X className="h-3.5 w-3.5" />
              Cancel
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleScoreBatch()}
            disabled={running}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#EC72C5]/45 bg-[#EC72C5]/12 px-3 text-xs font-semibold text-[#A91E73] transition-colors hover:bg-[#EC72C5]/20 disabled:opacity-60 whitespace-nowrap dark:text-[#EC72C5]"
          >
            {running ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {running
              ? `Scoring ${progress.done}/${progress.total}...`
              : `Score top headlines${uncachedCount > 0 ? ` (${uncachedCount})` : ''}`}
          </button>
        </div>
      </div>

      {running && progress.total > 0 && (
        <div className="mt-3">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#DDD6C6] dark:bg-[#1A1815]">
            <div
              style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }}
              className="h-full rounded-full bg-[#EC72C5] transition-all"
            />
          </div>
          <p className="mt-1 text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
            Batch scoring up to {MAX_BATCH_HEADLINES} headlines ({progress.done} of {progress.total} processed).
          </p>
        </div>
      )}

      {statusMessage && (
        <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
          {statusMessage}
        </p>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-4 xl:grid-cols-8">
        {cells.map((cell) => {
          const isLow = cell.status === 'low-coverage';
          const colorClass = isLow
            ? 'border-[rgba(28,25,21,0.1)] bg-[#EBE6DA]/50 text-[#635B50] dark:border-[rgba(244,239,229,0.12)] dark:bg-[#1A1815]/70 dark:text-[#9D9587]'
            : cell.tone === 'positive'
              ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
              : cell.tone === 'negative'
                ? 'border-rose-500/30 bg-rose-500/12 text-rose-700 dark:text-rose-300'
                : 'border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300';

          const toneLabel =
            cell.tone === 'positive'
              ? 'Positive'
              : cell.tone === 'negative'
                ? 'Negative'
                : 'Flat';
          const ToneIcon =
            cell.tone === 'positive'
              ? TrendingUp
              : cell.tone === 'negative'
                ? TrendingDown
                : Minus;

          return (
            <div key={cell.sector} className={`rounded-lg border p-3 ${colorClass}`}>
              <div className="truncate text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                {cell.sector}
              </div>
              {isLow || cell.avgScore === null ? (
                <div className="mt-1 font-mono-tabular text-sm font-bold">Low coverage</div>
              ) : (
                <div className="mt-1 flex items-center gap-1 font-mono-tabular text-sm font-bold">
                  <ToneIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{`${cell.avgScore >= 0 ? '+' : ''}${cell.avgScore.toFixed(2)}`}</span>
                  <span className="ml-0.5 text-[10px] font-semibold uppercase tracking-wide">
                    {toneLabel}
                  </span>
                </div>
              )}
              <div className="mt-0.5 text-[10px] opacity-80">
                {cell.count} scored {cell.count === 1 ? 'item' : 'items'}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
