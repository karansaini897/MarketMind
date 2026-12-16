import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, Sparkles } from 'lucide-react';
import { getPredictions, getStockList } from '../services/marketService';
import type { PredictionHorizon } from '../types/market';
import { formatINR, formatSignedPercent } from '../utils/formatters';
import {
  ButtonToProgress,
  PageTransition,
  SkeletonHandoff,
  TabPillGuide,
} from '../components/motion/MotionPrimitives';
import { PredictionFanChart } from '../components/charts/DataVisuals';
import { DemoDisclosure, DirectionIndicator, SignedDeltaText } from '../components/ui/SignalBadges';
import { useApp } from '../context/AppContext';

export const PredictionsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { preferences, pushToast } = useApp();
  const stocks = getStockList();

  const initialSymbol = searchParams.get('symbol')?.toUpperCase() || 'RELIANCE';
  const [symbol, setSymbol] = useState(
    stocks.some((s) => s.symbol === initialSymbol) ? initialSymbol : 'RELIANCE'
  );
  const [horizon, setHorizon] = useState<PredictionHorizon>(preferences.defaultHorizon);
  const [loading, setLoading] = useState(false);
  const [evalCount, setEvalCount] = useState(0);

  const stock = useMemo(
    () => stocks.find((s) => s.symbol === symbol) ?? stocks[0],
    [stocks, symbol]
  );

  const prediction = useMemo(() => getPredictions(symbol, horizon), [symbol, horizon]);

  const expectedDeltaPct =
    ((prediction.centralTarget - prediction.currentPrice) / prediction.currentPrice) * 100;

  const handleSymbolChange = (next: string) => {
    setLoading(true);
    setSymbol(next);
    setSearchParams({ symbol: next });
    setTimeout(() => setLoading(false), 180);
  };

  const handleHorizonChange = (next: PredictionHorizon) => {
    setLoading(true);
    setHorizon(next);
    setTimeout(() => setLoading(false), 160);
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        {/* Header & Controls */}
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              AI Predictions & Reasoning
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Probabilistic forecast intervals, model-attributed factor drivers, and scenario bounds.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 lg:flex-nowrap">
            <select
              aria-label="Select stock for prediction"
              value={symbol}
              onChange={(e) => handleSymbolChange(e.target.value)}
              className="h-9 max-w-[230px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#12151B] dark:text-slate-100"
            >
              {stocks.map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol} — {s.name}
                </option>
              ))}
            </select>

            <TabPillGuide
              ariaLabel="Prediction horizon"
              value={horizon}
              onChange={(v) => handleHorizonChange(v as PredictionHorizon)}
              options={[
                { value: '1D', label: '1D' },
                { value: '1W', label: '1W' },
                { value: '1M', label: '1M' },
                { value: '3M', label: '3M' },
              ]}
            />

            <ButtonToProgress
              label="Run AI Analysis"
              runningLabel="Simulating"
              doneLabel="Analysis Ready"
              icon={<Sparkles className="h-3.5 w-3.5" />}
              onRun={() => {
                setEvalCount((c) => c + 1);
                pushToast({
                  type: 'success',
                  title: `Simulated ${symbol} (${horizon}) inference updated`,
                  description: 'Recomputed technical, regime, and sentiment attributions.',
                });
              }}
            />
          </div>
        </div>

        {/* Prediction Overview Strip */}
        <section className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-3 lg:grid-cols-6 dark:border-white/8 dark:bg-[#12151B]">
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Stock · Current</div>
            <div className="mt-1 font-mono-tabular text-sm font-bold text-slate-900 dark:text-white">
              {stock.symbol} · {formatINR(prediction.currentPrice)}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Predicted Direction</div>
            <div className="mt-1 text-sm">
              <DirectionIndicator direction={prediction.predictedDirection} />
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Central Estimate ({horizon})
            </div>
            <div className="mt-1 flex items-center gap-2 font-mono-tabular text-sm font-bold text-slate-900 dark:text-white">
              <span>{formatINR(prediction.centralTarget)}</span>
              <SignedDeltaText
                value={expectedDeltaPct}
                formatted={formatSignedPercent(expectedDeltaPct)}
                showArrow={false}
              />
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Expected Interval
            </div>
            <div className="mt-1 font-mono-tabular text-sm font-semibold text-slate-800 dark:text-slate-200">
              {formatINR(prediction.expectedLow, 0)} – {formatINR(prediction.expectedHigh, 0)}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Model Confidence
            </div>
            <div className="mt-1 text-sm font-semibold text-indigo-600 dark:text-indigo-400">
              {prediction.confidenceTier} ({prediction.directionalProbability}% dir. agreement)
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Risk · Updated
            </div>
            <div className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              {prediction.riskClass} Risk · Run #{evalCount + 1}
            </div>
          </div>
        </section>

        {/* Chart + Confidence Breakdown */}
        <SkeletonHandoff
          loading={loading}
          skeleton={
            <div className="h-[380px] rounded-xl border border-slate-200 bg-white dark:border-white/8 dark:bg-[#12151B]" />
          }
        >
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8 dark:border-white/8 dark:bg-[#12151B]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-white/8">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Historical Trajectory vs Projected Uncertainty Band
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Solid line shows historical closes; shaded cone illustrates modeled dispersion
                    (not guaranteed outcomes).
                  </p>
                </div>
                <DemoDisclosure compact />
              </div>

              <div className="mt-4">
                <PredictionFanChart series={prediction.series} height={310} />
              </div>
            </section>

            {/* Confidence Visualization */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4 dark:border-white/8 dark:bg-[#12151B]">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Confidence Calibration
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Measures cross-feature signal alignment in simulated data — never a probability of
                profit.
              </p>

              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/8 dark:bg-[#161A22]">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Directional Signal Confidence
                  </span>
                  <span className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
                    {prediction.directionalProbability}%
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-1.5">
                  {(['Low', 'Moderate', 'High'] as const).map((tier) => {
                    const active = prediction.confidenceTier === tier;
                    return (
                      <div
                        key={tier}
                        className={`rounded-md py-1.5 text-center text-[11px] font-medium ${
                          active
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-200/70 text-slate-500 dark:bg-white/8 dark:text-slate-400'
                        }`}
                      >
                        {tier}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Generation Anchor</span>
                  <span className="font-mono-tabular">{prediction.generationDate}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Risk Classification</span>
                  <span className="font-semibold">{prediction.riskClass} Volatility</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Last Updated</span>
                  <span className="font-mono-tabular">{prediction.lastUpdated}</span>
                </div>
              </div>
            </section>
          </div>
        </SkeletonHandoff>

        {/* "Why is the model predicting this?" + Prediction Scenarios */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-white/8 dark:bg-[#12151B]">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Why is the model predicting this?
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Model-attributed feature contributions (associative feature importance, not proven
              causal drivers).
            </p>

            <div className="mt-4 space-y-3.5">
              {prediction.contributions.map((item) => {
                const pos = item.contribution >= 0;
                const widthPct = Math.min(100, Math.abs(item.contribution) * 2.2);
                return (
                  <div
                    key={item.category}
                    className="rounded-lg border border-slate-100 bg-slate-50/60 p-3 dark:border-white/6 dark:bg-[#161A22]"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {item.category} · {item.factor}
                      </span>
                      <span
                        className={`font-mono-tabular font-semibold ${
                          pos
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {pos ? '+' : ''}
                        {item.contribution} weight
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                      <div
                        style={{ width: `${widthPct}%` }}
                        className={`h-full rounded-full ${pos ? 'bg-emerald-500' : 'bg-rose-500'}`}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                      {item.explanation}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-white/8 dark:bg-[#12151B]">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Prediction Scenarios ({horizon})
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Conditional paths under differing simulated macro & volatility assumptions.
            </p>

            <div className="mt-4 space-y-3">
              {prediction.scenarios.map((sc) => (
                <div
                  key={sc.name}
                  className="rounded-xl border border-slate-200 p-4 dark:border-white/8 dark:bg-[#161A22]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {sc.name} Case
                    </span>
                    <div className="flex items-center gap-2 font-mono-tabular text-sm font-bold">
                      <span>{formatINR(sc.targetPrice)}</span>
                      <SignedDeltaText
                        value={sc.changePercent}
                        formatted={formatSignedPercent(sc.changePercent)}
                      />
                    </div>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {sc.probabilityNote}
                  </div>
                  <ul className="mt-2.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {sc.assumptions.map((a) => (
                      <li key={a}>· {a}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Unobtrusive Disclaimer */}
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 dark:border-white/8 dark:bg-[#12151B] dark:text-slate-400">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-500" />
          <span>
            AI-generated forecasts are estimates, not guarantees. Market conditions can change
            rapidly. Demo predictions are simulated.
          </span>
        </div>
      </div>
    </PageTransition>
  );
};
