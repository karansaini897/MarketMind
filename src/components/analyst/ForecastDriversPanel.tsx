import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import {
  buildLocalUncertaintySummary,
  type ConfidenceBreakdown,
  type TranslatedDriver,
} from '../../utils/explainability';
import { requestUncertaintySummary } from '../../services/analystService';
import { AISignalTag } from '../ui/SignalBadges';

interface ForecastDriversPanelProps {
  symbol: string;
  sourceLabel: string;
  isMlSource: boolean;
  drivers: TranslatedDriver[];
  breakdown: ConfidenceBreakdown;
  modelName?: string;
}

export const ForecastDriversPanel: React.FC<ForecastDriversPanelProps> = ({
  symbol,
  sourceLabel,
  isMlSource,
  drivers,
  breakdown,
  modelName,
}) => {
  const [useGemini, setUseGemini] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSentence, setAiSentence] = useState<string | null>(null);
  const [aiFallbackNote, setAiFallbackNote] = useState<string | null>(null);

  const localSentence = useMemo(
    () => buildLocalUncertaintySummary(breakdown, isMlSource ? 'ML' : 'rule'),
    [breakdown, isMlSource]
  );

  // Reset AI rewrite when symbol or underlying metrics change
  useEffect(() => {
    setAiSentence(null);
    setAiFallbackNote(null);
    if (!useGemini) return;
    let active = true;
    setAiLoading(true);
    requestUncertaintySummary({
      symbol,
      localSentence,
      breakdown: breakdown as unknown as Record<string, unknown>,
    }).then((res) => {
      if (!active) return;
      setAiLoading(false);
      if (res.ok && res.data.source === 'ai') {
        setAiSentence(res.data.sentence);
        setAiFallbackNote(null);
      } else {
        setAiSentence(null);
        setAiFallbackNote(
          res.ok
            ? 'AI unavailable: showing local computed summary.'
            : `AI unavailable: ${res.error} Showing local computed summary.`
        );
      }
    });
    return () => {
      active = false;
    };
  }, [useGemini, symbol, localSentence, breakdown]);

  const topSix = drivers.slice(0, 6);
  const hasSigned = topSix.some((d) => d.isSigned);
  const metricColumnLabel = hasSigned ? 'Contribution' : 'Importance';
  const maxMag = Math.max(
    0.0001,
    ...topSix.map((d) => (d.isSigned ? Math.abs(d.signedContribution) : d.importance))
  );

  const badgeTone = (level: string): string => {
    if (level === 'Low' || level === 'Calm' || level === 'Fresh' || level === 'Aligned') {
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
    }
    if (level === 'Moderate' || level === 'Normal' || level === 'Aging' || level === 'Sparse') {
      return 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300';
    }
    if (level === 'High' || level === 'Elevated' || level === 'Stale' || level === 'Divergent') {
      return 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300';
    }
    return 'border-slate-300 bg-[#EBE6DA] text-slate-600 dark:border-[rgba(244,239,229,0.2)] dark:bg-[#1A1815] dark:text-[#C6BEB0]';
  };

  return (
    <section className="rounded-md border border-[#EC72C5]/25 bg-[#FCFBF7] p-5 dark:border-[#EC72C5]/25 dark:bg-[#201E1A]">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[rgba(28,25,21,0.08)] pb-3 dark:border-[rgba(244,239,229,0.12)]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
              What drove this forecast
            </h2>
            <AISignalTag
              label={
                isMlSource
                  ? `${modelName ?? 'ML'} · ${hasSigned ? 'Signed' : 'Importance'}`
                  : 'Baseline Factors'
              }
              compact
            />
          </div>
          <p className="mt-1 text-xs text-[#635B50] dark:text-[#C6BEB0]">
            {hasSigned
              ? `Top ${topSix.length} signed drivers in plain language (Pink marks the AI forecast layer).`
              : `Top ${topSix.length} feature importances (unsigned, direction not supplied by model artifacts).`}
          </p>
        </div>
        <span className="rounded-md border border-[rgba(28,25,21,0.1)] bg-[#EBE6DA]/70 px-2 py-1 font-mono-tabular text-[10px] font-medium text-[#474139] dark:border-[rgba(244,239,229,0.15)] dark:bg-[#282520] dark:text-[#C6BEB0]">
          Metric: {metricColumnLabel} · {sourceLabel}
        </span>
      </div>

      {/* Top 6 Feature Bars */}
      <div className="mt-4 space-y-3">
        <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-[#635B50] dark:text-[#9D9587]">
          <span>Driver & plain-language meaning</span>
          <span>{metricColumnLabel}</span>
        </div>

        {topSix.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[rgba(28,25,21,0.15)] p-4 text-xs text-[#635B50] dark:border-[rgba(244,239,229,0.2)] dark:text-[#C6BEB0]">
            0 feature weights supplied for this symbol and horizon. Commit ML artifacts in public/models/ or switch to a supported NIFTY 50 ticker.
          </p>
        ) : (
          <div className="space-y-3">
            {topSix.map((driver) => {
              const rawVal = driver.isSigned ? driver.signedContribution : driver.importance;
              const widthPct = Math.max(4, Math.min(100, (Math.abs(rawVal) / maxMag) * 100));
              const isPos = rawVal >= 0;

              return (
                <div
                  key={driver.key}
                  className="rounded-lg border border-[rgba(28,25,21,0.06)] bg-[#EBE6DA]/40 p-3 dark:border-[rgba(244,239,229,0.08)] dark:bg-[#282520]/70"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                        {driver.label}
                      </span>
                      {driver.key !== driver.label && (
                        <span className="ml-2 font-mono-tabular text-[10px] text-[#635B50] dark:text-[#9D9587]">
                          {driver.key}
                        </span>
                      )}
                    </div>
                    <span className="font-mono-tabular text-xs font-semibold text-[#A91E73] dark:text-[#EC72C5]">
                      {driver.isSigned
                        ? `${isPos ? '+' : ''}${
                            Math.abs(rawVal) >= 1
                              ? `${rawVal.toFixed(0)} pts`
                              : rawVal.toFixed(4)
                          }`
                        : rawVal.toFixed(4)}
                    </span>
                  </div>

                  <p className="mt-1 text-[11px] text-[#474139] dark:text-[#C6BEB0]">
                    {driver.plainText}
                  </p>

                  {driver.isSigned ? (
                    <div className="mt-2 grid grid-cols-2 items-center gap-0">
                      <div className="flex h-2 justify-end overflow-hidden rounded-l-full bg-[#DDD6C6] dark:bg-[#1A1815]">
                        {!isPos && (
                          <div
                            style={{ width: `${widthPct}%` }}
                            className="h-full rounded-l-full bg-[#C83D9A]/85 dark:bg-[#EC72C5]/70"
                          />
                        )}
                      </div>
                      <div className="flex h-2 justify-start overflow-hidden rounded-r-full border-l border-slate-400/70 bg-[#DDD6C6] dark:border-slate-500 dark:bg-[#1A1815]">
                        {isPos && (
                          <div
                            style={{ width: `${widthPct}%` }}
                            className="h-full rounded-r-full bg-[#EC72C5]"
                          />
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#DDD6C6] dark:bg-[#1A1815]">
                      <div
                        style={{ width: `${widthPct}%` }}
                        className="h-full rounded-full bg-[#EC72C5]/75"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Confidence Breakdown (4 pillars) */}
      <div className="mt-5 border-t border-[rgba(28,25,21,0.08)] pt-4 dark:border-[rgba(244,239,229,0.12)]">
        <h3 className="font-display text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
          Confidence Breakdown
        </h3>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-[rgba(28,25,21,0.08)] bg-[#EBE6DA]/50 p-3 dark:border-[rgba(244,239,229,0.1)] dark:bg-[#282520]">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                Model Disagreement
              </span>
              <span
                className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badgeTone(
                  breakdown.modelDisagreement.level
                )}`}
              >
                {breakdown.modelDisagreement.level}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#474139] dark:text-[#C6BEB0]">
              {breakdown.modelDisagreement.detail}
            </p>
          </div>

          <div className="rounded-lg border border-[rgba(28,25,21,0.08)] bg-[#EBE6DA]/50 p-3 dark:border-[rgba(244,239,229,0.1)] dark:bg-[#282520]">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                Volatility Regime
              </span>
              <span
                className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badgeTone(
                  breakdown.volatilityRegime.level
                )}`}
              >
                {breakdown.volatilityRegime.level}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#474139] dark:text-[#C6BEB0]">
              {breakdown.volatilityRegime.detail}
            </p>
          </div>

          <div className="rounded-lg border border-[rgba(28,25,21,0.08)] bg-[#EBE6DA]/50 p-3 dark:border-[rgba(244,239,229,0.1)] dark:bg-[#282520]">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                Data Staleness
              </span>
              <span
                className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badgeTone(
                  breakdown.dataStaleness.level
                )}`}
              >
                {breakdown.dataStaleness.level}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#474139] dark:text-[#C6BEB0]">
              {breakdown.dataStaleness.detail}
            </p>
          </div>

          <div className="rounded-lg border border-[rgba(28,25,21,0.08)] bg-[#EBE6DA]/50 p-3 dark:border-[rgba(244,239,229,0.1)] dark:bg-[#282520]">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                Calibration Bin
              </span>
              <span
                className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badgeTone(
                  breakdown.calibration.level
                )}`}
              >
                {breakdown.calibration.level}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#474139] dark:text-[#C6BEB0]">
              {breakdown.calibration.detail}
            </p>
          </div>
        </div>
      </div>

      {/* Uncertainty Summary Sentence + Optional Gemini Rewrite Toggle */}
      <div className="mt-4 rounded-md border border-[#EC72C5]/25 bg-[#EC72C5]/[0.06] p-3.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-[#A91E73] dark:text-[#EC72C5]">
            Uncertainty Summary
          </span>
          <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-medium text-[#474139] dark:text-[#C6BEB0]">
            <Sparkles className="h-3 w-3 text-[#EC72C5]" />
            <span>Gemini rewrite</span>
            <input
              type="checkbox"
              checked={useGemini}
              onChange={(e) => setUseGemini(e.target.checked)}
              aria-label="Toggle Gemini rewrite for uncertainty summary"
              className="h-3.5 w-3.5 accent-[#C83D9A]"
            />
          </label>
        </div>

        <p className="mt-2 leading-relaxed text-[#1C1915] dark:text-[#F4EFE5]">
          {aiLoading ? (
            <span className="inline-flex items-center gap-1.5 text-[#635B50] dark:text-[#C6BEB0]">
              <RefreshCw className="h-3 w-3 animate-spin" />
              Rewriting from supplied numbers...
            </span>
          ) : (
            aiSentence ?? localSentence
          )}
        </p>

        <p className="mt-1.5 text-[10px] text-[#635B50] dark:text-[#C6BEB0]">
          {aiSentence
            ? 'Source: Gemini rewrite (validated, supplied numbers only).'
            : aiFallbackNote ?? 'Source: Local deterministic summary.'}
        </p>
      </div>
    </section>
  );
};
