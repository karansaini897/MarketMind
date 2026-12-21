import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Info, TrendingDown } from 'lucide-react';
import {
  getCandlesBySymbol,
  getMarketIndices,
  getStockList,
} from '../services/marketService';
import { useMlArtifacts } from '../hooks/useMlArtifacts';
import {
  ML_MODEL_FAMILIES,
  ML_MODEL_LABELS,
  type MlHorizonKey,
} from '../services/providers/mlProvider';
import {
  runAllBacktests,
  type QuantStrategyId,
  type StrategyBacktestResult,
} from '../utils/backtest';
import { formatSignedPercent } from '../utils/formatters';
import { PageTransition } from '../components/motion/MotionPrimitives';
import { AISignalTag, SignedDeltaText } from '../components/ui/SignalBadges';
import { MlStatusBadge } from '../components/ui/MlStatusBadge';
import { CalibrationPlot } from '../components/charts/CalibrationPlot';

const STRATEGY_COLORS: Record<QuantStrategyId, string> = {
  momentum: '#A78BFA',
  mean_reversion: '#4CC9D6',
  vol_regime: '#10B981',
  naive: '#F59E0B',
  buy_hold: '#60A5FA',
};

const ML_MODEL_COLORS: Record<string, string> = {
  xgboost: '#EC72C5',
  random_forest: '#4CC9D6',
  lstm: '#A78BFA',
};

const EquityCurveChart: React.FC<{
  results: StrategyBacktestResult[];
  activeIds: QuantStrategyId[];
}> = ({ results, activeIds }) => {
  const visible = results.filter((r) => activeIds.includes(r.id) && r.equityCurve.length > 1);
  if (visible.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-md border border-dashed border-[rgba(28,25,21,0.15)] text-xs text-[#635B50] dark:border-[rgba(244,239,229,0.18)] dark:text-[#C6BEB0]">
        Toggle at least one strategy above to display its walk-forward equity curve.
      </div>
    );
  }

  const allVals = visible.flatMap((r) => r.equityCurve.map((p) => p.equity));
  const minVal = Math.min(...allVals, 95);
  const maxVal = Math.max(...allVals, 105);
  const span = Math.max(1, maxVal - minVal);
  const width = 760;
  const height = 250;
  const padX = 44;
  const padY = 20;
  const plotW = width - padX - 16;
  const plotH = height - padY * 2;
  const maxLen = Math.max(...visible.map((r) => r.equityCurve.length));

  const toX = (i: number) => padX + (i / Math.max(1, maxLen - 1)) * plotW;
  const toY = (v: number) => padY + (1 - (v - minVal) / span) * plotH;

  const yTicks = [minVal, minVal + span * 0.5, maxVal];
  const baseLineY = toY(100);

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-64 w-full min-w-[520px]"
        role="img"
        aria-label="Walk-forward equity curve comparison starting at 100"
      >
        {yTicks.map((tick) => {
          const y = toY(tick);
          return (
            <g key={tick}>
              <line
                x1={padX}
                x2={width - 16}
                y1={y}
                y2={y}
                stroke="currentColor"
                className="text-slate-200 dark:text-[rgba(244,239,229,0.12)]"
                strokeDasharray="3 3"
              />
              <text
                x={padX - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-[#635B50] text-[10px] font-mono-tabular dark:fill-[#9D9587]"
              >
                {tick.toFixed(0)}
              </text>
            </g>
          );
        })}

        <line
          x1={padX}
          x2={width - 16}
          y1={baseLineY}
          y2={baseLineY}
          stroke="#9D9587"
          strokeOpacity="0.45"
          strokeWidth="1"
        />

        {visible.map((res) => {
          const d = res.equityCurve
            .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(p.equity).toFixed(1)}`)
            .join(' ');
          return (
            <path
              key={res.id}
              d={d}
              fill="none"
              stroke={STRATEGY_COLORS[res.id]}
              strokeWidth={res.id === 'buy_hold' ? 2.4 : 1.9}
              strokeDasharray={res.id === 'naive' ? '4 3' : undefined}
              strokeOpacity={res.id === 'buy_hold' ? 0.95 : 0.9}
            />
          );
        })}
      </svg>
      <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
        {visible.map((res) => (
          <span key={res.id} className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: STRATEGY_COLORS[res.id] }}
            />
            <span>{res.name}</span>
          </span>
        ))}
        <span className="ml-auto font-mono-tabular text-[10px]">Indexed to 100 at start</span>
      </div>
    </div>
  );
};

export const ModelArenaPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const stocks = getStockList();
  const indices = getMarketIndices();

  const initialParam = searchParams.get('symbol') || 'RELIANCE';
  const validSet = useMemo(
    () => new Set([...stocks.map((s) => s.symbol), ...indices.map((i) => i.symbol)]),
    [stocks, indices]
  );

  const [symbol, setSymbol] = useState(
    validSet.has(initialParam.toUpperCase())
      ? initialParam.toUpperCase()
      : validSet.has(initialParam)
        ? initialParam
        : 'RELIANCE'
  );
  const mlState = useMlArtifacts();
  const [mlHorizon, setMlHorizon] = useState<MlHorizonKey>('5D');
  const [txCostBps, setTxCostBps] = useState(10); // 0.10% per trade side
  const [activeIds, setActiveIds] = useState<QuantStrategyId[]>([
    'momentum',
    'mean_reversion',
    'vol_regime',
    'naive',
    'buy_hold',
  ]);

  const mlModelsPresent = useMemo(() => {
    if (!mlState.metrics) return [];
    return Object.keys(mlState.metrics.perModel).filter((k) =>
      Boolean(mlState.metrics?.perModel[k]?.[mlHorizon])
    );
  }, [mlState.metrics, mlHorizon]);

  const mlAvailableHorizons = useMemo<MlHorizonKey[]>(() => {
    if (!mlState.metrics) return ['1D', '5D', '21D'];
    const set = new Set<string>();
    for (const hMap of Object.values(mlState.metrics.perModel)) {
      for (const h of Object.keys(hMap)) set.add(h);
    }
    const ordered: MlHorizonKey[] = ['1D', '5D', '21D'].filter((h) => set.has(h)) as MlHorizonKey[];
    return ordered.length > 0 ? ordered : ['5D'];
  }, [mlState.metrics]);

  const calibrationSeries = useMemo(() => {
    if (!mlState.metrics) return [];
    return mlModelsPresent.map((mKey) => ({
      key: mKey,
      label: ML_MODEL_LABELS[mKey] ?? mKey,
      color: ML_MODEL_COLORS[mKey] ?? '#EC72C5',
      bins: mlState.metrics!.perModel[mKey][mlHorizon].calibration,
    }));
  }, [mlState.metrics, mlModelsPresent, mlHorizon]);

  const mlBaselines = mlState.metrics?.baselines?.[mlHorizon] ?? null;

  const candles = useMemo(() => {
    const idx = indices.find((i) => i.symbol === symbol);
    if (idx) return idx.candles;
    return getCandlesBySymbol(symbol);
  }, [indices, symbol]);

  const results = useMemo(
    () => runAllBacktests(candles, { txCostBps }),
    [candles, txCostBps]
  );

  const buyHold = results.find((r) => r.id === 'buy_hold')!;
  const winners = results.filter((r) => r.id !== 'buy_hold' && r.beatsBuyHold);
  const losers = results.filter((r) => r.id !== 'buy_hold' && !r.beatsBuyHold);

  const toggleStrategy = (id: QuantStrategyId) => {
    setActiveIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 border-b border-[rgba(28,25,21,0.08)] pb-4 lg:flex-row lg:items-end dark:border-[rgba(244,239,229,0.12)]">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#1C1915] dark:text-[#F4EFE5]">
                Quant Model Arena
              </h1>
              <AISignalTag label="ML vs Rule Baselines" compact />
              <MlStatusBadge
                status={mlState.status}
                trainedAt={mlState.trainedAt}
                ageDays={mlState.ageDays}
              />
            </div>
            <p className="mt-1 text-sm text-[#474139] dark:text-[#C6BEB0]">
              Trained ML classifiers (test window only, with calibration curves) displayed strictly alongside five transparent rule baselines.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 lg:shrink-0 lg:flex-nowrap">
            <select
              aria-label="Select stock or index for backtest"
              value={symbol}
              onChange={(e) => {
                setSymbol(e.target.value);
                setSearchParams({ symbol: e.target.value });
              }}
              className="h-9 max-w-[230px] rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] px-3 text-xs font-medium text-[#1C1915] focus:border-[#2563EB] focus:outline-none dark:border-[rgba(244,239,229,0.15)] dark:bg-[#201E1A] dark:text-[#F4EFE5]"
            >
              <optgroup label="Benchmark Indices">
                {indices.map((idx) => (
                  <option key={idx.id} value={idx.symbol}>
                    {idx.symbol} ({idx.name})
                  </option>
                ))}
              </optgroup>
              <optgroup label="NSE Equities">
                {stocks.map((s) => (
                  <option key={s.symbol} value={s.symbol}>
                    {s.symbol} ({s.name})
                  </option>
                ))}
              </optgroup>
            </select>

            <label className="flex items-center gap-2 rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] px-3 py-1.5 text-xs dark:border-[rgba(244,239,229,0.15)] dark:bg-[#201E1A]">
              <span className="text-[#635B50] whitespace-nowrap dark:text-[#C6BEB0]">Tx Cost</span>
              <input
                type="number"
                min={0}
                max={100}
                step={5}
                value={txCostBps}
                onChange={(e) => setTxCostBps(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                className="w-12 bg-transparent text-right font-mono-tabular font-semibold text-[#1C1915] focus:outline-none dark:text-[#F4EFE5]"
              />
              <span className="font-mono-tabular text-[10px] text-[#635B50] dark:text-[#9D9587]">
                bps ({(txCostBps / 100).toFixed(2)}%)
              </span>
            </label>
          </div>
        </div>

        {/* SECTION A: TRAINED ML MODELS (OUT-OF-SAMPLE TEST WINDOW) */}
        <section className="space-y-4 rounded-md border border-[#EC72C5]/25 bg-[#FCFBF7] p-5 dark:border-[#EC72C5]/25 dark:bg-[#201E1A]">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[rgba(28,25,21,0.08)] pb-3 dark:border-[rgba(244,239,229,0.12)]">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-[#EC72C5]/15 px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-[#A91E73] uppercase dark:text-[#EC72C5]">
                  Trained ML Models
                </span>
                <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                  Out-of-Sample Test Window Evaluation
                </h2>
              </div>
              {mlState.metrics ? (
                <p className="mt-1 text-xs text-[#635B50] dark:text-[#C6BEB0]">
                  Version {mlState.metrics.modelVersion} · Trained{' '}
                  {new Date(mlState.metrics.trainedAt).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}{' '}
                  · Data window {mlState.metrics.dataWindow.start} to {mlState.metrics.dataWindow.end} (
                  {mlState.metrics.dataWindow.symbolsTrained} NSE tickers, test{' '}
                  {mlState.metrics.splits.test.start} to {mlState.metrics.splits.test.end})
                </p>
              ) : (
                <p className="mt-1 text-xs text-[#635B50] dark:text-[#C6BEB0]">
                  Static artifacts are loaded from /models/metrics.json and /models/predictions.json (no synthetic ML metrics are ever generated in-app).
                </p>
              )}
            </div>

            {mlState.metrics && (
              <div className="flex items-center gap-1 rounded-lg border border-[rgba(28,25,21,0.1)] bg-[#EFECE3] p-1 dark:border-[rgba(244,239,229,0.14)] dark:bg-[#1A1815]">
                {mlAvailableHorizons.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setMlHorizon(h)}
                    className={`cursor-pointer rounded px-2.5 py-1 font-mono-tabular text-[11px] font-semibold transition-colors ${
                      mlHorizon === h
                        ? 'bg-[#EC72C5] text-[#1C1915]'
                        : 'text-[#635B50] hover:text-[#1C1915] dark:text-[#C6BEB0] dark:hover:text-[#F4EFE5]'
                    }`}
                  >
                    {h}
                  </button>
                ))}
              </div>
            )}
          </div>

          {!mlState.metrics ? (
            <div className="flex flex-col gap-3 rounded-md border border-dashed border-amber-500/40 bg-amber-500/10 p-5 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between dark:text-amber-200">
              <div className="flex items-start gap-2.5">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <div>
                  <div className="font-semibold">
                    {mlState.status === 'invalid' ? 'ML artifacts invalid' : 'ML artifacts not loaded'}
                  </div>
                  <p className="mt-0.5 leading-relaxed opacity-90">
                    Run <code className="rounded bg-black/10 px-1 py-0.5 font-mono-tabular">ml/train.ipynb</code> in Google Colab,
                    copy the generated <code className="rounded bg-black/10 px-1 py-0.5 font-mono-tabular">metrics.json</code> and{' '}
                    <code className="rounded bg-black/10 px-1 py-0.5 font-mono-tabular">predictions.json</code> into{' '}
                    <code className="rounded bg-black/10 px-1 py-0.5 font-mono-tabular">public/models/</code>, and commit them. See{' '}
                    <code className="rounded bg-black/10 px-1 py-0.5 font-mono-tabular">ml/README.md</code>. Only the five rule baselines below are active right now.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Trained Model Cards */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {mlModelsPresent.map((mKey) => {
                  const m = mlState.metrics!.perModel[mKey][mlHorizon];
                  const beatsBase = mlState.metrics!.beatsBaseline?.[mKey]?.[mlHorizon] ?? false;
                  const beatsBH = m.backtest.cagrPct > m.backtest.buyHoldCagrPct;
                  return (
                    <article
                      key={mKey}
                      className="rounded-md border border-[rgba(28,25,21,0.1)] bg-[#EFECE3] p-4 dark:border-[rgba(244,239,229,0.14)] dark:bg-[#1A1815]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: ML_MODEL_COLORS[mKey] ?? '#EC72C5' }}
                            />
                            <h3 className="font-display text-sm font-bold text-[#1C1915] dark:text-[#F4EFE5]">
                              {ML_MODEL_LABELS[mKey] ?? mKey}
                            </h3>
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#635B50] dark:text-[#9D9587]">
                            {ML_MODEL_FAMILIES[mKey] ?? 'Trained Classifier'} · {mlHorizon} test (n={m.sampleCount})
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-3 gap-2 font-mono-tabular text-[11px]">
                        <div className="rounded bg-[#FCFBF7] p-2 dark:bg-[#201E1A]">
                          <div className="text-[10px] text-[#635B50] dark:text-[#9D9587]">Acc / Bal</div>
                          <div className="font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                            {(m.accuracy * 100).toFixed(1)}% / {(m.balancedAccuracy * 100).toFixed(1)}%
                          </div>
                        </div>
                        <div className="rounded bg-[#FCFBF7] p-2 dark:bg-[#201E1A]">
                          <div className="text-[10px] text-[#635B50] dark:text-[#9D9587]">AUC / Brier</div>
                          <div className="font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                            {m.rocAuc.toFixed(3)} / {m.brierScore.toFixed(3)}
                          </div>
                        </div>
                        <div className="rounded bg-[#FCFBF7] p-2 dark:bg-[#201E1A]">
                          <div className="text-[10px] text-[#635B50] dark:text-[#9D9587]">Prec / Rec</div>
                          <div className="font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                            {(m.precision * 100).toFixed(0)}% / {(m.recall * 100).toFixed(0)}%
                          </div>
                        </div>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular text-[#474139] dark:text-[#C6BEB0]">
                        <span>CAGR {m.backtest.cagrPct.toFixed(1)}% (B&H {m.backtest.buyHoldCagrPct.toFixed(1)}%)</span>
                        <span>Sharpe {m.backtest.sharpe.toFixed(2)} · DD -{m.backtest.maxDrawdownPct.toFixed(1)}%</span>
                      </div>

                      <div className="mt-3 space-y-1 border-t border-[rgba(28,25,21,0.08)] pt-2.5 text-[11px] dark:border-[rgba(244,239,229,0.12)]">
                        {!beatsBase ? (
                          <div className="flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-300">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            Does not beat the simple baseline out of sample.
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            Beats naive baseline accuracy and Brier score.
                          </div>
                        )}
                        {!beatsBH ? (
                          <div className="flex items-center gap-1.5 font-medium text-rose-700 dark:text-rose-400">
                            <TrendingDown className="h-3.5 w-3.5 shrink-0" />
                            Does not beat Buy & Hold after 0.1% cost.
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            Beats Buy & Hold CAGR after 0.1% cost.
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Calibration Plot + Naive Baseline Comparison */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#EFECE3] p-4 lg:col-span-7 dark:border-[rgba(244,239,229,0.12)] dark:bg-[#1A1815]">
                  <h3 className="text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                    10-Bin Calibration Curve ({mlHorizon} Test Window)
                  </h3>
                  <p className="mt-0.5 text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
                    Well-calibrated classifiers hug the diagonal line. Outputs are directional probabilities, never price targets.
                  </p>
                  <div className="mt-3">
                    <CalibrationPlot series={calibrationSeries} />
                  </div>
                </div>

                <div className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#EFECE3] p-4 lg:col-span-5 dark:border-[rgba(244,239,229,0.12)] dark:bg-[#1A1815]">
                  <h3 className="text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                    Naive Controls ({mlHorizon} Test Window)
                  </h3>
                  <p className="mt-0.5 text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
                    Simple controls trained models must exceed to prove real edge.
                  </p>
                  <div className="mt-3 space-y-2 text-xs">
                    {mlBaselines &&
                      Object.entries(mlBaselines).map(([bKey, bm]) => (
                        <div
                          key={bKey}
                          className="rounded-lg border border-[rgba(28,25,21,0.08)] bg-[#FCFBF7] p-3 dark:border-[rgba(244,239,229,0.1)] dark:bg-[#201E1A]"
                        >
                          <div className="font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                            {ML_MODEL_LABELS[bKey] ?? bKey}
                          </div>
                          <div className="mt-1 grid grid-cols-3 gap-2 font-mono-tabular text-[11px] text-[#474139] dark:text-[#C6BEB0]">
                            <span>Acc {(bm.accuracy * 100).toFixed(1)}%</span>
                            <span>Brier {bm.brierScore.toFixed(3)}</span>
                            <span>CAGR {bm.backtest.cagrPct.toFixed(1)}%</span>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* SECTION B: 5 TRANSPARENT RULE BASELINES (WALK-FORWARD SINGLE TICKER) */}
        <div className="flex flex-wrap items-center gap-2 pt-2">
          <span className="rounded bg-[#2563EB]/12 px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-[#1D5AD1] uppercase dark:text-[#60A5FA]">
            Rule Baselines
          </span>
          <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
            5 Transparent Non-ML Rules on {symbol}
          </h2>
        </div>

        {/* Honest Verdict Banner */}
        <section
          className={`flex flex-col justify-between gap-4 rounded-md border p-4 sm:flex-row sm:items-center ${
            losers.length >= 3
              ? 'border-amber-500/35 bg-amber-500/10'
              : 'border-emerald-500/30 bg-emerald-500/10'
          }`}
        >
          <div className="flex items-start gap-3">
            {losers.length >= 3 ? (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
            )}
            <div>
              <h2 className="text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                {winners.length} of 4 active strategies beat Buy & Hold on {symbol}
              </h2>
              <p className="mt-0.5 text-xs text-[#474139] dark:text-[#C6BEB0]">
                Buy & Hold returned {formatSignedPercent(buyHold.totalReturnPct)} with {buyHold.maxDrawdownPct}% max drawdown. After {(txCostBps / 100).toFixed(2)}% per-side cost,{' '}
                {losers.length > 0
                  ? `${losers.map((l) => l.name).join(', ')} trailed passive holding.`
                  : 'all rules outperformed passive holding in this sample.'}
              </p>
            </div>
          </div>
          <span className="shrink-0 font-mono-tabular text-xs text-[#1C1915] dark:text-[#F4EFE5]">
            {candles.length} daily bars
          </span>
        </section>

        {/* Equity Curve Chart */}
        <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
          <div className="flex flex-col justify-between gap-3 border-b border-[rgba(28,25,21,0.08)] pb-4 sm:flex-row sm:items-center dark:border-[rgba(244,239,229,0.12)]">
            <div>
              <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                Walk-Forward Equity Curve ({symbol}, net of {(txCostBps / 100).toFixed(2)}% costs)
              </h2>
              <p className="text-xs text-[#635B50] dark:text-[#C6BEB0]">
                Signals computed at close of day t-1 apply strictly to return from t-1 to t (no lookahead).
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {results.map((r) => {
              const active = activeIds.includes(r.id);
              return (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleStrategy(r.id)}
                  className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[#2563EB]/50 bg-[#2563EB]/12 text-[#2563EB] dark:border-[#60A5FA]/50 dark:bg-[#60A5FA]/15 dark:text-[#60A5FA]'
                      : 'border-[rgba(28,25,21,0.12)] text-[#635B50] hover:bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.14)] dark:text-[#C6BEB0] dark:hover:bg-[#282520]'
                  }`}
                >
                  {r.name}
                </button>
              );
            })}
          </div>

          <div className="mt-4">
            <EquityCurveChart results={results} activeIds={activeIds} />
          </div>
        </section>

        {/* Honest Comparison Table */}
        <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
          <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
            Strategy Backtest Metrics
          </h2>
          <p className="mt-0.5 text-xs text-[#635B50] dark:text-[#C6BEB0]">
            Historical backtests on a single ticker window do not guarantee future returns.
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-[rgba(28,25,21,0.08)] text-[#635B50] dark:border-[rgba(244,239,229,0.12)] dark:text-[#9D9587]">
                <tr>
                  <th className="pb-2.5 font-medium">Strategy</th>
                  <th className="pb-2.5 font-medium">Signal Now</th>
                  <th className="pb-2.5 text-right font-medium">Total Ret</th>
                  <th className="pb-2.5 text-right font-medium">CAGR</th>
                  <th className="pb-2.5 text-right font-medium">Sharpe</th>
                  <th className="pb-2.5 text-right font-medium">Max DD</th>
                  <th className="pb-2.5 text-right font-medium">Hit Rate</th>
                  <th className="pb-2.5 text-right font-medium">Trades</th>
                  <th className="pb-2.5 pl-4 font-medium">vs Buy & Hold</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(28,25,21,0.06)] dark:divide-[rgba(244,239,229,0.08)]">
                {results.map((r) => (
                  <tr key={r.id} className="hover:bg-[#EBE6DA]/70 dark:hover:bg-[#282520]">
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2 font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: STRATEGY_COLORS[r.id] }}
                        />
                        {r.name}
                      </div>
                      <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">
                        {r.family}
                      </div>
                    </td>
                    <td className="py-3">
                      <span
                        className={`rounded px-2 py-0.5 font-mono-tabular text-[10px] font-semibold ${
                          r.latestSignal === 'Long'
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                            : 'bg-[#F6F3EC]0/12 text-[#474139] dark:text-[#C6BEB0]'
                        }`}
                      >
                        {r.latestSignal}
                      </span>
                    </td>
                    <td className="py-3 text-right font-mono-tabular">
                      <SignedDeltaText
                        value={r.totalReturnPct}
                        formatted={formatSignedPercent(r.totalReturnPct)}
                        showArrow={false}
                      />
                    </td>
                    <td className="py-3 text-right font-mono-tabular text-[#1C1915] dark:text-[#F4EFE5]">
                      {r.cagrPct.toFixed(1)}%
                    </td>
                    <td className="py-3 text-right font-mono-tabular text-[#1C1915] dark:text-[#F4EFE5]">
                      {r.sharpeRatio.toFixed(2)}
                    </td>
                    <td className="py-3 text-right font-mono-tabular text-rose-600 dark:text-rose-400">
                      -{r.maxDrawdownPct.toFixed(1)}%
                    </td>
                    <td className="py-3 text-right font-mono-tabular text-[#474139] dark:text-[#C6BEB0]">
                      {r.hitRatePct.toFixed(1)}%
                    </td>
                    <td className="py-3 text-right font-mono-tabular text-[#474139] dark:text-[#C6BEB0]">
                      {r.turnoverTrades}
                    </td>
                    <td className="py-3 pl-4 font-medium">
                      {r.id === 'buy_hold' ? (
                        <span className="text-[#635B50] dark:text-[#9D9587]">Baseline</span>
                      ) : r.beatsBuyHold ? (
                        <span className="text-emerald-600 dark:text-emerald-400">Outperformed</span>
                      ) : (
                        <span className="text-rose-600 dark:text-rose-400">Trailed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Where this model fails annotations */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {results
            .filter((r) => r.id !== 'buy_hold')
            .map((r) => (
              <div
                key={r.id}
                className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-4 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                    Where {r.name} fails
                  </h3>
                  <TrendingDown className="h-3.5 w-3.5 text-rose-500" />
                </div>
                <div className="mt-2 font-mono-tabular text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                  Worst drawdown: -{r.worstDrawdownWindow.drawdownPct.toFixed(1)}%
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#474139] dark:text-[#C6BEB0]">
                  {r.worstDrawdownWindow.note}
                </p>
              </div>
            ))}
        </section>
      </div>
    </PageTransition>
  );
};
