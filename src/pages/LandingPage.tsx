import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  ArrowRight,
  BarChart2,
  Cpu,
  Newspaper,
  Scale,
  ShieldCheck,
  Sparkles,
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
import {
  PredictionFanChart,
  SignedAttributionChart,
} from '../components/charts/DataVisuals';
import { AISignalTag, DirectionIndicator, SignedDeltaText } from '../components/ui/SignalBadges';
import { MlStatusBadge } from '../components/ui/MlStatusBadge';
import {
  buildSeedFundamentals,
  buildVolatilityRangeForecast,
  getMarketOverview,
  getModelConsensus,
  getPredictionHistory,
  getPredictions,
  getStockList,
  getTechnicalSnapshot,
} from '../services/marketService';
import { useMlArtifacts } from '../hooks/useMlArtifacts';
import type { PredictionHorizon } from '../types/market';
import { formatINR, formatSignedPercent } from '../utils/formatters';
import { DEFAULT_STOCKMATCH_PREFERENCES, rankStockMatches } from '../utils/stockmatch';

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const motionEnabled = useMotionEnabled();
  const overview = getMarketOverview();
  const stocks = getStockList();
  const history = getPredictionHistory();

  const [demoSymbol, setDemoSymbol] = useState<'RELIANCE' | 'HDFCBANK' | 'INFY'>('RELIANCE');
  const [demoHorizon, setDemoHorizon] = useState<PredictionHorizon>('1W');
  const [spotlight, setSpotlight] = useState({ x: 52, y: 24 });

  const demoStock = useMemo(
    () => stocks.find((s) => s.symbol === demoSymbol) ?? stocks[0],
    [stocks, demoSymbol]
  );
  const demoPrediction = useMemo(
    () => getPredictions(demoSymbol, demoHorizon),
    [demoSymbol, demoHorizon]
  );
  const mlState = useMlArtifacts();
  const demoTech = useMemo(() => getTechnicalSnapshot(demoSymbol), [demoSymbol]);
  const demoConsensus = useMemo(
    () => getModelConsensus(demoSymbol, demoHorizon),
    [demoSymbol, demoHorizon, mlState.status, mlState.trainedAt]
  );
  const bullVotes = demoConsensus.models.filter((m) => m.direction === 'Bullish').length;
  const bearVotes = demoConsensus.models.filter((m) => m.direction === 'Bearish').length;
  const neutVotes = demoConsensus.models.filter((m) => m.direction === 'Neutral').length;

  const hitCount = history.filter((h) => h.outcome !== 'Missed').length;
  const hitRatePct = Math.round((hitCount / history.length) * 100);

  const previewMatches = useMemo(() => {
    const features = stocks.slice(0, 14).map((stk) => {
      const f = buildSeedFundamentals(stk.symbol);
      return {
        symbol: stk.symbol,
        name: stk.name,
        sector: stk.sector,
        capTier: stk.marketCapTier,
        price: stk.price,
        avgVolume20d: f.avgVolume20d ?? stk.avgVolume,
        trailingReturn1M: f.trailingReturn1M,
        trailingReturn3M: f.trailingReturn3M,
        trailingReturn6M: f.trailingReturn6M,
        trailingReturn1Y: f.trailingReturn1Y,
        realizedVol60d: f.realizedVol60d,
        beta: f.beta,
        maxDrawdown1Y: f.maxDrawdown1Y,
        trailingDividendYield: f.trailingDividendYield,
        source: f.source,
      };
    });
    return rankStockMatches(features, {
      ...DEFAULT_STOCKMATCH_PREFERENCES,
      sectors: [],
      capTiers: ['Large Cap'],
    }).matches.slice(0, 3);
  }, [stocks]);

  return (
    <div className="min-h-screen bg-[#070A12] text-[#F5F7FF]">
      {/* Clean 3-Zone Editorial Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[rgba(155,177,215,0.12)] bg-[#070A12]/88 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="#top"
            className="whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#4CA5FF]"
          >
            <BrandLogo showSubtitle />
          </a>

          <nav
            aria-label="Landing navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#A5B1C7]"
          >
            <a
              href="#intelligence-demo"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#F5F7FF]"
            >
              Intelligence
            </a>
            <a
              href="#model-arena"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#F5F7FF]"
            >
              Models
            </a>
            <a
              href="#capabilities"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#F5F7FF]"
            >
              Workspace
            </a>
            <a
              href="#risk-accountability"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#F5F7FF]"
            >
              Accountability
            </a>
          </nav>

          <div className="shrink-0">
            <MagneticButton onClick={() => navigate('/overview')} variant="primary">
              Open Exchange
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
        className="relative overflow-hidden border-b border-[rgba(155,177,215,0.12)]"
      >
        {/* Subtle technical grid + cursor spotlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(76,165,255,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(76,165,255,0.04) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            background: `radial-gradient(640px circle at ${spotlight.x}% ${spotlight.y}%, rgba(52, 120, 246, 0.14), rgba(241, 107, 200, 0.05) 35%, transparent 65%)`,
          }}
        />

        <div className="relative mx-auto grid max-w-[1280px] grid-cols-1 items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:py-22 lg:px-8">
          <motion.div
            initial={motionEnabled ? { opacity: 0, y: 14 } : { opacity: 1 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6"
          >
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium tracking-wide">
              <span className="text-[#4CA5FF]">MARKETMIND</span>
              <span className="text-[#697790]">·</span>
              <span className="text-[#A5B1C7]">THE INTELLIGENCE EXCHANGE</span>
              <span className="text-[#697790]">·</span>
              <AISignalTag label="Simulated Research Platform" compact />
            </div>

            <h1 className="mt-4 max-w-xl font-display text-balance text-4xl font-bold tracking-tight text-[#F5F7FF] sm:text-5xl lg:text-[54px] lg:leading-[1.06]">
              Markets move. Signals emerge. We connect the intelligence.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#A5B1C7] sm:text-lg">
              Beyond prices. Beyond predictions. Into market intelligence. Explore historical
              candles, multi-model AI uncertainty bands, macro stress scenarios, and explainable
              drivers across Indian equities.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <MagneticButton onClick={() => navigate('/overview')} variant="primary">
                Open Intelligence Exchange
                <ArrowRight className="h-4 w-4" />
              </MagneticButton>
              <a
                href="#intelligence-demo"
                className="inline-flex items-center gap-2 rounded-lg border border-[rgba(155,177,215,0.18)] bg-[#10182B] px-4 py-2 text-sm font-medium text-[#F5F7FF] transition-colors hover:border-[#4CA5FF]/40 hover:bg-[#131E33] whitespace-nowrap shrink-0"
              >
                Inspect live signal
              </a>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[rgba(155,177,215,0.12)] pt-6 text-xs text-[#697790]">
              <span className="text-[#A5B1C7]">Understand the market</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#A5B1C7]">Compare predictions</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#A5B1C7]">See the reasoning</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#A5B1C7]">Measure the uncertainty</span>
            </div>
          </motion.div>

          {/* Interactive Hero Intelligence Card with VelocityTilt */}
          <motion.div
            initial={motionEnabled ? { opacity: 0, y: 18 } : { opacity: 1 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6"
          >
            <VelocityTilt>
              <div className="rounded-2xl border border-[rgba(155,177,215,0.18)] bg-[#10182B] p-5 shadow-2xl">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(155,177,215,0.12)] pb-3.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-sm font-semibold text-[#F5F7FF]">
                        {demoStock.symbol}
                      </span>
                      <span className="text-xs text-[#697790]">·</span>
                      <span className="text-xs text-[#A5B1C7]">{demoStock.sector}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-3">
                      <span className="font-mono-tabular text-xl font-semibold text-[#F5F7FF]">
                        <AnimatedNumber value={demoStock.price} formatter={(v) => formatINR(v)} />
                      </span>
                      <SignedDeltaText
                        value={demoStock.changePercent}
                        formatted={formatSignedPercent(demoStock.changePercent)}
                      />
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-[11px] text-[#697790]">Regime · Simulated Demo</div>
                    <div className="mt-0.5 text-xs font-medium text-[#48D9E8]">
                      {overview.aiCommentary.regimeLabel}
                    </div>
                  </div>
                </div>

                <div className="mt-3">
                  <PredictionFanChart
                    series={demoPrediction.series}
                    technicalReference={demoTech.sma20}
                    height={240}
                  />
                </div>

                <div className="mt-3 grid grid-cols-3 gap-3 border-t border-[rgba(155,177,215,0.12)] pt-3.5 text-xs">
                  <div>
                    <span className="text-[11px] text-[#697790]">{demoHorizon} AI Central</span>
                    <div className="mt-0.5 font-mono-tabular font-semibold text-[#F16BC8]">
                      {formatINR(demoPrediction.centralTarget)}
                    </div>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#697790]">Uncertainty Cone</span>
                    <div className="mt-0.5 font-mono-tabular text-[#F5F7FF]">
                      {formatINR(demoPrediction.expectedLow, 0)} –{' '}
                      {formatINR(demoPrediction.expectedHigh, 0)}
                    </div>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#697790]">Confidence Tier</span>
                    <div className="mt-0.5 flex items-center gap-2">
                      <DirectionIndicator direction={demoPrediction.predictedDirection} compact />
                      <span className="text-[#A5B1C7]">· {demoPrediction.confidenceTier}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between text-[11px] text-[#697790]">
                  <span>Blue: Historical · Pink: AI Signal · Cyan: SMA20</span>
                  <span className="font-mono-tabular">Illustrative simulated data</span>
                </div>
              </div>
            </VelocityTilt>
          </motion.div>
        </div>
      </section>

      {/* 01. Interactive Prediction & Signed Attribution */}
      <section
        id="intelligence-demo"
        className="border-b border-[rgba(155,177,215,0.12)] bg-[#0B1020] py-16"
      >
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="font-mono-tabular text-xs font-medium text-[#F16BC8]">
                01 / EXPLAINABLE FORECAST INTELLIGENCE
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#F5F7FF] sm:text-3xl">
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
            <div className="rounded-xl border border-[rgba(155,177,215,0.13)] bg-[#10182B] p-5 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#F5F7FF]">
                    {demoStock.name} ({demoHorizon} Projected Interval)
                  </h3>
                  <p className="mt-0.5 text-xs text-[#A5B1C7]">
                    Historical closes paired with simulated central forecast and uncertainty cone
                  </p>
                </div>
                <DirectionIndicator direction={demoPrediction.predictedDirection} />
              </div>

              <div className="mt-4">
                <PredictionFanChart
                  series={demoPrediction.series}
                  technicalReference={demoTech.sma20}
                  height={265}
                  animateDraw={false}
                />
              </div>
            </div>

            <div className="rounded-xl border border-[rgba(155,177,215,0.13)] bg-[#10182B] p-5 lg:col-span-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#F5F7FF]">
                  Why This Forecast?
                </h3>
                <AISignalTag label="Model Weights" compact />
              </div>
              <p className="mt-1 text-xs text-[#697790]">
                Illustrative relative model attributions (not proven causal effects).
              </p>

              <div className="mt-4">
                <SignedAttributionChart contributions={demoPrediction.contributions.slice(0, 5)} />
              </div>

              <div className="mt-5 border-t border-[rgba(155,177,215,0.12)] pt-4">
                <button
                  type="button"
                  onClick={() => navigate(`/predictions?symbol=${demoSymbol}`)}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#4CA5FF] hover:text-[#48D9E8]"
                >
                  Open full prediction breakdown
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 02. Real ML / Baseline Consensus */}
      <section id="model-arena" className="border-b border-[rgba(155,177,215,0.12)] py-16">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="font-mono-tabular text-xs font-medium text-[#4CA5FF]">
                02 / {demoConsensus.available ? 'TRAINED ML CONSENSUS' : 'RULE BASELINE CONSENSUS'}
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#F5F7FF] sm:text-3xl">
                {demoConsensus.available
                  ? 'Honest out-of-sample probabilities.'
                  : 'Transparent rules, zero fake consensus.'}
              </h2>
              <div className="mt-3">
                <MlStatusBadge
                  status={mlState.status}
                  trainedAt={mlState.trainedAt}
                  ageDays={mlState.ageDays}
                />
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[#A5B1C7]">
                {demoConsensus.available
                  ? `Showing calibrated ${demoConsensus.mlHorizon} directional probabilities loaded from static Colab artifacts. Models are benchmarked against naive baselines and Buy & Hold.`
                  : 'When trained ML artifacts are not loaded in /models/, MARKETMIND falls back strictly to five deterministic candle-based rules rather than random noise.'}
              </p>
              <div className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
                <div className="font-semibold">
                  {bullVotes > 0 && bearVotes > 0
                    ? 'Directional Disagreement Detected'
                    : 'Consensus Alignment Summary'}
                </div>
                <p className="mt-1 leading-relaxed text-amber-100/80">
                  {demoSymbol} ({demoConsensus.mlHorizon}): {bullVotes} bullish, {neutVotes} neutral, {bearVotes} bearish.
                  {demoConsensus.consensusProbUp !== null
                    ? ` Mean probability of positive return: ${(demoConsensus.consensusProbUp * 100).toFixed(1)}% (not a price target).`
                    : ''}
                </p>
              </div>
              <div className="mt-6">
                <MagneticButton onClick={() => navigate('/models')} variant="secondary">
                  Inspect Model Arena
                  <ArrowRight className="h-4 w-4" />
                </MagneticButton>
              </div>
            </div>

            <div className="space-y-4 lg:col-span-7">
              <div className="rounded-xl border border-[rgba(155,177,215,0.13)] bg-[#10182B] p-5">
                <div className="flex items-center justify-between text-xs text-[#A5B1C7]">
                  <span className="font-semibold text-[#F5F7FF]">
                    {demoSymbol} Prob(Up) by {demoConsensus.available ? 'Trained Model' : 'Rule Baseline'} ({demoConsensus.mlHorizon})
                  </span>
                  <span className="font-mono-tabular text-[10px]">50% = coin flip</span>
                </div>
                <div className="mt-4 space-y-3">
                  {demoConsensus.models.map((m) => {
                    const pct = Math.round(m.probUp * 100);
                    return (
                      <div key={m.modelKey} className="grid grid-cols-[140px_1fr_42px] items-center gap-3 text-xs sm:grid-cols-[195px_1fr_48px]">
                        <span className="truncate font-medium text-[#F5F7FF]">{m.modelLabel}</span>
                        <div className="relative h-2.5 overflow-hidden rounded-full bg-[#0B1020]">
                          <div
                            aria-hidden="true"
                            className="absolute top-0 bottom-0 left-1/2 w-px bg-slate-500/70"
                          />
                          <div
                            style={{ width: `${Math.max(4, pct)}%` }}
                            className={`h-full rounded-full ${
                              m.source === 'baseline' ? 'bg-[#4CA5FF]' : 'bg-[#F16BC8]'
                            }`}
                          />
                        </div>
                        <span className="text-right font-mono-tabular text-[#F5F7FF]">{pct}%</span>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="overflow-hidden rounded-xl border border-[rgba(155,177,215,0.13)] bg-[#10182B]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[rgba(155,177,215,0.12)] bg-[#131E33] text-[#A5B1C7]">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Model / Rule</th>
                      <th className="px-4 py-2.5 font-medium">Direction</th>
                      <th className="px-4 py-2.5 text-right font-medium">Prob(Up)</th>
                      <th className="px-4 py-2.5 text-right font-medium">
                        {demoConsensus.available ? 'Test Acc' : 'Hit Rate'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(155,177,215,0.08)]">
                    {demoConsensus.models.slice(0, 5).map((m) => (
                      <tr key={m.modelKey} className="hover:bg-[#1A2942]/60">
                        <td className="px-4 py-2.5">
                          <span className="font-medium text-[#F5F7FF]">{m.modelLabel}</span>
                          <span className="ml-2 text-[11px] text-[#697790]">{m.family}</span>
                        </td>
                        <td className="px-4 py-2.5">
                          <DirectionIndicator direction={m.direction} compact />
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-tabular text-[#F5F7FF]">
                          {(m.probUp * 100).toFixed(1)}%
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-tabular text-[#A5B1C7]">
                          {m.testAccuracy !== null ? `${(m.testAccuracy * 100).toFixed(1)}%` : 'N/A'}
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

      {/* 03. Capabilities Asymmetric Bento */}
      <section
        id="capabilities"
        className="border-b border-[rgba(155,177,215,0.12)] bg-[#0B1020] py-16"
      >
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <p className="font-mono-tabular text-xs font-medium text-[#48D9E8]">
            03 / UNIFIED ANALYTICAL WORKSPACE
          </p>
          <h2 className="mt-2 max-w-2xl font-display text-2xl font-bold tracking-tight text-[#F5F7FF] sm:text-3xl">
            Every layer of market context in one coherent architecture.
          </h2>

          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-6">
            <button
              type="button"
              onClick={() => navigate('/overview')}
              className="group cursor-pointer rounded-xl border border-[rgba(155,177,215,0.13)] bg-[#10182B] p-6 text-left transition-colors hover:border-[#4CA5FF]/45 hover:bg-[#131E33] md:col-span-3"
            >
              <BarChart2 className="h-5 w-5 text-[#4CA5FF]" />
              <h3 className="mt-4 text-base font-semibold text-[#F5F7FF]">
                Market Command Center & Sector Heatmaps
              </h3>
              <p className="mt-2 text-sm text-[#A5B1C7]">
                Track NIFTY 50, SENSEX, BANK NIFTY, and sector rotation with interactive TradingView
                charts, breadth ratios, and institutional volume signals.
              </p>
            </button>

            <button
              type="button"
              onClick={() => navigate('/news')}
              className="group cursor-pointer rounded-xl border border-[rgba(155,177,215,0.13)] bg-[#10182B] p-6 text-left transition-colors hover:border-[#F16BC8]/45 hover:bg-[#131E33] md:col-span-3"
            >
              <Newspaper className="h-5 w-5 text-[#F16BC8]" />
              <h3 className="mt-4 text-base font-semibold text-[#F5F7FF]">
                Editorial News & Event Impact Map
              </h3>
              <p className="mt-2 text-sm text-[#A5B1C7]">
                Trace simulated macro events through sector exposure to individual stocks, balanced
                with market-expectation nuance and uncertainty caveats.
              </p>
            </button>

            <button
              type="button"
              onClick={() => navigate('/risk')}
              className="group cursor-pointer rounded-xl border border-[rgba(155,177,215,0.13)] bg-[#10182B] p-6 text-left transition-colors hover:border-[#48D9E8]/45 hover:bg-[#131E33] md:col-span-2"
            >
              <ShieldCheck className="h-5 w-5 text-[#48D9E8]" />
              <h3 className="mt-4 text-base font-semibold text-[#F5F7FF]">Risk Workstation</h3>
              <p className="mt-2 text-sm text-[#A5B1C7]">
                Inspect stock and portfolio VaR, CVaR, drawdown curves, Sharpe/Sortino, and
                contextual risk alerts.
              </p>
            </button>

            <button
              type="button"
              onClick={() => navigate('/simulator')}
              className="group cursor-pointer rounded-xl border border-[rgba(155,177,215,0.13)] bg-[#10182B] p-6 text-left transition-colors hover:border-[#4CA5FF]/45 hover:bg-[#131E33] md:col-span-2"
            >
              <Activity className="h-5 w-5 text-[#4CA5FF]" />
              <h3 className="mt-4 text-base font-semibold text-[#F5F7FF]">Scenario Simulator</h3>
              <p className="mt-2 text-sm text-[#A5B1C7]">
                Stress-test portfolios with Bullish, Bearish, and Custom Macro Shock trajectories
                across rates, crude, and FX.
              </p>
            </button>

            <button
              type="button"
              onClick={() => navigate('/portfolio')}
              className="group cursor-pointer rounded-xl border border-[rgba(155,177,215,0.13)] bg-[#10182B] p-6 text-left transition-colors hover:border-[#F16BC8]/45 hover:bg-[#131E33] md:col-span-2"
            >
              <TrendingUp className="h-5 w-5 text-[#F16BC8]" />
              <h3 className="mt-4 text-base font-semibold text-[#F5F7FF]">Portfolio Lab</h3>
              <p className="mt-2 text-sm text-[#A5B1C7]">
                Build multiple simulated portfolios, monitor diversification HHI scores, and inspect
                sector exposures.
              </p>
            </button>
          </div>
        </div>
      </section>

      {/* Hero Feature Showcase: AI StockMatch */}
      <section
        id="stockmatch-showcase"
        className="border-b border-[rgba(155,177,215,0.12)] bg-[#0A101E] py-16"
      >
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-1.5 font-mono-tabular text-xs font-medium text-[#4CA5FF]">
                <Scale className="h-3.5 w-3.5" />
                HERO FEATURE / AI STOCKMATCH
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#F5F7FF] sm:text-3xl">
                Match to your rules. Never confused with a forecast.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#A5B1C7]">
                Filter NIFTY 50 stocks by sector, risk tolerance, horizon, style, and cap tier. Every
                card keeps preference fit (Blue) strictly separate from the statistical volatility
                outlook range (Pink), with transparent signed factor bars.
              </p>
            </div>
            <div className="shrink-0">
              <MagneticButton onClick={() => navigate('/stockmatch')} variant="primary">
                Launch AI StockMatch
                <ArrowRight className="h-4 w-4" />
              </MagneticButton>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
            {previewMatches.map((m, idx) => {
              const cone = buildVolatilityRangeForecast(m.symbol, '3M');
              return (
                <button
                  key={m.symbol}
                  type="button"
                  onClick={() => navigate('/stockmatch')}
                  className="cursor-pointer rounded-xl border border-[rgba(155,177,215,0.15)] bg-[#10182B] p-5 text-left transition-colors hover:border-[#4CA5FF]/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-display text-base font-bold text-[#F5F7FF]">
                      <span className="rounded bg-[#3478F6]/20 px-1.5 py-0.5 font-mono-tabular text-[11px] text-[#4CA5FF]">
                        #{idx + 1}
                      </span>
                      {m.symbol}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-[#A5B1C7]">
                      {m.riskClass} Risk
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs text-[#697790]">
                    {m.name} · {m.sector}
                  </p>
                  <div className="mt-4 space-y-2.5 text-[11px]">
                    <div>
                      <div className="flex justify-between font-mono-tabular">
                        <span className="text-[#4CA5FF]">Match Fit</span>
                        <span className="font-bold text-[#F5F7FF]">{m.matchScore}/100</span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-[#0B1020]">
                        <div
                          style={{ width: `${m.matchScore}%` }}
                          className="h-full rounded-full bg-[#4CA5FF]"
                        />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between font-mono-tabular">
                        <span className="text-[#F16BC8]">3M Vol Outlook</span>
                        <span className="text-[#F5F7FF]">{cone.directionalProbability}%</span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-[#0B1020]">
                        <div
                          style={{ width: `${cone.directionalProbability}%` }}
                          className="h-full rounded-full bg-[#F16BC8]"
                        />
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          <p className="mt-4 text-[11px] text-[#697790]">
            Preview uses seed-derived metrics; live /stockmatch loads Yahoo Finance daily history
            and trailing 12-month dividends where available. A high match score is not a return guarantee.
          </p>
        </div>
      </section>

      {/* 04. Risk & Historical Accountability */}
      <section
        id="risk-accountability"
        className="border-b border-[rgba(155,177,215,0.12)] py-16"
      >
        <div className="mx-auto flex max-w-[1280px] flex-col items-start justify-between gap-8 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
          <div className="max-w-xl">
            <p className="font-mono-tabular text-xs font-medium text-[#F16BC8]">
              04 / MEASURED ACCOUNTABILITY
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#F5F7FF] sm:text-3xl">
              Every historical forecast logged, scored, and auditable.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#A5B1C7]">
              Instead of hiding misses, MARKETMIND evaluates simulated historical forecasts by
              directional hit rate, MAE, RMSE, and error timelines. Past demo performance never
              guarantees future outcomes.
            </p>
          </div>

          <div className="grid w-full max-w-md grid-cols-3 gap-4 rounded-xl border border-[rgba(155,177,215,0.14)] bg-[#10182B] p-5">
            <div>
              <div className="text-[11px] text-[#697790]">Demo Hit Rate</div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-[#F5F7FF]">
                {hitRatePct}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#697790]">Logged Runs</div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-[#4CA5FF]">
                {history.length}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#697790]">Models</div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-[#F16BC8]">7</div>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-16">
        <div className="mx-auto max-w-[1280px] px-4 text-center sm:px-6 lg:px-8">
          <Sparkles className="mx-auto h-6 w-6 text-[#F16BC8]" />
          <h2 className="mx-auto mt-4 max-w-2xl font-display text-balance text-2xl font-bold tracking-tight text-[#F5F7FF] sm:text-3xl">
            Step into MARKETMIND: The Intelligence Exchange.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-[#A5B1C7]">
            All prices, predictions, and news briefs in this build run on deterministic simulated
            demo data for exploration and research workflows.
          </p>
          <div className="mt-7 flex justify-center gap-3">
            <MagneticButton onClick={() => navigate('/overview')} variant="primary">
              Enter Intelligence Exchange
              <ArrowRight className="h-4 w-4" />
            </MagneticButton>
            <MagneticButton onClick={() => navigate('/predictions')} variant="secondary">
              <Cpu className="h-4 w-4 text-[#F16BC8]" />
              Inspect AI Forecasts
            </MagneticButton>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-[rgba(155,177,215,0.12)] py-8">
        <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-4 px-4 text-xs text-[#697790] sm:flex-row sm:px-6 lg:px-8">
          <span>MARKETMIND: THE INTELLIGENCE EXCHANGE · See the signal. Understand the market.</span>
          <span>Simulated Demo Environment · Not investment advice</span>
        </div>
      </footer>
    </div>
  );
};
