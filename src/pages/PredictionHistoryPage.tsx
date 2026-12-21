import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { getCandlesBySymbol, getPredictionHistory } from '../services/marketService';
import type { PredictionHorizon } from '../types/market';
import {
  computeCalibrationBins,
  loadLocalLedger,
  saveLocalLedger,
  scoreLedgerEntries,
} from '../utils/ledger';
import { formatINR } from '../utils/formatters';
import { PageTransition, TabPillGuide } from '../components/motion/MotionPrimitives';
import { ModelPerformanceTimelineChart } from '../components/charts/DataVisuals';
import { AISignalTag, DirectionIndicator } from '../components/ui/SignalBadges';

export const PredictionHistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const sampleRecords = getPredictionHistory();

  const [ledgerEntries, setLedgerEntries] = useState(() => {
    const loaded = loadLocalLedger();
    const scored = scoreLedgerEntries(loaded, getCandlesBySymbol);
    if (scored.newlyScoredCount > 0) saveLocalLedger(scored.entries);
    return scored.entries;
  });

  const calibration = useMemo(
    () => computeCalibrationBins(ledgerEntries),
    [ledgerEntries]
  );

  const [outcomeFilter, setOutcomeFilter] = useState<'All' | 'Hit' | 'Directional Hit' | 'Missed'>(
    'All'
  );
  const [horizonFilter, setHorizonFilter] = useState<'All' | PredictionHorizon>('All');

  const filtered = useMemo(() => {
    return sampleRecords.filter((r) => {
      if (outcomeFilter !== 'All' && r.outcome !== outcomeFilter) return false;
      if (horizonFilter !== 'All' && r.horizon !== horizonFilter) return false;
      return true;
    });
  }, [sampleRecords, outcomeFilter, horizonFilter]);

  const metrics = useMemo(() => {
    const total = sampleRecords.length;
    const dirHits = sampleRecords.filter(
      (r) => r.predictedDirection === r.actualDirection
    ).length;
    const intervalHits = sampleRecords.filter(
      (r) => r.actualPrice >= r.predictedLow && r.actualPrice <= r.predictedHigh
    ).length;
    const avgMae = sampleRecords.reduce((s, r) => s + r.maePoints, 0) / total;
    const rmse = Math.sqrt(
      sampleRecords.reduce((s, r) => s + r.maePoints * r.maePoints, 0) / total
    );
    return {
      total,
      dirHits,
      dirAccuracy: ((dirHits / total) * 100).toFixed(1),
      intervalCoverage: ((intervalHits / total) * 100).toFixed(1),
      mae: avgMae.toFixed(1),
      rmse: rmse.toFixed(1),
    };
  }, [sampleRecords]);

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 border-b border-[rgba(28,25,21,0.08)] pb-4 sm:flex-row sm:items-end dark:border-[rgba(244,239,229,0.12)]">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#1C1915] dark:text-[#F4EFE5]">
                Prediction Ledger & Calibration
              </h1>
              <AISignalTag label="Immutable Audit Log" compact />
            </div>
            <p className="mt-1 text-sm text-[#474139] dark:text-[#C6BEB0]">
              Hash-stamped volatility range forecasts stored locally, auto-scored after maturity, alongside calibration diagnostics.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const res = scoreLedgerEntries(ledgerEntries, getCandlesBySymbol);
              setLedgerEntries(res.entries);
              saveLocalLedger(res.entries);
            }}
            className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#2563EB]/35 bg-[#FCFBF7] px-3 text-xs font-medium text-[#2563EB] hover:bg-[#EBE6DA] dark:border-[#60A5FA]/35 dark:bg-[#201E1A] dark:text-[#60A5FA]"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Re-score Matured Entries
          </button>
        </div>

        {/* User Immutable Prediction Ledger + Calibration Reliability Diagram */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 lg:col-span-7 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(28,25,21,0.08)] pb-3 dark:border-[rgba(244,239,229,0.12)]">
              <div>
                <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                  Your Immutable Prediction Ledger ({ledgerEntries.length})
                </h2>
                <p className="text-xs text-[#635B50] dark:text-[#C6BEB0]">
                  Every entry saved from AI Predictions is locked with a deterministic hash and scored only after maturity.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/predictions')}
                className="cursor-pointer text-xs font-medium text-[#2563EB] hover:underline dark:text-[#60A5FA]"
              >
                + Record Forecast
              </button>
            </div>

            {ledgerEntries.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#635B50] dark:text-[#C6BEB0]">
                0 forecasts locked in the ledger. Open <strong className="text-[#1C1915] dark:text-[#F4EFE5]">AI Predictions</strong> and save a 1D, 5D, or 21D forecast to record a timestamped entry.
              </div>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[580px] text-left text-xs">
                  <thead className="border-b border-[rgba(28,25,21,0.08)] text-[#635B50] dark:border-[rgba(244,239,229,0.1)] dark:text-[#9D9587]">
                    <tr>
                      <th className="pb-2 font-medium">Symbol</th>
                      <th className="pb-2 font-medium">Horizon</th>
                      <th className="pb-2 font-medium">Direction</th>
                      <th className="pb-2 text-right font-medium">Locked Range</th>
                      <th className="pb-2 text-right font-medium">Maturity</th>
                      <th className="pb-2 font-medium pl-3">Status</th>
                      <th className="pb-2 text-right font-medium">Hash</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(28,25,21,0.06)] dark:divide-[rgba(244,239,229,0.08)]">
                    {ledgerEntries.map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-2 font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                          {entry.symbol}
                        </td>
                        <td className="py-2 font-mono-tabular">{entry.horizon}</td>
                        <td className="py-2">
                          <DirectionIndicator direction={entry.direction} compact />
                        </td>
                        <td className="py-2 text-right font-mono-tabular">
                          {formatINR(entry.rangeLow, 0)} - {formatINR(entry.rangeHigh, 0)}
                        </td>
                        <td className="py-2 text-right font-mono-tabular text-[#635B50] dark:text-[#C6BEB0]">
                          {entry.maturityDate}
                        </td>
                        <td className="py-2 pl-3">
                          {entry.status === 'pending' ? (
                            <span className="font-mono-tabular text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                              Pending
                            </span>
                          ) : (
                            <span
                              className={`font-mono-tabular text-[10px] font-semibold ${
                                entry.insideRange
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {entry.insideRange ? 'Inside Range' : 'Outside Range'}
                            </span>
                          )}
                        </td>
                        <td className="py-2 text-right font-mono-tabular text-[10px] text-[#635B50] dark:text-[#9D9587]">
                          {entry.hash.slice(0, 8)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 lg:col-span-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
              Reliability & Calibration Verdict
            </h2>
            <p className="mt-1 text-xs text-[#635B50] dark:text-[#C6BEB0]">
              Matured ledger entries: <strong className="font-mono-tabular text-[#1C1915] dark:text-[#F4EFE5]">{calibration.maturedCount}</strong>
              {calibration.overallHitRatePct !== null
                ? ` · Realized hit rate: ${calibration.overallHitRatePct}%`
                : ''}
            </p>

            <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-800 dark:text-amber-300">
              Verdict: {calibration.verdict}
            </div>

            <div className="mt-4">
              <svg
                viewBox="0 0 320 180"
                className="h-44 w-full"
                role="img"
                aria-label="Calibration reliability diagram comparing stated confidence to realized hit rate"
              >
                <line x1="40" y1="150" x2="300" y2="150" stroke="#9D9587" strokeOpacity="0.4" />
                <line x1="40" y1="15" x2="40" y2="150" stroke="#9D9587" strokeOpacity="0.4" />
                {/* Ideal diagonal */}
                <line
                  x1="40"
                  y1="150"
                  x2="300"
                  y2="15"
                  stroke="#60A5FA"
                  strokeDasharray="4 4"
                  strokeOpacity="0.65"
                />
                <text x="296" y="28" textAnchor="end" className="fill-[#635B50] text-[9px]">
                  Perfect calibration
                </text>
                {calibration.bins.map((bin) => {
                  if (bin.realizedHitRatePct === null) return null;
                  const x = 40 + (bin.midpointPct / 100) * 260;
                  const y = 150 - (bin.realizedHitRatePct / 100) * 135;
                  return (
                    <g key={bin.label}>
                      <circle cx={x} cy={y} r={5} fill="#EC72C5" />
                      <text x={x} y={y - 8} textAnchor="middle" className="fill-[#EC72C5] text-[9px] font-mono-tabular">
                        n={bin.count}
                      </text>
                    </g>
                  );
                })}
                <text x="170" y="172" textAnchor="middle" className="fill-[#635B50] text-[10px]">
                  Stated confidence (%)
                </text>
              </svg>
            </div>
          </section>
        </div>

        {/* Seed Reference Archive (Clearly Labelled) */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
              Seed Reference Archive (Illustrative Only)
            </h2>
            <span className="text-xs text-[#635B50] dark:text-[#C6BEB0]">
              Separate from your immutable user ledger above
            </span>
          </div>

          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Sample Records', value: String(metrics.total) },
              { label: 'Directional Hits', value: `${metrics.dirHits} / ${metrics.total}` },
              { label: 'Sample Dir. Acc', value: `${metrics.dirAccuracy}%`, highlight: true },
              { label: 'Range Coverage', value: `${metrics.intervalCoverage}%` },
              { label: 'Mean Abs Error', value: `₹${metrics.mae}` },
              { label: 'RMSE', value: `₹${metrics.rmse}` },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-4 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]"
              >
                <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">{kpi.label}</div>
                <div
                  className={`mt-1 font-mono-tabular text-lg font-bold ${
                    kpi.highlight
                      ? 'text-[#2563EB] dark:text-[#60A5FA]'
                      : 'text-[#1C1915] dark:text-[#F4EFE5]'
                  }`}
                >
                  {kpi.value}
                </div>
              </div>
            ))}
          </section>

          <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <ModelPerformanceTimelineChart records={sampleRecords} />
          </section>

          <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(28,25,21,0.08)] pb-4 dark:border-[rgba(244,239,229,0.1)]">
              <TabPillGuide
                ariaLabel="Filter by forecast outcome"
                value={outcomeFilter}
                onChange={(v) =>
                  setOutcomeFilter(v as 'All' | 'Hit' | 'Directional Hit' | 'Missed')
                }
                options={[
                  { value: 'All', label: 'All Outcomes' },
                  { value: 'Hit', label: 'Hit' },
                  { value: 'Directional Hit', label: 'Dir. Hit' },
                  { value: 'Missed', label: 'Missed' },
                ]}
              />

              <TabPillGuide
                ariaLabel="Filter by forecast horizon"
                value={horizonFilter}
                onChange={(v) => setHorizonFilter(v as 'All' | PredictionHorizon)}
                options={[
                  { value: 'All', label: 'All Horizons' },
                  { value: '1D', label: '1D' },
                  { value: '1W', label: '1W' },
                  { value: '1M', label: '1M' },
                ]}
              />
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[rgba(28,25,21,0.08)] text-[#635B50] dark:border-[rgba(244,239,229,0.1)] dark:text-[#9D9587]">
                  <tr>
                    <th className="pb-2.5 font-medium">Stock</th>
                    <th className="pb-2.5 font-medium">Date</th>
                    <th className="pb-2.5 font-medium">Horizon</th>
                    <th className="pb-2.5 font-medium">Predicted</th>
                    <th className="pb-2.5 font-medium">Actual</th>
                    <th className="pb-2.5 text-right font-medium">Predicted Range</th>
                    <th className="pb-2.5 text-right font-medium">Actual Price</th>
                    <th className="pb-2.5 pl-4 font-medium">Outcome</th>
                    <th className="pb-2.5 text-right font-medium">Abs Error</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgba(28,25,21,0.06)] dark:divide-[rgba(244,239,229,0.07)]">
                  {filtered.map((r) => (
                    <tr
                      key={r.id}
                      className="hover:bg-[#EBE6DA]/55 dark:hover:bg-[#312D27]/45"
                    >
                      <td className="py-2.5">
                        <button
                          type="button"
                          onClick={() => navigate(`/stocks/${r.symbol}`)}
                          className="cursor-pointer font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                        >
                          {r.symbol}
                        </button>
                      </td>
                      <td className="py-2.5 font-mono-tabular text-[#474139] dark:text-[#C6BEB0]">
                        {r.predictionDate}
                      </td>
                      <td className="py-2.5 font-mono-tabular text-[#1C1915] dark:text-[#F4EFE5]">
                        {r.horizon}
                      </td>
                      <td className="py-2.5">
                        <DirectionIndicator direction={r.predictedDirection} compact />
                      </td>
                      <td className="py-2.5">
                        <DirectionIndicator direction={r.actualDirection} compact />
                      </td>
                      <td className="py-2.5 text-right font-mono-tabular text-[#474139] dark:text-[#C6BEB0]">
                        {formatINR(r.predictedLow, 0)} - {formatINR(r.predictedHigh, 0)}
                      </td>
                      <td className="py-2.5 text-right font-mono-tabular font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                        {formatINR(r.actualPrice)}
                      </td>
                      <td
                        className={`py-2.5 pl-4 font-semibold ${
                          r.outcome === 'Missed'
                            ? 'text-rose-600 dark:text-rose-400'
                            : r.outcome === 'Directional Hit'
                              ? 'text-teal-700 dark:text-[#4CC9D6]'
                              : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {r.outcome}
                      </td>
                      <td className="py-2.5 text-right font-mono-tabular text-[#1C1915] dark:text-[#F4EFE5]">
                        {r.errorPct.toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </section>
      </div>
    </PageTransition>
  );
};
