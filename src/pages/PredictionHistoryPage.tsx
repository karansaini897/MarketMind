import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getPredictionHistory } from '../services/marketService';
import type { PredictionHorizon } from '../types/market';
import { formatINR } from '../utils/formatters';
import { PageTransition, TabPillGuide } from '../components/motion/MotionPrimitives';
import { ModelPerformanceTimelineChart } from '../components/charts/DataVisuals';
import { AISignalTag, DemoDisclosure, DirectionIndicator } from '../components/ui/SignalBadges';

export const PredictionHistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const records = getPredictionHistory();

  const [outcomeFilter, setOutcomeFilter] = useState<'All' | 'Hit' | 'Directional Hit' | 'Missed'>(
    'All'
  );
  const [horizonFilter, setHorizonFilter] = useState<'All' | PredictionHorizon>('All');

  const filtered = useMemo(() => {
    return records.filter((r) => {
      if (outcomeFilter !== 'All' && r.outcome !== outcomeFilter) return false;
      if (horizonFilter !== 'All' && r.horizon !== horizonFilter) return false;
      return true;
    });
  }, [records, outcomeFilter, horizonFilter]);

  const metrics = useMemo(() => {
    const total = records.length;
    const dirHits = records.filter(
      (r) => r.predictedDirection === r.actualDirection
    ).length;
    const intervalHits = records.filter(
      (r) => r.actualPrice >= r.predictedLow && r.actualPrice <= r.predictedHigh
    ).length;
    const avgMae = records.reduce((s, r) => s + r.maePoints, 0) / total;
    const rmse = Math.sqrt(
      records.reduce((s, r) => s + r.maePoints * r.maePoints, 0) / total
    );
    return {
      total,
      dirHits,
      dirAccuracy: ((dirHits / total) * 100).toFixed(1),
      intervalCoverage: ((intervalHits / total) * 100).toFixed(1),
      mae: avgMae.toFixed(1),
      rmse: rmse.toFixed(1),
    };
  }, [records]);

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 border-b border-[rgba(11,16,32,0.08)] pb-4 sm:flex-row sm:items-end dark:border-[rgba(155,177,215,0.12)]">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#0A1020] dark:text-[#F5F7FF]">
                Prediction History & Accountability
              </h1>
              <AISignalTag label="Model Audit Log" compact />
            </div>
            <p className="mt-1 text-sm text-[#465570] dark:text-[#A5B1C7]">
              Audited log of simulated forecasts compared against subsequent simulated outcomes.
            </p>
          </div>
          <DemoDisclosure compact />
        </div>

        {/* Performance KPIs */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'Total Forecasts', value: String(metrics.total) },
            { label: 'Directional Hits', value: `${metrics.dirHits} / ${metrics.total}` },
            { label: 'Directional Accuracy', value: `${metrics.dirAccuracy}%`, highlight: true },
            { label: 'Interval Coverage', value: `${metrics.intervalCoverage}%` },
            { label: 'Mean Abs Error (MAE)', value: `₹${metrics.mae}` },
            { label: 'Root Mean Sq (RMSE)', value: `₹${metrics.rmse}` },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-4 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]"
            >
              <div className="text-[11px] text-[#6E7D96] dark:text-[#697790]">{kpi.label}</div>
              <div
                className={`mt-1 font-mono-tabular text-lg font-bold ${
                  kpi.highlight
                    ? 'text-[#3478F6] dark:text-[#4CA5FF]'
                    : 'text-[#0A1020] dark:text-[#F5F7FF]'
                }`}
              >
                {kpi.value}
              </div>
            </div>
          ))}
        </section>

        {/* Chronological Error Timeline + Error Magnitude Bars */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-5 lg:col-span-7 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                  Chronological Forecast Error Timeline
                </h2>
                <p className="text-xs text-[#6E7D96] dark:text-[#A5B1C7]">
                  Tracking forecast error dispersion over archived dates · Green Hit / Cyan Dir. Hit / Red Missed
                </p>
              </div>
            </div>
            <ModelPerformanceTimelineChart records={records} />
          </section>

          <section className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-5 lg:col-span-5 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                Error Magnitude by Ticker (%)
              </h2>
              <p className="text-xs text-[#6E7D96] dark:text-[#A5B1C7]">
                Historical simulated accuracy does not guarantee future performance.
              </p>
            </div>

            <div className="mt-5 flex h-40 items-end gap-2">
              {records.map((rec) => {
                const hPct = Math.min(100, Math.max(8, rec.errorPct * 15));
                return (
                  <div key={rec.id} className="flex flex-1 flex-col items-center gap-1">
                    <span className="font-mono-tabular text-[10px] text-[#6E7D96] dark:text-[#A5B1C7]">
                      {rec.errorPct.toFixed(1)}%
                    </span>
                    <div className="flex h-26 w-full items-end">
                      <div
                        style={{ height: `${hPct}%` }}
                        className={`w-full rounded-t ${
                          rec.outcome === 'Missed'
                            ? 'bg-rose-500/85'
                            : rec.outcome === 'Directional Hit'
                              ? 'bg-[#48D9E8]/85'
                              : 'bg-emerald-500/85'
                        }`}
                      />
                    </div>
                    <span className="font-mono-tabular text-[9px] text-[#6E7D96] dark:text-[#697790]">
                      {rec.symbol.slice(0, 5)}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Filter Bar + Log Table */}
        <section className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-5 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(11,16,32,0.08)] pb-4 dark:border-[rgba(155,177,215,0.1)]">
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
              <thead className="border-b border-[rgba(11,16,32,0.08)] text-[#6E7D96] dark:border-[rgba(155,177,215,0.1)] dark:text-[#697790]">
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
              <tbody className="divide-y divide-[rgba(11,16,32,0.06)] dark:divide-[rgba(155,177,215,0.07)]">
                {filtered.map((r) => (
                  <tr
                    key={r.id}
                    className="hover:bg-[#EDF2FA]/55 dark:hover:bg-[#1A2942]/45"
                  >
                    <td className="py-2.5">
                      <button
                        type="button"
                        onClick={() => navigate(`/stocks/${r.symbol}`)}
                        className="cursor-pointer font-semibold text-[#3478F6] hover:underline dark:text-[#4CA5FF]"
                      >
                        {r.symbol}
                      </button>
                    </td>
                    <td className="py-2.5 font-mono-tabular text-[#465570] dark:text-[#A5B1C7]">
                      {r.predictionDate}
                    </td>
                    <td className="py-2.5 font-mono-tabular text-[#0A1020] dark:text-[#F5F7FF]">
                      {r.horizon}
                    </td>
                    <td className="py-2.5">
                      <DirectionIndicator direction={r.predictedDirection} compact />
                    </td>
                    <td className="py-2.5">
                      <DirectionIndicator direction={r.actualDirection} compact />
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular text-[#465570] dark:text-[#A5B1C7]">
                      {formatINR(r.predictedLow, 0)} – {formatINR(r.predictedHigh, 0)}
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                      {formatINR(r.actualPrice)}
                    </td>
                    <td
                      className={`py-2.5 pl-4 font-semibold ${
                        r.outcome === 'Missed'
                          ? 'text-rose-600 dark:text-rose-400'
                          : r.outcome === 'Directional Hit'
                            ? 'text-teal-700 dark:text-[#48D9E8]'
                            : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {r.outcome}
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular text-[#0A1020] dark:text-[#F5F7FF]">
                      {r.errorPct.toFixed(2)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </PageTransition>
  );
};
