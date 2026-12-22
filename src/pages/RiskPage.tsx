import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  getPortfolioRiskAnalysis,
  getRiskAnalysis,
  getStockList,
} from '../services/marketService';
import { PageTransition, TabPillGuide } from '../components/motion/MotionPrimitives';
import {
  CorrelationHeatmap,
  DrawdownChart,
  ReturnDistributionChart,
} from '../components/charts/DataVisuals';
import { AISignalTag, DemoDisclosure, InfoTooltip } from '../components/ui/SignalBadges';

export const RiskPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { portfolios, activePortfolioId } = useApp();
  const stocks = getStockList();

  const activePortfolio =
    portfolios.find((p) => p.id === activePortfolioId) ?? portfolios[0];

  const initialSymbol = searchParams.get('symbol')?.toUpperCase() || 'TATAMOTORS';
  const [mode, setMode] = useState<'stock' | 'portfolio'>('stock');
  const [symbol, setSymbol] = useState(
    stocks.some((s) => s.symbol === initialSymbol) ? initialSymbol : 'TATAMOTORS'
  );

  const stockAnalysis = useMemo(() => getRiskAnalysis(symbol), [symbol]);
  const portfolioAnalysis = useMemo(
    () => getPortfolioRiskAnalysis(activePortfolio),
    [activePortfolio]
  );

  const risk = mode === 'portfolio' ? portfolioAnalysis.risk : stockAnalysis.risk;
  const correlation = stockAnalysis.correlation;
  const isRiskUnavailable = risk.marketSensitivity === 'Insufficient historical data';

  const alerts = useMemo(() => {
    if (mode === 'portfolio') return portfolioAnalysis.alerts;
    if (isRiskUnavailable) {
      return [
        {
          id: 'stk-unavailable',
          asset: risk.symbol,
          severity: 'Low' as 'High' | 'Moderate' | 'Low',
          whatChanged: `Historical risk data is unavailable for ${risk.symbol}.`,
          whyItMatters:
            'At least 5 historical price sessions are required to compute volatility, drawdown, VaR/CVaR, beta, and risk-adjusted ratios.',
          evidence: 'Status: Unavailable',
        },
      ];
    }
    const stockAlerts = [
      {
        id: 'stk-vol',
        asset: risk.symbol,
        severity: (risk.historicalVolatility > 24 ? 'High' : 'Moderate') as 'High' | 'Moderate' | 'Low',
        whatChanged: `${risk.symbol} trailing annualized volatility stands at ${risk.historicalVolatility}% with ${risk.maxDrawdown}% max drawdown.`,
        whyItMatters:
          'Wider volatility widens short-term forecast error bands and deepens tail-loss sensitivity.',
        evidence: `1D 95% VaR: -${risk.var95Daily}% · CVaR: -${risk.cvar95Daily}%`,
      },
      {
        id: 'stk-beta',
        asset: `${risk.symbol} vs NIFTY`,
        severity: (risk.beta > 1.15 ? 'Moderate' : 'Low') as 'High' | 'Moderate' | 'Low',
        whatChanged: `Market beta measured at ${risk.beta.toFixed(2)} (${risk.marketSensitivity}).`,
        whyItMatters:
          'Beta > 1.0 amplifies broad market sell-offs while beta < 1.0 dampens index shocks.',
        evidence: `Sharpe ${risk.sharpeRatio.toFixed(2)} · Sortino ${risk.sortinoRatio.toFixed(2)}`,
      },
    ];
    return stockAlerts;
  }, [isRiskUnavailable, mode, portfolioAnalysis.alerts, risk]);

  const volRatioPct = isRiskUnavailable
    ? 0
    : Math.min(100, Math.round((risk.historicalVolatility / 40) * 100));

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 border-b border-[rgba(28,25,21,0.08)] pb-4 lg:flex-row lg:items-end dark:border-[rgba(244,239,229,0.12)]">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#1C1915] dark:text-[#F4EFE5]">
                Risk Intelligence Workstation
              </h1>
              <AISignalTag label="Tail & Drawdown" compact />
            </div>
            <p className="mt-1 text-sm text-[#474139] dark:text-[#C6BEB0]">
              Inspect trailing volatility, drawdown curves, VaR/CVaR tail exposure, and contextual risk alerts for any stock or your active portfolio.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <TabPillGuide
              ariaLabel="Risk inspection scope"
              value={mode}
              onChange={(v) => setMode(v as 'stock' | 'portfolio')}
              options={[
                { value: 'stock', label: 'Single Stock' },
                { value: 'portfolio', label: `Portfolio (${activePortfolio.name})` },
              ]}
            />

            {mode === 'stock' && (
              <select
                aria-label="Select stock for risk intelligence"
                value={symbol}
                onChange={(e) => {
                  setSymbol(e.target.value);
                  setSearchParams({ symbol: e.target.value });
                }}
                className="h-9 rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] px-3 text-xs font-medium text-[#1C1915] focus:border-[#2563EB] focus:outline-none dark:border-[rgba(244,239,229,0.15)] dark:bg-[#201E1A] dark:text-[#F4EFE5]"
              >
                {stocks.map((s) => (
                  <option key={s.symbol} value={s.symbol}>
                    {s.symbol} · {s.name}
                  </option>
                ))}
              </select>
            )}
            <DemoDisclosure compact />
          </div>
        </div>

        {/* Core Risk Metrics Strip */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
          {[
            {
              label: 'Volatility (1Y)',
              value: isRiskUnavailable ? 'Unavailable' : `${risk.historicalVolatility}%`,
              tip: 'Annualized standard deviation of simulated daily returns.',
            },
            {
              label: 'Max Drawdown',
              value: isRiskUnavailable ? 'Unavailable' : `${risk.maxDrawdown}%`,
              tip: 'Largest peak-to-trough percentage drop over the trailing simulated window.',
              tone: isRiskUnavailable ? undefined : 'negative',
            },
            {
              label: 'Beta',
              value: isRiskUnavailable ? 'Unavailable' : risk.beta.toFixed(2),
              tip: 'Sensitivity to broad NIFTY 50 index fluctuations (>1 amplifies market swings).',
            },
            {
              label: 'Daily VaR (95%)',
              value: isRiskUnavailable ? 'Unavailable' : `-${risk.var95Daily}%`,
              tip: 'Estimated 95% confidence 1-day loss threshold based on historical simulation.',
            },
            {
              label: 'Daily CVaR (95%)',
              value: isRiskUnavailable ? 'Unavailable' : `-${risk.cvar95Daily}%`,
              tip: 'Expected shortfall: average daily loss within the worst 5% tail events.',
              tone: isRiskUnavailable ? undefined : 'negative',
            },
            {
              label: 'Sharpe Ratio',
              value: isRiskUnavailable ? 'Unavailable' : risk.sharpeRatio.toFixed(2),
              tip: 'Simulated excess return per unit of total volatility.',
            },
            {
              label: 'Sortino Ratio',
              value: isRiskUnavailable ? 'Unavailable' : risk.sortinoRatio.toFixed(2),
              tip: 'Excess return per unit of downside deviation only.',
            },
          ].map((m) => (
            <div
              key={m.label}
              className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-3.5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]"
            >
              <div className="flex items-center justify-between text-[11px] text-[#635B50] dark:text-[#9D9587]">
                <span>{m.label}</span>
                <InfoTooltip label={m.label} text={m.tip} />
              </div>
              <div
                className={`mt-1.5 font-mono-tabular text-base font-bold ${
                  m.tone === 'negative'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-[#1C1915] dark:text-[#F4EFE5]'
                }`}
              >
                {m.value}
              </div>
            </div>
          ))}
        </section>

        {/* Contextual Risk Alerts */}
        <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
              Contextual Risk Alerts ({risk.symbol})
            </h2>
            <span className="text-[11px] text-[#635B50] dark:text-[#9D9587]">
              Evidence-based flags (descriptive, not stop-loss triggers)
            </span>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {alerts.map((al) => (
              <div
                key={al.id}
                className="rounded-md border border-[rgba(28,25,21,0.08)] bg-[#EBE6DA]/60 p-4 dark:border-[rgba(244,239,229,0.12)] dark:bg-[#282520]"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                    <AlertTriangle
                      className={`h-3.5 w-3.5 ${
                        al.severity === 'High'
                          ? 'text-rose-500'
                          : al.severity === 'Moderate'
                            ? 'text-amber-500'
                            : 'text-[#4CC9D6]'
                      }`}
                    />
                    {al.asset}
                  </span>
                  <span
                    className={`font-mono-tabular text-[11px] font-semibold ${
                      al.severity === 'High'
                        ? 'text-rose-600 dark:text-rose-400'
                        : al.severity === 'Moderate'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-[#0E90A0] dark:text-[#4CC9D6]'
                    }`}
                  >
                    {al.severity} Risk
                  </span>
                </div>
                <p className="mt-1.5 text-xs font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                  {al.whatChanged}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-[#474139] dark:text-[#C6BEB0]">
                  {al.whyItMatters}
                </p>
                <div className="mt-2 border-t border-[rgba(28,25,21,0.07)] pt-2 font-mono-tabular text-[10px] text-[#635B50] dark:border-[rgba(244,239,229,0.1)] dark:text-[#9D9587]">
                  {al.evidence}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Volatility Regime + Drawdown & Return Distribution */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 lg:col-span-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
              Volatility Regime & Decomposition
            </h2>
            <div className="mt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#635B50] dark:text-[#C6BEB0]">Realized Annualized Vol</span>
                <span className="font-mono-tabular font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                  {isRiskUnavailable ? 'Unavailable' : `${risk.historicalVolatility}%`}
                </span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#EBE6DA] dark:bg-[#1A1815]">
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
              <div className="mt-1.5 flex justify-between font-mono-tabular text-[10px] text-[#635B50] dark:text-[#9D9587]">
                <span>0% Low</span>
                <span>20% Moderate</span>
                <span>40%+ Elevated</span>
              </div>
            </div>

            <div className="mt-4 rounded-md border border-[rgba(28,25,21,0.08)] bg-[#EBE6DA]/70 p-3.5 text-xs leading-relaxed text-[#474139] dark:border-[rgba(244,239,229,0.12)] dark:bg-[#282520] dark:text-[#C6BEB0]">
              <div className="mb-1 flex items-center gap-1.5 font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                <ShieldAlert className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
                {risk.marketSensitivity}
              </div>
              {risk.interpretation} Risk metrics describe historical simulated dispersion and are not predictions of certain future losses.
            </div>

            <div className="mt-4 space-y-2.5">
              <h3 className="text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                Risk Factor Contributions
              </h3>
              {isRiskUnavailable || risk.riskContributions.length === 0 ? (
                <p className="text-xs text-[#635B50] dark:text-[#9D9587]">Unavailable</p>
              ) : (
                risk.riskContributions.map((rc) => (
                  <div key={rc.factor}>
                    <div className="flex justify-between text-xs">
                      <span className="text-[#474139] dark:text-[#C6BEB0]">{rc.factor}</span>
                      <span className="font-mono-tabular text-[#1C1915] dark:text-[#F4EFE5]">
                        {rc.sharePercent}%
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#EBE6DA] dark:bg-[#1A1815]">
                      <div
                        style={{ width: `${Math.min(100, rc.sharePercent)}%` }}
                        className="h-full rounded-full bg-[#2563EB] dark:bg-[#60A5FA]"
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <div className="flex flex-col gap-6 lg:col-span-7">
            <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
              <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                Trailing Drawdown Profile ({risk.symbol})
              </h2>
              <div className="mt-3">
                <DrawdownChart data={risk.drawdownSeries} />
              </div>
            </section>

            <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                  Simulated Daily Return Distribution
                </h2>
                <span className="text-[11px] text-rose-500">Highlighted: Left-tail days (&lt;-2%)</span>
              </div>
              <ReturnDistributionChart buckets={risk.returnDistribution} />
            </section>
          </div>
        </div>

        {/* Correlation Heatmap */}
        <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
          <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
            Cross-Stock Return Correlation Matrix (Simulated 1Y)
          </h2>
          <p className="mt-0.5 text-xs text-[#635B50] dark:text-[#C6BEB0]">
            Lower cross-sector correlation dampens concentrated portfolio drawdown.
          </p>
          <div className="mt-4">
            <CorrelationHeatmap data={correlation} />
          </div>
        </section>
      </div>
    </PageTransition>
  );
};
