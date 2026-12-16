import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
  getMarketIndices,
  getModelComparison,
  getStockList,
} from '../services/marketService';
import type { PredictionHorizon } from '../types/market';
import { detectModelDisagreement } from '../utils/analytics';
import { formatINR, formatIndexValue } from '../utils/formatters';
import { PageTransition, TabPillGuide } from '../components/motion/MotionPrimitives';
import { ModelComparisonChart } from '../components/charts/DataVisuals';
import {
  AISignalTag,
  DemoDisclosure,
  DirectionIndicator,
  InfoTooltip,
} from '../components/ui/SignalBadges';

const MODEL_STRENGTHS: Record<string, { strength: string; caveat: string }> = {
  'Linear Regression': {
    strength: 'Transparent baseline slope with zero hyperparameter drift.',
    caveat: 'Misses non-linear regime shifts and volatility clustering.',
  },
  'Random Forest': {
    strength: 'Robust against single-feature spikes and noisy volume bursts.',
    caveat: 'Cannot extrapolate cleanly beyond historical price bounds.',
  },
  XGBoost: {
    strength: 'Captures sharp multi-factor technical and breadth interactions.',
    caveat: 'Sensitive to sudden macro policy shocks outside training windows.',
  },
  LSTM: {
    strength: 'Retains multi-week sequential momentum memory across candles.',
    caveat: 'Prone to lag during rapid mean-reverting reversals.',
  },
  GRU: {
    strength: 'Fast recurrent gating balanced for shorter swing transitions.',
    caveat: 'Higher variance when intraday volume drops sharply.',
  },
  Transformer: {
    strength: 'Multi-head attention weighs macro news + volatility regimes jointly.',
    caveat: 'Requires broader context; can overfit thin regime transitions.',
  },
  Ensemble: {
    strength: 'Blends linear, tree, and deep architectures to dampen outliers.',
    caveat: 'Consensus narrows even when underlying regimes diverge sharply.',
  },
};

export const ModelArenaPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const stocks = getStockList();
  const indices = getMarketIndices();

  const initialParam = searchParams.get('symbol') || 'TATAMOTORS';
  const validSet = useMemo(
    () => new Set([...stocks.map((s) => s.symbol), ...indices.map((i) => i.symbol)]),
    [stocks, indices]
  );

  const [symbol, setSymbol] = useState(
    validSet.has(initialParam.toUpperCase())
      ? initialParam.toUpperCase()
      : validSet.has(initialParam)
        ? initialParam
        : 'TATAMOTORS'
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

  const isIndex = useMemo(
    () => indices.some((i) => i.symbol === symbol),
    [indices, symbol]
  );
  const models = useMemo(() => getModelComparison(symbol, horizon), [symbol, horizon]);
  const disagreement = useMemo(() => detectModelDisagreement(models), [models]);

  const fmt = (val: number, decimals = 2) =>
    isIndex ? formatIndexValue(val) : formatINR(val, decimals);

  const toggleModel = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 border-b border-[rgba(11,16,32,0.08)] pb-4 lg:flex-row lg:items-end dark:border-[rgba(155,177,215,0.12)]">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#0A1020] dark:text-[#F5F7FF]">
                Quant Model Arena
              </h1>
              <AISignalTag label="7 Architectures" compact />
            </div>
            <p className="mt-1 text-sm text-[#465570] dark:text-[#A5B1C7]">
              Compare trajectory divergence, illustrative evaluation errors, and regime disagreements across 7 ML/DL architectures.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Select stock or index for model comparison"
              value={symbol}
              onChange={(e) => {
                setSymbol(e.target.value);
                setSearchParams({ symbol: e.target.value });
              }}
              className="h-9 max-w-[230px] rounded-lg border border-[rgba(11,16,32,0.12)] bg-white px-3 text-xs font-medium text-[#0A1020] focus:border-[#3478F6] focus:outline-none dark:border-[rgba(155,177,215,0.15)] dark:bg-[#10182B] dark:text-[#F5F7FF]"
            >
              <optgroup label="Benchmark Indices">
                {indices.map((idx) => (
                  <option key={idx.id} value={idx.symbol}>
                    {idx.symbol} — {idx.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="NSE Equities">
                {stocks.map((s) => (
                  <option key={s.symbol} value={s.symbol}>
                    {s.symbol} — {s.name}
                  </option>
                ))}
              </optgroup>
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
              <h2 className="text-sm font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                {disagreement.hasDisagreement
                  ? 'Model disagreement detected'
                  : 'Models show directional alignment'}
              </h2>
              <p className="mt-0.5 text-xs text-[#465570] dark:text-[#A5B1C7]">
                {disagreement.summary} Dispersion signals heightened sensitivity to regime assumptions.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-4 font-mono-tabular text-xs text-[#0A1020] dark:text-[#F5F7FF]">
            <span>Bull: {disagreement.bullishCount}</span>
            <span>Neut: {disagreement.neutralCount}</span>
            <span>Bear: {disagreement.bearishCount}</span>
            <span>Spread: {disagreement.spreadPct}%</span>
          </div>
        </section>

        {/* Trajectory Comparison Chart + Toggle Pills */}
        <section className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-5 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
          <div className="flex flex-col justify-between gap-3 border-b border-[rgba(11,16,32,0.08)] pb-4 sm:flex-row sm:items-center dark:border-[rgba(155,177,215,0.12)]">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                Projected Trajectory Divergence ({symbol} · {horizon})
              </h2>
              <p className="text-xs text-[#6E7D96] dark:text-[#A5B1C7]">
                Toggle architectures to isolate consensus vs statistical or deep-learning drift.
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
                      ? 'border-[#3478F6]/50 bg-[#3478F6]/12 text-[#3478F6] dark:border-[#4CA5FF]/50 dark:bg-[#4CA5FF]/15 dark:text-[#4CA5FF]'
                      : 'border-[rgba(11,16,32,0.12)] text-[#6E7D96] hover:bg-[#EDF2FA] dark:border-[rgba(155,177,215,0.14)] dark:text-[#A5B1C7] dark:hover:bg-[#131E33]'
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
        <section className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-5 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
              Simulated Evaluation Leaderboard
            </h2>
            <span className="text-xs text-[#6E7D96] dark:text-[#A5B1C7]">
              Illustrative demo evaluation metrics across rolling backtest windows
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[rgba(11,16,32,0.08)] text-[#6E7D96] dark:border-[rgba(155,177,215,0.12)] dark:text-[#697790]">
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
                        text="Mean Absolute Error measures average magnitude of simulated price error."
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
              <tbody className="divide-y divide-[rgba(11,16,32,0.06)] dark:divide-[rgba(155,177,215,0.08)]">
                {models.map((m) => (
                  <tr key={m.modelId} className="hover:bg-[#EDF2FA]/70 dark:hover:bg-[#131E33]">
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                        {m.modelName}
                      </div>
                      <div className="text-[11px] text-[#6E7D96] dark:text-[#697790]">
                        {m.family}
                      </div>
                    </td>
                    <td className="py-3">
                      <DirectionIndicator direction={m.predictedDirection} />
                    </td>
                    <td className="py-3 text-right font-mono-tabular font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                      {fmt(m.centralEstimate)}
                    </td>
                    <td className="py-3 text-right font-mono-tabular text-[#465570] dark:text-[#A5B1C7]">
                      {fmt(m.rangeLow, 0)}–{fmt(m.rangeHigh, 0)}
                    </td>
                    <td className="py-3 text-right font-mono-tabular text-[#465570] dark:text-[#A5B1C7]">
                      {isIndex ? `${m.historicalMae.toFixed(1)} pts` : `₹${m.historicalMae.toFixed(1)}`}
                    </td>
                    <td className="py-3 text-right font-mono-tabular text-[#465570] dark:text-[#A5B1C7]">
                      {isIndex ? `${m.historicalRmse.toFixed(1)} pts` : `₹${m.historicalRmse.toFixed(1)}`}
                    </td>
                    <td className="py-3 text-right font-mono-tabular font-medium text-[#C83D9A] dark:text-[#F16BC8]">
                      {m.directionalAccuracy.toFixed(1)}%
                    </td>
                    <td className="py-3 pl-4 text-[#6E7D96] dark:text-[#A5B1C7]">{m.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Architecture Strengths & Blind Spots Grid */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {models.slice(0, 4).map((m) => {
            const profile = MODEL_STRENGTHS[m.modelName];
            return (
              <div
                key={m.modelId}
                className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-4 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                    {m.modelName}
                  </h3>
                  <span className="text-[10px] font-mono-tabular text-[#3478F6] dark:text-[#4CA5FF]">
                    {m.family}
                  </span>
                </div>
                {profile && (
                  <div className="mt-2.5 space-y-2 text-[11px] leading-relaxed">
                    <p className="text-[#465570] dark:text-[#A5B1C7]">
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        Strength:{' '}
                      </span>
                      {profile.strength}
                    </p>
                    <p className="text-[#465570] dark:text-[#A5B1C7]">
                      <span className="font-semibold text-amber-600 dark:text-amber-400">
                        Caveat:{' '}
                      </span>
                      {profile.caveat}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      </div>
    </PageTransition>
  );
};
