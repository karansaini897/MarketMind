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
    return 'border-slate-300 bg-slate-100 text-slate-600 dark:border-[rgba(155,177,215,0.2)] dark:bg-[#0B1020] dark:text-[#A5B1C7]';
  };

  return (
    <section className="rounded-xl border border-[#F16BC8]/25 bg-white p-5 dark:border-[#F16BC8]/25 dark:bg-[#10182B]">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[rgba(11,16,32,0.08)] pb-3 dark:border-[rgba(155,177,215,0.12)]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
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
          <p className="mt-1 text-xs text-[#6E7D96] dark:text-[#A5B1C7]">
            {hasSigned
              ? `Top ${topSix.length} signed drivers in plain language (Pink marks the AI forecast layer).`
              : `Top ${topSix.length} feature importances (unsigned, direction not supplied by model artifacts).`}
          </p>
        </div>
        <span className="rounded-md border border-[rgba(11,16,32,0.1)] bg-[#EDF2FA]/70 px-2 py-1 font-mono-tabular text-[10px] font-medium text-[#465570] dark:border-[rgba(155,177,215,0.15)] dark:bg-[#131E33] dark:text-[#A5B1C7]">
          Metric: {metricColumnLabel} · {sourceLabel}
        </span>
      </div>

      {/* Top 6 Feature Bars */}
      <div className="mt-4 space-y-3">
        <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-[#6E7D96] dark:text-[#697790]">
          <span>Driver & plain-language meaning</span>
          <span>{metricColumnLabel}</span>
        </div>

        {topSix.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[rgba(11,16,32,0.15)] p-4 text-xs text-[#6E7D96] dark:border-[rgba(155,177,215,0.2)] dark:text-[#A5B1C7]">
            No feature attribution data available for this symbol.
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
                  className="rounded-lg border border-[rgba(11,16,32,0.06)] bg-[#EDF2FA]/40 p-3 dark:border-[rgba(155,177,215,0.08)] dark:bg-[#131E33]/70"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                        {driver.label}
                      </span>
                      {driver.key !== driver.label && (
                        <span className="ml-2 font-mono-tabular text-[10px] text-[#6E7D96] dark:text-[#697790]">
                          {driver.key}
                        </span>
                      )}
                    </div>
                    <span className="font-mono-tabular text-xs font-semibold text-[#B41E8A] dark:text-[#F16BC8]">
                      {driver.isSigned
                        ? `${isPos ? '+' : ''}${
                            Math.abs(rawVal) >= 1
                              ? `${rawVal.toFixed(0)} pts`
                              : rawVal.toFixed(4)
                          }`
                        : rawVal.toFixed(4)}
                    </span>
                  </div>

                  <p className="mt-1 text-[11px] text-[#465570] dark:text-[#A5B1C7]">
                    {driver.plainText}
                  </p>

                  {driver.isSigned ? (
                    <div className="mt-2 grid grid-cols-2 items-center gap-0">
                      <div className="flex h-2 justify-end overflow-hidden rounded-l-full bg-slate-200 dark:bg-[#0B1020]">
                        {!isPos && (
                          <div
                            style={{ width: `${widthPct}%` }}
                            className="h-full rounded-l-full bg-[#C83D9A]/85 dark:bg-[#F16BC8]/70"
                          />
                        )}
                      </div>
                      <div className="flex h-2 justify-start overflow-hidden rounded-r-full border-l border-slate-400/70 bg-slate-200 dark:border-slate-500 dark:bg-[#0B1020]">
                        {isPos && (
                          <div
                            style={{ width: `${widthPct}%` }}
                            className="h-full rounded-r-full bg-[#F16BC8]"
                          />
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-[#0B1020]">
                      <div
                        style={{ width: `${widthPct}%` }}
                        className="h-full rounded-full bg-[#F16BC8]/75"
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
      <div className="mt-5 border-t border-[rgba(11,16,32,0.08)] pt-4 dark:border-[rgba(155,177,215,0.12)]">
        <h3 className="font-display text-sm font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
          Confidence Breakdown
        </h3>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-[rgba(11,16,32,0.08)] bg-[#EDF2FA]/50 p-3 dark:border-[rgba(155,177,215,0.1)] dark:bg-[#131E33]">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#0A1020] dark:text-[#F5F7FF]">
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
            <p className="mt-1 text-[11px] text-[#465570] dark:text-[#A5B1C7]">
              {breakdown.modelDisagreement.detail}
            </p>
          </div>

          <div className="rounded-lg border border-[rgba(11,16,32,0.08)] bg-[#EDF2FA]/50 p-3 dark:border-[rgba(155,177,215,0.1)] dark:bg-[#131E33]">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#0A1020] dark:text-[#F5F7FF]">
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
            <p className="mt-1 text-[11px] text-[#465570] dark:text-[#A5B1C7]">
              {breakdown.volatilityRegime.detail}
            </p>
          </div>

          <div className="rounded-lg border border-[rgba(11,16,32,0.08)] bg-[#EDF2FA]/50 p-3 dark:border-[rgba(155,177,215,0.1)] dark:bg-[#131E33]">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#0A1020] dark:text-[#F5F7FF]">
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
            <p className="mt-1 text-[11px] text-[#465570] dark:text-[#A5B1C7]">
              {breakdown.dataStaleness.detail}
            </p>
          </div>

          <div className="rounded-lg border border-[rgba(11,16,32,0.08)] bg-[#EDF2FA]/50 p-3 dark:border-[rgba(155,177,215,0.1)] dark:bg-[#131E33]">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#0A1020] dark:text-[#F5F7FF]">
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
            <p className="mt-1 text-[11px] text-[#465570] dark:text-[#A5B1C7]">
              {breakdown.calibration.detail}
            </p>
          </div>
        </div>
      </div>

      {/* Uncertainty Summary Sentence + Optional Gemini Rewrite Toggle */}
      <div className="mt-4 rounded-xl border border-[#F16BC8]/25 bg-[#F16BC8]/[0.06] p-3.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-[#B41E8A] dark:text-[#F16BC8]">
            Uncertainty Summary
          </span>
          <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-medium text-[#465570] dark:text-[#A5B1C7]">
            <Sparkles className="h-3 w-3 text-[#F16BC8]" />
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

        <p className="mt-2 leading-relaxed text-[#0A1020] dark:text-[#F5F7FF]">
          {aiLoading ? (
            <span className="inline-flex items-center gap-1.5 text-[#6E7D96] dark:text-[#A5B1C7]">
              <RefreshCw className="h-3 w-3 animate-spin" />
              Rewriting from supplied numbers...
            </span>
          ) : (
            aiSentence ?? localSentence
          )}
        </p>

        <p className="mt-1.5 text-[10px] text-[#6E7D96] dark:text-[#A5B1C7]">
          {aiSentence
            ? 'Source: Gemini rewrite (validated, supplied numbers only).'
            : aiFallbackNote ?? 'Source: Local deterministic summary.'}
        </p>
      </div>
    </section>
  );
};
