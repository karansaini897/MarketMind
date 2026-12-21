import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, TrendingDown } from 'lucide-react';
import {
  getCandlesBySymbol,
  getMarketIndices,
  getStockList,
} from '../services/marketService';
import {
  runAllBacktests,
  type QuantStrategyId,
  type StrategyBacktestResult,
} from '../utils/backtest';
import { formatSignedPercent } from '../utils/formatters';
import { PageTransition } from '../components/motion/MotionPrimitives';
import { AISignalTag, SignedDeltaText } from '../components/ui/SignalBadges';

const STRATEGY_COLORS: Record<QuantStrategyId, string> = {
  momentum: '#A78BFA',
  mean_reversion: '#48D9E8',
  vol_regime: '#10B981',
  naive: '#F59E0B',
  buy_hold: '#4CA5FF',
};

const EquityCurveChart: React.FC<{
  results: StrategyBacktestResult[];
  activeIds: QuantStrategyId[];
}> = ({ results, activeIds }) => {
  const visible = results.filter((r) => activeIds.includes(r.id) && r.equityCurve.length > 1);
  if (visible.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-[rgba(11,16,32,0.15)] text-xs text-[#6E7D96] dark:border-[rgba(155,177,215,0.18)] dark:text-[#A5B1C7]">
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
                className="text-slate-200 dark:text-[rgba(155,177,215,0.12)]"
                strokeDasharray="3 3"
              />
              <text
                x={padX - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-[#6E7D96] text-[10px] font-mono-tabular dark:fill-[#697790]"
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
          stroke="#697790"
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
      <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-[#6E7D96] dark:text-[#A5B1C7]">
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
  const [txCostBps, setTxCostBps] = useState(10); // 0.10% per trade side
  const [activeIds, setActiveIds] = useState<QuantStrategyId[]>([
    'momentum',
    'mean_reversion',
    'vol_regime',
    'naive',
    'buy_hold',
  ]);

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
        <div className="flex flex-col justify-between gap-4 border-b border-[rgba(11,16,32,0.08)] pb-4 lg:flex-row lg:items-end dark:border-[rgba(155,177,215,0.12)]">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#0A1020] dark:text-[#F5F7FF]">
                Quant Model Arena
              </h1>
              <AISignalTag label="Walk-Forward Backtest" compact />
            </div>
            <p className="mt-1 text-sm text-[#465570] dark:text-[#A5B1C7]">
              5 transparent rules evaluated strictly with no lookahead bias and configurable transaction costs, benchmarked against Buy & Hold.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Select stock or index for backtest"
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

            <label className="flex items-center gap-2 rounded-lg border border-[rgba(11,16,32,0.12)] bg-white px-3 py-1.5 text-xs dark:border-[rgba(155,177,215,0.15)] dark:bg-[#10182B]">
              <span className="text-[#6E7D96] whitespace-nowrap dark:text-[#A5B1C7]">Tx Cost</span>
              <input
                type="number"
                min={0}
                max={100}
                step={5}
                value={txCostBps}
                onChange={(e) => setTxCostBps(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                className="w-12 bg-transparent text-right font-mono-tabular font-semibold text-[#0A1020] focus:outline-none dark:text-[#F5F7FF]"
              />
              <span className="font-mono-tabular text-[10px] text-[#6E7D96] dark:text-[#697790]">
                bps ({(txCostBps / 100).toFixed(2)}%)
              </span>
            </label>
          </div>
        </div>

        {/* Honest Verdict Banner */}
        <section
          className={`flex flex-col justify-between gap-4 rounded-xl border p-4 sm:flex-row sm:items-center ${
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
              <h2 className="text-sm font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                {winners.length} of 4 active strategies beat Buy & Hold on {symbol}
              </h2>
              <p className="mt-0.5 text-xs text-[#465570] dark:text-[#A5B1C7]">
                Buy & Hold returned {formatSignedPercent(buyHold.totalReturnPct)} with {buyHold.maxDrawdownPct}% max drawdown. After {(txCostBps / 100).toFixed(2)}% per-side cost,{' '}
                {losers.length > 0
                  ? `${losers.map((l) => l.name).join(', ')} trailed passive holding.`
                  : 'all rules outperformed passive holding in this sample.'}
              </p>
            </div>
          </div>
          <span className="shrink-0 font-mono-tabular text-xs text-[#0A1020] dark:text-[#F5F7FF]">
            {candles.length} daily bars
          </span>
        </section>

        {/* Equity Curve Chart */}
        <section className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-5 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
          <div className="flex flex-col justify-between gap-3 border-b border-[rgba(11,16,32,0.08)] pb-4 sm:flex-row sm:items-center dark:border-[rgba(155,177,215,0.12)]">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                Walk-Forward Equity Curve ({symbol}, net of {(txCostBps / 100).toFixed(2)}% costs)
              </h2>
              <p className="text-xs text-[#6E7D96] dark:text-[#A5B1C7]">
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
                      ? 'border-[#3478F6]/50 bg-[#3478F6]/12 text-[#3478F6] dark:border-[#4CA5FF]/50 dark:bg-[#4CA5FF]/15 dark:text-[#4CA5FF]'
                      : 'border-[rgba(11,16,32,0.12)] text-[#6E7D96] hover:bg-[#EDF2FA] dark:border-[rgba(155,177,215,0.14)] dark:text-[#A5B1C7] dark:hover:bg-[#131E33]'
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
        <section className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-5 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
          <h2 className="font-display text-base font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
            Strategy Backtest Metrics
          </h2>
          <p className="mt-0.5 text-xs text-[#6E7D96] dark:text-[#A5B1C7]">
            Historical backtests on a single ticker window do not guarantee future returns.
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-[rgba(11,16,32,0.08)] text-[#6E7D96] dark:border-[rgba(155,177,215,0.12)] dark:text-[#697790]">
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
              <tbody className="divide-y divide-[rgba(11,16,32,0.06)] dark:divide-[rgba(155,177,215,0.08)]">
                {results.map((r) => (
                  <tr key={r.id} className="hover:bg-[#EDF2FA]/70 dark:hover:bg-[#131E33]">
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2 font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: STRATEGY_COLORS[r.id] }}
                        />
                        {r.name}
                      </div>
                      <div className="text-[11px] text-[#6E7D96] dark:text-[#697790]">
                        {r.family}
                      </div>
                    </td>
                    <td className="py-3">
                      <span
                        className={`rounded px-2 py-0.5 font-mono-tabular text-[10px] font-semibold ${
                          r.latestSignal === 'Long'
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                            : 'bg-slate-500/12 text-[#465570] dark:text-[#A5B1C7]'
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
                    <td className="py-3 text-right font-mono-tabular text-[#0A1020] dark:text-[#F5F7FF]">
                      {r.cagrPct.toFixed(1)}%
                    </td>
                    <td className="py-3 text-right font-mono-tabular text-[#0A1020] dark:text-[#F5F7FF]">
                      {r.sharpeRatio.toFixed(2)}
                    </td>
                    <td className="py-3 text-right font-mono-tabular text-rose-600 dark:text-rose-400">
                      -{r.maxDrawdownPct.toFixed(1)}%
                    </td>
                    <td className="py-3 text-right font-mono-tabular text-[#465570] dark:text-[#A5B1C7]">
                      {r.hitRatePct.toFixed(1)}%
                    </td>
                    <td className="py-3 text-right font-mono-tabular text-[#465570] dark:text-[#A5B1C7]">
                      {r.turnoverTrades}
                    </td>
                    <td className="py-3 pl-4 font-medium">
                      {r.id === 'buy_hold' ? (
                        <span className="text-[#6E7D96] dark:text-[#697790]">Baseline</span>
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
                className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-4 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                    Where {r.name} fails
                  </h3>
                  <TrendingDown className="h-3.5 w-3.5 text-rose-500" />
                </div>
                <div className="mt-2 font-mono-tabular text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                  Worst drawdown: -{r.worstDrawdownWindow.drawdownPct.toFixed(1)}%
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#465570] dark:text-[#A5B1C7]">
                  {r.worstDrawdownWindow.note}
                </p>
              </div>
            ))}
        </section>
      </div>
    </PageTransition>
  );
};
