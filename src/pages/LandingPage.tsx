import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  ArrowRight,
  BarChart2,
  Cpu,
  Newspaper,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { BrandLogo } from '../components/ui/BrandLogo';
import {
  AnimatedNumber,
  MagneticButton,
  TabPillGuide,
  VelocityTilt,
  useMotionEnabled,
} from '../components/motion/MotionPrimitives';
import { PredictionFanChart } from '../components/charts/DataVisuals';
import { DirectionIndicator, SignedDeltaText } from '../components/ui/SignalBadges';
import {
  getMarketOverview,
  getModelComparison,
  getPredictionHistory,
  getPredictions,
  getStockList,
} from '../services/marketService';
import type { PredictionHorizon } from '../types/market';
import { formatINR, formatSignedPercent } from '../utils/formatters';
import { detectModelDisagreement } from '../utils/analytics';

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const motionEnabled = useMotionEnabled();
  const overview = getMarketOverview();
  const stocks = getStockList();
  const history = getPredictionHistory();

  const [demoSymbol, setDemoSymbol] = useState<'RELIANCE' | 'HDFCBANK' | 'INFY'>('RELIANCE');
  const [demoHorizon, setDemoHorizon] = useState<PredictionHorizon>('1W');
  const [spotlight, setSpotlight] = useState({ x: 50, y: 20 });

  const demoStock = useMemo(
    () => stocks.find((s) => s.symbol === demoSymbol) ?? stocks[0],
    [stocks, demoSymbol]
  );
  const demoPrediction = useMemo(
    () => getPredictions(demoSymbol, demoHorizon),
    [demoSymbol, demoHorizon]
  );
  const demoModels = useMemo(
    () => getModelComparison(demoSymbol, demoHorizon),
    [demoSymbol, demoHorizon]
  );
  const disagreement = useMemo(() => detectModelDisagreement(demoModels), [demoModels]);

  const hitCount = history.filter((h) => h.outcome !== 'Missed').length;
  const hitRatePct = Math.round((hitCount / history.length) * 100);

  return (
    <div className="min-h-screen bg-[#0B0D11] text-slate-100">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 border-b border-white/8 bg-[#0B0D11]/88 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="#top"
            className="whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-indigo-500"
          >
            <BrandLogo />
          </a>

          <nav
            aria-label="Landing navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300"
          >
            <a
              href="#intelligence-demo"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-white"
            >
              Intelligence
            </a>
            <a
              href="#model-arena"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-white"
            >
              Models
            </a>
            <a
              href="#risk-accountability"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-white"
            >
              Risk
            </a>
            <a
              href="#capabilities"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-white"
            >
              Capabilities
            </a>
          </nav>

          <div className="shrink-0">
            <MagneticButton onClick={() => navigate('/overview')} variant="primary">
              Explore platform
              <ArrowRight className="h-4 w-4" />
            </MagneticButton>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section
        id="top"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          setSpotlight({
            x: ((e.clientX - rect.left) / rect.width) * 100,
            y: ((e.clientY - rect.top) / rect.height) * 100,
          });
        }}
        className="relative overflow-hidden border-b border-white/8"
      >
        {/* Subtle grid & restrained cursor spotlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            background: `radial-gradient(640px circle at ${spotlight.x}% ${spotlight.y}%, rgba(99, 102, 241, 0.11), transparent 65%)`,
          }}
        />

        <div className="relative mx-auto grid max-w-[1280px] grid-cols-1 items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:py-22 lg:px-8">
          <motion.div
            initial={motionEnabled ? { opacity: 0, y: 14 } : { opacity: 1 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6"
          >
            <p className="text-xs font-medium tracking-wide text-indigo-400">
              MARKETMIND · Intelligence beyond the ticker
            </p>
            <h1 className="mt-4 max-w-xl text-balance text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
              The market moves. Understand why.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              AI-powered market intelligence that combines predictive models, market signals,
              financial news, and explainable analysis to help you understand what could happen
              next.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <MagneticButton onClick={() => navigate('/overview')} variant="primary">
                Explore the platform
                <ArrowRight className="h-4 w-4" />
              </MagneticButton>
              <a
                href="#intelligence-demo"
                className="inline-flex items-center gap-2 rounded-lg border border-white/12 bg-[#141820] px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-[#1B202C] whitespace-nowrap shrink-0"
              >
                Discover the intelligence
              </a>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/8 pt-6 text-xs text-slate-400">
              <span>Understand the market</span>
              <span aria-hidden="true">·</span>
              <span>Compare predictions</span>
              <span aria-hidden="true">·</span>
              <span>See the reasoning</span>
              <span aria-hidden="true">·</span>
              <span>Measure the uncertainty</span>
            </div>
          </motion.div>

          {/* Interactive Hero Market Visualization with VelocityTilt */}
          <motion.div
            initial={motionEnabled ? { opacity: 0, y: 18 } : { opacity: 1 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6"
          >
            <VelocityTilt>
              <div className="rounded-2xl border border-white/10 bg-[#12151B] p-5 shadow-2xl">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 pb-3.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-sm font-semibold text-white">
                        {demoStock.symbol}
                      </span>
                      <span className="text-xs text-slate-400">{demoStock.sector}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-3">
                      <span className="font-mono-tabular text-xl font-semibold text-white">
                        <AnimatedNumber value={demoStock.price} formatter={(v) => formatINR(v)} />
                      </span>
                      <SignedDeltaText
                        value={demoStock.changePercent}
                        formatted={formatSignedPercent(demoStock.changePercent)}
                      />
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-[11px] text-slate-400">Regime · Simulated Demo</div>
                    <div className="mt-0.5 text-xs font-medium text-indigo-300">
                      {overview.aiCommentary.regimeLabel}
                    </div>
                  </div>
                </div>

                <div className="mt-3">
                  <PredictionFanChart series={demoPrediction.series} height={240} />
                </div>

                <div className="mt-3 grid grid-cols-3 gap-3 border-t border-white/8 pt-3.5 text-xs">
                  <div>
                    <span className="text-[11px] text-slate-400">1W Central Target</span>
                    <div className="mt-0.5 font-mono-tabular font-semibold text-white">
                      {formatINR(demoPrediction.centralTarget)}
                    </div>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400">Uncertainty Band</span>
                    <div className="mt-0.5 font-mono-tabular text-slate-200">
                      {formatINR(demoPrediction.expectedLow, 0)} –{' '}
                      {formatINR(demoPrediction.expectedHigh, 0)}
                    </div>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400">Confidence Tier</span>
                    <div className="mt-0.5 flex items-center gap-2">
                      <DirectionIndicator direction={demoPrediction.predictedDirection} compact />
                      <span className="text-slate-300">· {demoPrediction.confidenceTier}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Drag card lightly to inspect velocity physics</span>
                  <span className="font-mono-tabular">Illustrative simulated data</span>
                </div>
              </div>
            </VelocityTilt>
          </motion.div>
        </div>
      </section>

      {/* Interactive Prediction & Explainable AI Demo */}
      <section id="intelligence-demo" className="border-b border-white/8 bg-[#0E1117] py-16">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-medium text-indigo-400">
                01. Interactive Forecast & Explainability
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                See why a prediction moves, not just a single target number.
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <TabPillGuide
                ariaLabel="Demo stock selector"
                value={demoSymbol}
                onChange={(v) => setDemoSymbol(v as 'RELIANCE' | 'HDFCBANK' | 'INFY')}
                options={[
                  { value: 'RELIANCE', label: 'RELIANCE' },
                  { value: 'HDFCBANK', label: 'HDFCBANK' },
                  { value: 'INFY', label: 'INFY' },
                ]}
              />
              <TabPillGuide
                ariaLabel="Demo horizon selector"
                value={demoHorizon}
                onChange={(v) => setDemoHorizon(v as PredictionHorizon)}
                options={[
                  { value: '1D', label: '1D' },
                  { value: '1W', label: '1W' },
                  { value: '1M', label: '1M' },
                  { value: '3M', label: '3M' },
                ]}
              />
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-white/8 bg-[#12151B] p-5 lg:col-span-7">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    {demoStock.name} ({demoHorizon} Projected Interval)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Historical closes paired with simulated central forecast and uncertainty cone
                  </p>
                </div>
                <DirectionIndicator direction={demoPrediction.predictedDirection} />
              </div>

              <div className="mt-4">
                <PredictionFanChart series={demoPrediction.series} height={260} animateDraw={false} />
              </div>
            </div>

            <div className="rounded-xl border border-white/8 bg-[#12151B] p-5 lg:col-span-5">
              <h3 className="text-sm font-semibold text-white">
                Model-Attributed Factor Contributions
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Relative model weights — not proven causal effects.
              </p>

              <div className="mt-4 space-y-3">
                {demoPrediction.contributions.slice(0, 6).map((c) => {
                  const pos = c.contribution >= 0;
                  const widthPct = Math.min(100, Math.abs(c.contribution) * 2.2);
                  return (
                    <div key={c.category}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-200">{c.category}</span>
                        <span
                          className={`font-mono-tabular ${
                            pos ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {pos ? '+' : ''}
                          {c.contribution} bps weight
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/8">
                        <div
                          style={{ width: `${widthPct}%` }}
                          className={`h-full rounded-full ${
                            pos ? 'bg-emerald-500' : 'bg-rose-500'
                          }`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 border-t border-white/8 pt-4">
                <button
                  type="button"
                  onClick={() => navigate(`/predictions?symbol=${demoSymbol}`)}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-indigo-400 hover:text-indigo-300"
                >
                  Open full prediction breakdown
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Multi-Model Comparison & Disagreement */}
      <section id="model-arena" className="border-b border-white/8 py-16">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="text-xs font-medium text-indigo-400">
                02. Multi-Model Disagreement Intelligence
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Compare seven architectures side by side.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Linear models, tree ensembles, recurrent networks, and temporal transformers rarely
                agree completely. MARKETMIND surfaces dispersion explicitly so you see where models
                diverge before acting on any estimate.
              </p>
              <div className="mt-5 rounded-xl border border-amber-500/25 bg-amber-500/10 p-4 text-xs text-amber-200">
                <div className="font-semibold">
                  {disagreement.hasDisagreement
                    ? 'Disagreement Signal Active'
                    : 'Model Alignment Check'}
                </div>
                <p className="mt-1 leading-relaxed text-amber-100/80">{disagreement.summary}</p>
              </div>
              <div className="mt-6">
                <MagneticButton onClick={() => navigate('/models')} variant="secondary">
                  Inspect Model Arena
                  <ArrowRight className="h-4 w-4" />
                </MagneticButton>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="overflow-hidden rounded-xl border border-white/8 bg-[#12151B]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/8 bg-[#161A22] text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-medium">Architecture</th>
                      <th className="px-4 py-3 font-medium">Direction</th>
                      <th className="px-4 py-3 text-right font-medium">Estimate ({demoHorizon})</th>
                      <th className="px-4 py-3 text-right font-medium">Demo Accuracy</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    {demoModels.map((m) => (
                      <tr key={m.modelId} className="hover:bg-white/[0.03]">
                        <td className="px-4 py-3">
                          <div className="font-medium text-white">{m.modelName}</div>
                          <div className="text-[11px] text-slate-400">{m.family}</div>
                        </td>
                        <td className="px-4 py-3">
                          <DirectionIndicator direction={m.predictedDirection} />
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular text-slate-200">
                          {formatINR(m.centralEstimate)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular text-slate-300">
                          {m.directionalAccuracy.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Asymmetric Bento */}
      <section id="capabilities" className="border-b border-white/8 bg-[#0E1117] py-16">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-medium text-indigo-400">03. Unified Analytical Workspace</p>
          <h2 className="mt-2 max-w-2xl text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Every layer of market context in one coherent architecture.
          </h2>

          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-6">
            <button
              type="button"
              onClick={() => navigate('/overview')}
              className="group cursor-pointer rounded-xl border border-white/8 bg-[#12151B] p-6 text-left transition-colors hover:border-indigo-500/40 md:col-span-3"
            >
              <BarChart2 className="h-5 w-5 text-indigo-400" />
              <h3 className="mt-4 text-base font-semibold text-white">
                Market Breadth & Sector Heatmaps
              </h3>
              <p className="mt-2 text-sm text-slate-400">
                Track NIFTY 50, SENSEX, BANK NIFTY, and sector rotation with interactive
                TradingView charts and volume diagnostics.
              </p>
            </button>

            <button
              type="button"
              onClick={() => navigate('/news')}
              className="group cursor-pointer rounded-xl border border-white/8 bg-[#12151B] p-6 text-left transition-colors hover:border-indigo-500/40 md:col-span-3"
            >
              <Newspaper className="h-5 w-5 text-emerald-400" />
              <h3 className="mt-4 text-base font-semibold text-white">
                News Intelligence & Event Impact Map
              </h3>
              <p className="mt-2 text-sm text-slate-400">
                Trace simulated macro events through sector exposure to individual stocks, balanced
                with explicit uncertainty limitations.
              </p>
            </button>

            <button
              type="button"
              onClick={() => navigate('/risk')}
              className="group cursor-pointer rounded-xl border border-white/8 bg-[#12151B] p-6 text-left transition-colors hover:border-indigo-500/40 md:col-span-2"
            >
              <ShieldCheck className="h-5 w-5 text-amber-400" />
              <h3 className="mt-4 text-base font-semibold text-white">Risk Intelligence</h3>
              <p className="mt-2 text-sm text-slate-400">
                Inspect VaR, CVaR, drawdown curves, Sharpe/Sortino ratios, and correlation heatmaps.
              </p>
            </button>

            <button
              type="button"
              onClick={() => navigate('/simulator')}
              className="group cursor-pointer rounded-xl border border-white/8 bg-[#12151B] p-6 text-left transition-colors hover:border-indigo-500/40 md:col-span-2"
            >
              <Activity className="h-5 w-5 text-sky-400" />
              <h3 className="mt-4 text-base font-semibold text-white">Scenario Simulator</h3>
              <p className="mt-2 text-sm text-slate-400">
                Stress-test portfolios against hypothetical interest rate, crude oil, inflation, and
                FX shifts.
              </p>
            </button>

            <button
              type="button"
              onClick={() => navigate('/portfolio')}
              className="group cursor-pointer rounded-xl border border-white/8 bg-[#12151B] p-6 text-left transition-colors hover:border-indigo-500/40 md:col-span-2"
            >
              <TrendingUp className="h-5 w-5 text-indigo-400" />
              <h3 className="mt-4 text-base font-semibold text-white">Portfolio Lab</h3>
              <p className="mt-2 text-sm text-slate-400">
                Build multiple simulated portfolios, monitor diversification scores, and compare
                exposures.
              </p>
            </button>
          </div>
        </div>
      </section>

      {/* Risk & Historical Accountability */}
      <section id="risk-accountability" className="border-b border-white/8 py-16">
        <div className="mx-auto flex max-w-[1280px] flex-col items-start justify-between gap-8 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
          <div className="max-w-xl">
            <p className="text-xs font-medium text-indigo-400">04. Measured Accountability</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Every historical forecast logged, scored, and auditable.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Instead of hiding misses, MARKETMIND evaluates simulated historical forecasts by
              directional hit rate, MAE, RMSE, and prediction interval coverage. Historical
              outcomes never guarantee future accuracy.
            </p>
          </div>

          <div className="grid w-full max-w-md grid-cols-3 gap-4 rounded-xl border border-white/8 bg-[#12151B] p-5">
            <div>
              <div className="text-[11px] text-slate-400">Demo Hit Rate</div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-white">
                {hitRatePct}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Logged Runs</div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-white">
                {history.length}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Models</div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-white">7</div>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-16">
        <div className="mx-auto max-w-[1280px] px-4 text-center sm:px-6 lg:px-8">
          <Cpu className="mx-auto h-6 w-6 text-indigo-400" />
          <h2 className="mx-auto mt-4 max-w-2xl text-balance text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Step into the MARKETMIND workspace.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-slate-400">
            All prices, predictions, and news briefs in this build run on deterministic simulated
            demo data for exploration and research workflows.
          </p>
          <div className="mt-7 flex justify-center">
            <MagneticButton onClick={() => navigate('/overview')} variant="primary">
              Explore the platform
              <ArrowRight className="h-4 w-4" />
            </MagneticButton>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-white/8 py-8">
        <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <span>MARKETMIND · Intelligence beyond the ticker</span>
          <span>Simulated Demo Environment · Not investment advice</span>
        </div>
      </footer>
    </div>
  );
};
