import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { getModelComparison, getStockList } from '../services/marketService';
import type { PredictionHorizon } from '../types/market';
import { detectModelDisagreement } from '../utils/analytics';
import { formatINR } from '../utils/formatters';
import { PageTransition, TabPillGuide } from '../components/motion/MotionPrimitives';
import { ModelComparisonChart } from '../components/charts/DataVisuals';
import { DemoDisclosure, DirectionIndicator, InfoTooltip } from '../components/ui/SignalBadges';

export const ModelArenaPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const stocks = getStockList();

  const initialSymbol = searchParams.get('symbol')?.toUpperCase() || 'TATAMOTORS';
  const [symbol, setSymbol] = useState(
    stocks.some((s) => s.symbol === initialSymbol) ? initialSymbol : 'TATAMOTORS'
  );
  const [horizon, setHorizon] = useState<PredictionHorizon>('1M');
  const [selectedIds, setSelectedIds] = useState<string[]>([
    'lr',
    'rf',
    'xgb',
    'lstm',
    'gru',
    'transformer',
    'ensemble',
  ]);

  const models = useMemo(
    () => getModelComparison(symbol, horizon),
    [symbol, horizon]
  );
  const disagreement = useMemo(() => detectModelDisagreement(models), [models]);

  const toggleModel = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Model Arena
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Compare forecasts, error metrics, and disagreement across 7 ML/DL architectures
              (illustrative demo results).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Select stock for model comparison"
              value={symbol}
              onChange={(e) => {
                setSymbol(e.target.value);
                setSearchParams({ symbol: e.target.value });
              }}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#12151B] dark:text-slate-100"
            >
              {stocks.map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol} — {s.name}
                </option>
              ))}
            </select>

            <TabPillGuide
              ariaLabel="Model comparison horizon"
              value={horizon}
              onChange={(v) => setHorizon(v as PredictionHorizon)}
              options={[
                { value: '1D', label: '1D' },
                { value: '1W', label: '1W' },
                { value: '1M', label: '1M' },
                { value: '3M', label: '3M' },
              ]}
            />
          </div>
        </div>

        {/* Disagreement Diagnostic Banner */}
        <section
          className={`flex flex-col justify-between gap-4 rounded-xl border p-4 sm:flex-row sm:items-center ${
            disagreement.hasDisagreement
              ? 'border-amber-500/35 bg-amber-500/10'
              : 'border-emerald-500/30 bg-emerald-500/10'
          }`}
        >
          <div className="flex items-start gap-3">
            {disagreement.hasDisagreement ? (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
            )}
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {disagreement.hasDisagreement
                  ? 'Model disagreement detected'
                  : 'Models show directional alignment'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">
                {disagreement.summary} Disagreement indicates elevated uncertainty or sensitivity to
                feature assumptions.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-4 font-mono-tabular text-xs text-slate-800 dark:text-slate-200">
            <span>Bull: {disagreement.bullishCount}</span>
            <span>Neut: {disagreement.neutralCount}</span>
            <span>Bear: {disagreement.bearishCount}</span>
            <span>Spread: {disagreement.spreadPct}%</span>
          </div>
        </section>

        {/* Comparison Chart + Model Toggle Pills */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#12151B]">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center dark:border-white/8">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Projected Trajectory Comparison ({symbol} · {horizon})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Toggle architectures to isolate consensus vs divergence.
              </p>
            </div>
            <DemoDisclosure compact />
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {models.map((m) => {
              const active = selectedIds.includes(m.modelId);
              return (
                <button
                  key={m.modelId}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleModel(m.modelId)}
                  className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-white/10 dark:text-slate-400'
                  }`}
                >
                  {m.modelName}
                </button>
              );
            })}
          </div>

          <div className="mt-4">
            <ModelComparisonChart models={models} selectedIds={selectedIds} />
          </div>
        </section>

        {/* Leaderboard Table */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#12151B]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Simulated Evaluation Leaderboard
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Illustrative demo evaluation metrics across rolling backtest windows
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 text-slate-500 dark:border-white/8 dark:text-slate-400">
                <tr>
                  <th className="pb-2.5 font-medium">Model</th>
                  <th className="pb-2.5 font-medium">Direction</th>
                  <th className="pb-2.5 text-right font-medium">Central Target</th>
                  <th className="pb-2.5 text-right font-medium">Interval</th>
                  <th className="pb-2.5 text-right font-medium">
                    <span className="inline-flex items-center gap-1">
                      Demo MAE
                      <InfoTooltip
                        label="MAE"
                        text="Mean Absolute Error measures average magnitude of simulated price error in INR."
                      />
                    </span>
                  </th>
                  <th className="pb-2.5 text-right font-medium">
                    <span className="inline-flex items-center gap-1">
                      Demo RMSE
                      <InfoTooltip
                        label="RMSE"
                        text="Root Mean Squared Error penalizes large outlier forecast misses more heavily than MAE."
                      />
                    </span>
                  </th>
                  <th className="pb-2.5 text-right font-medium">
                    <span className="inline-flex items-center gap-1">
                      Dir. Accuracy
                      <InfoTooltip
                        label="Directional Accuracy"
                        text="Share of simulated evaluation windows where predicted up/down sign matched realized direction."
                      />
                    </span>
                  </th>
                  <th className="pb-2.5 pl-4 font-medium">Architecture Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {models.map((m) => (
                  <tr key={m.modelId} className="hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {m.modelName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {m.family}
                      </div>
                    </td>
                    <td className="py-3">
                      <DirectionIndicator direction={m.predictedDirection} />
                    </td>
                    <td className="py-3 text-right font-mono-tabular font-semibold text-slate-900 dark:text-white">
                      {formatINR(m.centralEstimate)}
                    </td>
                    <td className="py-3 text-right font-mono-tabular text-slate-600 dark:text-slate-300">
                      {formatINR(m.rangeLow, 0)}–{formatINR(m.rangeHigh, 0)}
                    </td>
                    <td className="py-3 text-right font-mono-tabular text-slate-700 dark:text-slate-300">
                      ₹{m.historicalMae.toFixed(1)}
                    </td>
                    <td className="py-3 text-right font-mono-tabular text-slate-700 dark:text-slate-300">
                      ₹{m.historicalRmse.toFixed(1)}
                    </td>
                    <td className="py-3 text-right font-mono-tabular font-medium text-indigo-600 dark:text-indigo-400">
                      {m.directionalAccuracy.toFixed(1)}%
                    </td>
                    <td className="py-3 pl-4 text-slate-500 dark:text-slate-400">{m.notes}</td>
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
