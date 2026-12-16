import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { getRiskAnalysis, getStockList } from '../services/marketService';
import { PageTransition } from '../components/motion/MotionPrimitives';
import {
  CorrelationHeatmap,
  DrawdownChart,
  ReturnDistributionChart,
} from '../components/charts/DataVisuals';
import { DemoDisclosure, InfoTooltip } from '../components/ui/SignalBadges';

export const RiskPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const stocks = getStockList();
  const initialSymbol = searchParams.get('symbol')?.toUpperCase() || 'TATAMOTORS';
  const [symbol, setSymbol] = useState(
    stocks.some((s) => s.symbol === initialSymbol) ? initialSymbol : 'TATAMOTORS'
  );

  const { risk, correlation } = useMemo(() => getRiskAnalysis(symbol), [symbol]);

  const volRatioPct = Math.min(100, Math.round((risk.historicalVolatility / 40) * 100));

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Risk Intelligence
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Historical volatility, tail-loss distributions, drawdown behavior, and cross-asset
              correlation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Select stock for risk intelligence"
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
            <DemoDisclosure compact />
          </div>
        </div>

        {/* Core Risk Metrics */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
          {[
            {
              label: 'Volatility (1Y)',
              value: `${risk.historicalVolatility}%`,
              tip: 'Annualized standard deviation of simulated daily returns.',
            },
            {
              label: 'Max Drawdown',
              value: `${risk.maxDrawdown}%`,
              tip: 'Largest peak-to-trough percentage drop over the trailing simulated window.',
              tone: 'negative',
            },
            {
              label: 'Beta',
              value: risk.beta.toFixed(2),
              tip: 'Sensitivity to broad NIFTY 50 index fluctuations (>1 amplifies market swings).',
            },
            {
              label: 'Daily VaR (95%)',
              value: `-${risk.var95Daily}%`,
              tip: 'Estimated 95% confidence 1-day loss threshold based on historical simulation.',
            },
            {
              label: 'Daily CVaR (95%)',
              value: `-${risk.cvar95Daily}%`,
              tip: 'Expected shortfall: average daily loss within the worst 5% tail events.',
              tone: 'negative',
            },
            {
              label: 'Sharpe Ratio',
              value: risk.sharpeRatio.toFixed(2),
              tip: 'Simulated excess return per unit of total volatility.',
            },
            {
              label: 'Sortino Ratio',
              value: risk.sortinoRatio.toFixed(2),
              tip: 'Excess return per unit of downside deviation only.',
            },
          ].map((m) => (
            <div
              key={m.label}
              className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-white/8 dark:bg-[#12151B]"
            >
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>{m.label}</span>
                <InfoTooltip label={m.label} text={m.tip} />
              </div>
              <div
                className={`mt-1.5 font-mono-tabular text-base font-bold ${
                  m.tone === 'negative'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {m.value}
              </div>
            </div>
          ))}
        </section>

        {/* Volatility Gauge + Risk Interpretation + Risk Contribution */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-white/8 dark:bg-[#12151B]">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Volatility Regime & Interpretation
            </h2>
            <div className="mt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">Realized Annualized Vol</span>
                <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                  {risk.historicalVolatility}%
                </span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                <div
                  style={{ width: `${volRatioPct}%` }}
                  className={`h-full rounded-full ${
                    risk.historicalVolatility > 24
                      ? 'bg-rose-500'
                      : risk.historicalVolatility > 18
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                  }`}
                />
              </div>
              <div className="mt-1.5 flex justify-between text-[10px] text-slate-400 font-mono-tabular">
                <span>0% Low</span>
                <span>20% Moderate</span>
                <span>40%+ Elevated</span>
              </div>
            </div>

            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs leading-relaxed text-slate-700 dark:border-white/8 dark:bg-[#161A22] dark:text-slate-300">
              <div className="mb-1 flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                <ShieldAlert className="h-3.5 w-3.5 text-indigo-500" />
                {risk.marketSensitivity}
              </div>
              {risk.interpretation} Risk metrics describe historical simulated dispersion and are
              not predictions of certain future losses.
            </div>

            <div className="mt-4 space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                Risk Factor Decomposition
              </h3>
              {risk.riskContributions.map((rc) => (
                <div key={rc.factor}>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-300">{rc.factor}</span>
                    <span className="font-mono-tabular text-slate-900 dark:text-white">
                      {rc.sharePercent}%
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                    <div
                      style={{ width: `${rc.sharePercent}%` }}
                      className="h-full rounded-full bg-indigo-500"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Drawdown & Return Distribution */}
          <div className="flex flex-col gap-6 lg:col-span-7">
            <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#12151B]">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Trailing Drawdown Profile ({symbol})
              </h2>
              <div className="mt-3">
                <DrawdownChart data={risk.drawdownSeries} />
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#12151B]">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Simulated Daily Return Distribution
                </h2>
                <span className="text-[11px] text-rose-500">Highlighted: Left-tail days (&lt;-2%)</span>
              </div>
              <ReturnDistributionChart buckets={risk.returnDistribution} />
            </section>
          </div>
        </div>

        {/* Correlation Heatmap */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#12151B]">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Cross-Stock Return Correlation Matrix (Simulated 1Y)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Lower correlation across sectors reduces portfolio concentration risk.
          </p>
          <div className="mt-4">
            <CorrelationHeatmap data={correlation} />
          </div>
        </section>
      </div>
    </PageTransition>
  );
};
