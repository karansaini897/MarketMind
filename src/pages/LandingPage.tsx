import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { BrandLogo } from '../components/ui/BrandLogo';
import {
  AnimatedNumber,
  TabPillGuide,
  useMotionEnabled,
} from '../components/motion/MotionPrimitives';
import {
  PredictionFanChart,
  SignedAttributionChart,
} from '../components/charts/DataVisuals';
import { DirectionIndicator, SignedDeltaText } from '../components/ui/SignalBadges';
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
import { formatINR, formatIndexValue, formatSignedPercent } from '../utils/formatters';
import { DEFAULT_STOCKMATCH_PREFERENCES, rankStockMatches } from '../utils/stockmatch';

const WORKSPACE_INDEX = [
  {
    route: '/overview',
    title: 'Market Overview',
    summary: 'Index candles, breadth ratios, sector heatmaps, and deterministic signals refreshed alongside an optional Gemini brief.',
    fact: '3 indices · 8 sectors',
  },
  {
    route: '/news',
    title: 'News Intelligence',
    summary: 'Headlines mapped to sector exposure with optional Gemini sentiment scoring cached locally per symbol and date.',
    fact: 'Min 3 items per heatmap cell',
  },
  {
    route: '/risk',
    title: 'Risk Workstation',
    summary: 'Historical VaR, CVaR, rolling drawdown curves, Sharpe and Sortino ratios across NSE constituents.',
    fact: '260 trading-session lookback',
  },
  {
    route: '/simulator',
    title: 'Scenario Simulator',
    summary: 'Stress-test equity exposure across rate, crude oil, and currency shocks with sensitivity readouts.',
    fact: 'Bull, bear, and custom shocks',
  },
  {
    route: '/portfolio',
    title: 'Portfolio Lab',
    summary: 'CSV holdings import, Herfindahl concentration score, variance shares, and three historical shock replays.',
    fact: 'Local browser persistence',
  },
  {
    route: '/paper',
    title: 'Paper Trading',
    summary: 'Virtual INR 10,00,000 order book with cash and position caps, fill source labeling, and JSON export/import.',
    fact: '0.03% brokerage · 0.05% slippage',
  },
];

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const motionEnabled = useMotionEnabled();
  const overview = getMarketOverview();
  const stocks = getStockList();
  const history = getPredictionHistory();

  const [demoSymbol, setDemoSymbol] = useState<'RELIANCE' | 'HDFCBANK' | 'INFY'>('RELIANCE');
  const [demoHorizon, setDemoHorizon] = useState<PredictionHorizon>('1W');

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

  const tickerEquities = useMemo(() => stocks.slice(0, 4), [stocks]);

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
    <div className="min-h-screen bg-[#F6F3EC] text-[#1C1915] dark:bg-[#141311] dark:text-[#F4EFE5]">
      {/* Masthead */}
      <header className="sticky top-0 z-40 border-b border-[rgba(28,25,21,0.14)] bg-[#F6F3EC] dark:border-[rgba(244,239,229,0.12)] dark:bg-[#141311]">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-6 px-4 sm:px-6 lg:px-10">
          <a href="#top" className="shrink-0 whitespace-nowrap">
            <BrandLogo showSubtitle />
          </a>

          <nav
            aria-label="Landing navigation"
            className="hidden items-center gap-7 text-[13px] font-medium text-[#474139] md:flex dark:text-[#C6BEB0]"
          >
            <a href="#live-spread" className="whitespace-nowrap hover:text-[#1C1915] dark:hover:text-[#F4EFE5]">
              Forecast Band
            </a>
            <a href="#model-arena" className="whitespace-nowrap hover:text-[#1C1915] dark:hover:text-[#F4EFE5]">
              Models
            </a>
            <a href="#stockmatch-showcase" className="whitespace-nowrap hover:text-[#1C1915] dark:hover:text-[#F4EFE5]">
              StockMatch
            </a>
            <a href="#workspace-index" className="whitespace-nowrap hover:text-[#1C1915] dark:hover:text-[#F4EFE5]">
              Directory
            </a>
          </nav>

          <button
            type="button"
            onClick={() => navigate('/overview')}
            className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded bg-[#1D4ED8] px-4 text-[13px] font-semibold text-[#FCFBF7] transition-colors hover:bg-[#1E40AF] whitespace-nowrap dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
          >
            Open Terminal
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Live Ticker Strip */}
      <div
        aria-label="NSE market snapshot strip"
        className="border-b border-[rgba(28,25,21,0.14)] bg-[#EFECE3] dark:border-[rgba(244,239,229,0.12)] dark:bg-[#1A1815]"
      >
        <div className="mx-auto flex max-w-[1360px] items-center gap-6 overflow-x-auto px-4 py-2 font-mono-tabular text-[11px] sm:px-6 lg:px-10">
          <span className="shrink-0 text-[#635B50] dark:text-[#9D9587]">
            NSE {overview.sessionStatus}
          </span>
          {overview.indices.map((idx) => (
            <div key={idx.id} className="flex shrink-0 items-center gap-2 whitespace-nowrap">
              <span className="font-semibold text-[#1C1915] dark:text-[#F4EFE5]">{idx.symbol}</span>
              <span className="text-[#474139] dark:text-[#C6BEB0]">{formatIndexValue(idx.value)}</span>
              <SignedDeltaText
                value={idx.changePercent}
                formatted={formatSignedPercent(idx.changePercent)}
              />
            </div>
          ))}
          <span aria-hidden="true" className="h-3 w-px shrink-0 bg-[rgba(28,25,21,0.18)] dark:bg-[rgba(244,239,229,0.16)]" />
          {tickerEquities.map((stk) => (
            <button
              key={stk.symbol}
              type="button"
              onClick={() => navigate(`/stocks/${stk.symbol}`)}
              className="flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap hover:underline"
            >
              <span className="font-semibold text-[#1C1915] dark:text-[#F4EFE5]">{stk.symbol}</span>
              <span className="text-[#474139] dark:text-[#C6BEB0]">{formatINR(stk.price, 0)}</span>
              <SignedDeltaText
                value={stk.changePercent}
                formatted={formatSignedPercent(stk.changePercent)}
              />
            </button>
          ))}
        </div>
      </div>

      {/* Hero: Asymmetric 12-Column Editorial Spread */}
      <section
        id="top"
        className="border-b border-[rgba(28,25,21,0.14)] dark:border-[rgba(244,239,229,0.12)]"
      >
        <div className="mx-auto grid max-w-[1360px] grid-cols-1 gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-10 lg:py-20">
          <motion.div
            initial={motionEnabled ? { opacity: 0, y: 10 } : { opacity: 1 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7"
          >
            <p className="font-mono-tabular text-[11px] text-[#635B50] dark:text-[#9D9587]">
              MarketPulse AI · See the signal. Understand the market. · Simulated & delayed NSE research
            </p>

            <h1 className="mt-5 max-w-2xl font-display text-balance text-5xl font-semibold leading-[1.03] tracking-tight text-[#1C1915] sm:text-6xl lg:text-[68px] dark:text-[#F4EFE5]">
              Read the price. Inspect the forecast. Keep the receipts.
            </h1>

            <p className="mt-6 max-w-xl text-base leading-relaxed text-[#474139] sm:text-[17px] dark:text-[#C6BEB0]">
              Equity research across {stocks.length} NSE constituents and {overview.indices.length} benchmark
              indices. Computed historical metrics are separated from AI forecast bands, 5 walk-forward
              rules benchmark offline ML outputs, and every paper trade can lock its forecast into an
              auditable ledger.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={() => navigate('/overview')}
                className="inline-flex h-10 cursor-pointer items-center gap-2 rounded bg-[#1D4ED8] px-5 text-sm font-semibold text-[#FCFBF7] transition-colors hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
              >
                Open Workspace
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <a
                href="#live-spread"
                className="border-b border-[#1C1915]/40 pb-0.5 text-sm font-medium text-[#1C1915] transition-colors hover:border-[#1D4ED8] hover:text-[#1D4ED8] dark:border-[#F4EFE5]/40 dark:text-[#F4EFE5] dark:hover:border-[#60A5FA] dark:hover:text-[#60A5FA]"
              >
                Inspect live forecast band
              </a>
            </div>
          </motion.div>

          {/* Right 5 Cols: Hairline Ledger Spec Sheet */}
          <div className="flex flex-col justify-end lg:col-span-5 lg:border-l lg:border-[rgba(28,25,21,0.14)] lg:pl-10 dark:lg:border-[rgba(244,239,229,0.12)]">
            <div className="font-mono-tabular text-[11px] text-[#635B50] dark:text-[#9D9587]">
              Edition specifications · {overview.aiCommentary.generatedAt}
            </div>
            <dl className="mt-4 divide-y divide-[rgba(28,25,21,0.14)] border-y border-[rgba(28,25,21,0.14)] text-sm dark:divide-[rgba(244,239,229,0.12)] dark:border-[rgba(244,239,229,0.12)]">
              <div className="grid grid-cols-12 items-baseline gap-2 py-3">
                <dt className="col-span-5 text-xs text-[#635B50] dark:text-[#9D9587]">Universe</dt>
                <dd className="col-span-7 text-right font-mono-tabular text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                  {stocks.length} NSE equities · {overview.indices.length} indices
                </dd>
              </div>
              <div className="grid grid-cols-12 items-baseline gap-2 py-3">
                <dt className="col-span-5 text-xs text-[#635B50] dark:text-[#9D9587]">Forecast horizons</dt>
                <dd className="col-span-7 text-right font-mono-tabular text-xs font-semibold text-[#A91E73] dark:text-[#EC72C5]">
                  1D · 5D (1W) · 21D (1M) · 3M cone
                </dd>
              </div>
              <div className="grid grid-cols-12 items-baseline gap-2 py-3">
                <dt className="col-span-5 text-xs text-[#635B50] dark:text-[#9D9587]">Evaluation rules</dt>
                <dd className="col-span-7 text-right font-mono-tabular text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                  5 deterministic · 0.1% tx cost
                </dd>
              </div>
              <div className="grid grid-cols-12 items-baseline gap-2 py-3">
                <dt className="col-span-5 text-xs text-[#635B50] dark:text-[#9D9587]">ML split embargo</dt>
                <dd className="col-span-7 text-right font-mono-tabular text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                  21 trading days purged
                </dd>
              </div>
              <div className="grid grid-cols-12 items-baseline gap-2 py-3">
                <dt className="col-span-5 text-xs text-[#635B50] dark:text-[#9D9587]">Paper account</dt>
                <dd className="col-span-7 text-right font-mono-tabular text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                  INR 10,00,000 virtual · localStorage
                </dd>
              </div>
              <div className="grid grid-cols-12 items-baseline gap-2 py-3">
                <dt className="col-span-5 text-xs text-[#635B50] dark:text-[#9D9587]">Primary data feed</dt>
                <dd className="col-span-7 text-right font-mono-tabular text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                  Yahoo NSE proxy + seed fallback
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-xs leading-relaxed text-[#635B50] dark:text-[#9D9587]">
              Pink marks forecast or AI layers. Blue marks historical series and interactive controls.
              Green and red always pair with a directional sign or arrow.
            </p>
          </div>
        </div>
      </section>

      {/* Full-Bleed Live Data Moment */}
      <section
        id="live-spread"
        className="border-b border-[rgba(28,25,21,0.14)] bg-[#FCFBF7] dark:border-[rgba(244,239,229,0.12)] dark:bg-[#1A1815]"
      >
        <div className="mx-auto max-w-[1360px] px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
          <div className="flex flex-col justify-between gap-4 border-b border-[rgba(28,25,21,0.14)] pb-5 md:flex-row md:items-end dark:border-[rgba(244,239,229,0.12)]">
            <div>
              <div className="font-mono-tabular text-xs font-semibold text-[#A91E73] dark:text-[#EC72C5]">
                LIVE COMPONENT · {demoStock.symbol} · {demoStock.sector}
              </div>
              <div className="mt-1.5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <span className="font-display text-3xl font-semibold tracking-tight text-[#1C1915] dark:text-[#F4EFE5]">
                  {demoStock.name}
                </span>
                <span className="font-mono-tabular text-xl font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                  <AnimatedNumber value={demoStock.price} formatter={(v) => formatINR(v)} />
                </span>
                <SignedDeltaText
                  value={demoStock.changePercent}
                  formatted={formatSignedPercent(demoStock.changePercent)}
                />
              </div>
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

          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <PredictionFanChart
                series={demoPrediction.series}
                technicalReference={demoTech.sma20}
                height={300}
                animateDraw={false}
              />
              <div className="mt-5 grid grid-cols-2 gap-4 border-t border-[rgba(28,25,21,0.14)] pt-4 text-xs sm:grid-cols-4 dark:border-[rgba(244,239,229,0.12)]">
                <div>
                  <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">
                    {demoHorizon} central estimate
                  </div>
                  <div className="mt-1 font-mono-tabular text-sm font-semibold text-[#A91E73] dark:text-[#EC72C5]">
                    {formatINR(demoPrediction.centralTarget)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">
                    Volatility range
                  </div>
                  <div className="mt-1 font-mono-tabular text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                    {formatINR(demoPrediction.expectedLow, 0)} to {formatINR(demoPrediction.expectedHigh, 0)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">Direction</div>
                  <div className="mt-1">
                    <DirectionIndicator direction={demoPrediction.predictedDirection} compact />
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">Confidence tier</div>
                  <div className="mt-1 font-mono-tabular text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                    {demoPrediction.confidenceTier}
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 lg:border-l lg:border-[rgba(28,25,21,0.14)] lg:pl-8 dark:lg:border-[rgba(244,239,229,0.12)]">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-display text-xl font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                  Top 5 drivers
                </h2>
                <span className="font-mono-tabular text-[11px] text-[#A91E73] dark:text-[#EC72C5]">
                  Relative weights
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#635B50] dark:text-[#9D9587]">
                Illustrative signed attributions from the local baseline series (not causal proof).
              </p>
              <div className="mt-4">
                <SignedAttributionChart contributions={demoPrediction.contributions.slice(0, 5)} />
              </div>
              <div className="mt-6 flex items-center justify-between border-t border-[rgba(28,25,21,0.14)] pt-4 text-xs dark:border-[rgba(244,239,229,0.12)]">
                <span className="text-[#635B50] dark:text-[#9D9587]">
                  Blue: Close · Pink: Forecast · Cyan: SMA20
                </span>
                <button
                  type="button"
                  onClick={() => navigate(`/predictions?symbol=${demoSymbol}`)}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 font-medium text-[#1D4ED8] hover:underline dark:text-[#60A5FA]"
                >
                  Full view
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 01. Asymmetric 4 / 8 Spread: Model Consensus vs Rules */}
      <section
        id="model-arena"
        className="border-b border-[rgba(28,25,21,0.14)] py-16 dark:border-[rgba(244,239,229,0.12)] lg:py-20"
      >
        <div className="mx-auto grid max-w-[1360px] grid-cols-1 gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-10">
          <div className="lg:col-span-4">
            <span className="font-mono-tabular text-xs font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">
              01
            </span>
            <h2 className="mt-2 font-display text-3xl font-semibold leading-tight tracking-tight text-[#1C1915] sm:text-4xl dark:text-[#F4EFE5]">
              {demoConsensus.available
                ? 'Out-of-sample probabilities, next to baselines.'
                : 'Five deterministic rules when ML artifacts are absent.'}
            </h2>
            <div className="mt-4">
              <MlStatusBadge
                status={mlState.status}
                trainedAt={mlState.trainedAt}
                ageDays={mlState.ageDays}
              />
            </div>
            <p className="mt-4 text-sm leading-relaxed text-[#474139] dark:text-[#C6BEB0]">
              {demoConsensus.available
                ? `Showing calibrated ${demoConsensus.mlHorizon} directional probabilities trained with a 21-trading-day embargo between train, validation, and test splits.`
                : 'When static JSON files are not committed to /public/models/, MarketPulse AI runs five fixed candle-based rules instead of random numbers.'}
            </p>
            <p className="mt-4 border-t border-[rgba(28,25,21,0.14)] pt-4 font-mono-tabular text-xs text-[#474139] dark:border-[rgba(244,239,229,0.12)] dark:text-[#C6BEB0]">
              {demoSymbol} ({demoConsensus.mlHorizon}): {bullVotes} bullish · {neutVotes} neutral · {bearVotes} bearish
              {demoConsensus.consensusProbUp !== null
                ? ` · Mean P(up) ${(demoConsensus.consensusProbUp * 100).toFixed(1)}%`
                : ''}
            </p>
            <button
              type="button"
              onClick={() => navigate('/models')}
              className="mt-6 inline-flex h-9 cursor-pointer items-center gap-2 rounded border border-[rgba(28,25,21,0.22)] px-4 text-xs font-semibold text-[#1C1915] transition-colors hover:border-[#1D4ED8] hover:text-[#1D4ED8] dark:border-[rgba(244,239,229,0.2)] dark:text-[#F4EFE5] dark:hover:border-[#60A5FA] dark:hover:text-[#60A5FA]"
            >
              Inspect Model Arena
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="lg:col-span-8">
            <div className="flex items-center justify-between border-b border-[rgba(28,25,21,0.14)] pb-2.5 text-xs dark:border-[rgba(244,239,229,0.12)]">
              <span className="font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                {demoSymbol} P(positive return) · {demoConsensus.mlHorizon}
              </span>
              <span className="font-mono-tabular text-[11px] text-[#635B50] dark:text-[#9D9587]">
                Vertical line = 50% coin flip
              </span>
            </div>

            <div className="mt-4 space-y-3">
              {demoConsensus.models.map((m) => {
                const pct = Math.round(m.probUp * 100);
                return (
                  <div
                    key={m.modelKey}
                    className="grid grid-cols-[135px_1fr_42px] items-center gap-3 text-xs sm:grid-cols-[200px_1fr_48px]"
                  >
                    <span className="truncate font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                      {m.modelLabel}
                    </span>
                    <div className="relative h-2 bg-[#EBE6DA] dark:bg-[#282520]">
                      <div
                        aria-hidden="true"
                        className="absolute top-0 bottom-0 left-1/2 w-px bg-[#635B50]/60 dark:bg-[#9D9587]/60"
                      />
                      <div
                        style={{ width: `${Math.max(3, pct)}%` }}
                        className={`h-full ${
                          m.source === 'baseline'
                            ? 'bg-[#1D4ED8] dark:bg-[#60A5FA]'
                            : 'bg-[#A91E73] dark:bg-[#EC72C5]'
                        }`}
                      />
                    </div>
                    <span className="text-right font-mono-tabular text-[#1C1915] dark:text-[#F4EFE5]">
                      {pct}%
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-8 overflow-x-auto border-t border-[rgba(28,25,21,0.14)] dark:border-[rgba(244,239,229,0.12)]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[rgba(28,25,21,0.14)] font-mono-tabular text-[11px] text-[#635B50] dark:border-[rgba(244,239,229,0.12)] dark:text-[#9D9587]">
                  <tr>
                    <th className="py-2.5 pr-4 font-medium">Model / Rule</th>
                    <th className="py-2.5 pr-4 font-medium">Direction</th>
                    <th className="py-2.5 pr-4 text-right font-medium">P(Up)</th>
                    <th className="py-2.5 text-right font-medium">
                      {demoConsensus.available ? 'Test Acc' : 'Hit Rate'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgba(28,25,21,0.1)] dark:divide-[rgba(244,239,229,0.08)]">
                  {demoConsensus.models.slice(0, 5).map((m) => (
                    <tr key={m.modelKey}>
                      <td className="py-2.5 pr-4">
                        <span className="font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                          {m.modelLabel}
                        </span>
                        <span className="ml-2 text-[11px] text-[#635B50] dark:text-[#9D9587]">
                          {m.family}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4">
                        <DirectionIndicator direction={m.direction} compact />
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono-tabular text-[#1C1915] dark:text-[#F4EFE5]">
                        {(m.probUp * 100).toFixed(1)}%
                      </td>
                      <td className="py-2.5 text-right font-mono-tabular text-[#474139] dark:text-[#C6BEB0]">
                        {m.testAccuracy !== null ? `${(m.testAccuracy * 100).toFixed(1)}%` : 'N/A'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* 02. Asymmetric 7 / 5 Spread (Reversed): StockMatch Ranking Ledger */}
      <section
        id="stockmatch-showcase"
        className="border-b border-[rgba(28,25,21,0.14)] bg-[#EFECE3] py-16 dark:border-[rgba(244,239,229,0.12)] dark:bg-[#1A1815] lg:py-20"
      >
        <div className="mx-auto grid max-w-[1360px] grid-cols-1 gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-10">
          <div className="order-2 lg:order-1 lg:col-span-7">
            <div className="divide-y divide-[rgba(28,25,21,0.14)] border-y border-[rgba(28,25,21,0.14)] dark:divide-[rgba(244,239,229,0.12)] dark:border-[rgba(244,239,229,0.12)]">
              {previewMatches.map((m, idx) => {
                const cone = buildVolatilityRangeForecast(m.symbol, '3M');
                return (
                  <button
                    key={m.symbol}
                    type="button"
                    onClick={() => navigate('/stockmatch')}
                    className="grid w-full cursor-pointer grid-cols-1 gap-4 py-5 text-left transition-colors hover:bg-[#E2DCCE]/60 sm:grid-cols-12 sm:items-center dark:hover:bg-[#282520]"
                  >
                    <div className="flex items-baseline gap-3 sm:col-span-5">
                      <span className="font-mono-tabular text-xs font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">
                        0{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="font-display text-lg font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                          {m.symbol}
                        </div>
                        <div className="truncate text-xs text-[#635B50] dark:text-[#9D9587]">
                          {m.sector} · {m.riskClass} risk
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2 sm:col-span-6">
                      <div className="grid grid-cols-[90px_1fr_42px] items-center gap-2 font-mono-tabular text-[11px]">
                        <span className="text-[#1D4ED8] dark:text-[#60A5FA]">Match Fit</span>
                        <div className="h-1.5 bg-[#DDD6C6] dark:bg-[#312D27]">
                          <div
                            style={{ width: `${m.matchScore}%` }}
                            className="h-full bg-[#1D4ED8] dark:bg-[#60A5FA]"
                          />
                        </div>
                        <span className="text-right font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                          {m.matchScore}
                        </span>
                      </div>
                      <div className="grid grid-cols-[90px_1fr_42px] items-center gap-2 font-mono-tabular text-[11px]">
                        <span className="text-[#A91E73] dark:text-[#EC72C5]">3M Vol Range</span>
                        <div className="h-1.5 bg-[#DDD6C6] dark:bg-[#312D27]">
                          <div
                            style={{ width: `${cone.directionalProbability}%` }}
                            className="h-full bg-[#A91E73] dark:bg-[#EC72C5]"
                          />
                        </div>
                        <span className="text-right font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                          {cone.directionalProbability}%
                        </span>
                      </div>
                    </div>

                    <div className="hidden justify-end sm:col-span-1 sm:flex">
                      <ArrowUpRight className="h-4 w-4 text-[#635B50] dark:text-[#9D9587]" aria-hidden="true" />
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-[11px] text-[#635B50] dark:text-[#9D9587]">
              Landing preview uses deterministic seed metrics. Inside /stockmatch, daily history and
              trailing 12-month dividends load from the Yahoo Finance proxy where available.
            </p>
          </div>

          <div className="order-1 lg:order-2 lg:col-span-5">
            <span className="font-mono-tabular text-xs font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">
              02
            </span>
            <h2 className="mt-2 font-display text-3xl font-semibold leading-tight tracking-tight text-[#1C1915] sm:text-4xl dark:text-[#F4EFE5]">
              Match fit is computed from your rules, not confused with a forecast.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#474139] dark:text-[#C6BEB0]">
              StockMatch ranks equities using trailing 1M, 3M, 6M, and 1Y returns, 60-day realized
              volatility, beta versus NIFTY 50, 1Y maximum drawdown, and trailing 12-month dividend
              yield. Every bar decomposes the exact points added or subtracted.
            </p>
            <button
              type="button"
              onClick={() => navigate('/stockmatch')}
              className="mt-6 inline-flex h-9 cursor-pointer items-center gap-2 rounded bg-[#1D4ED8] px-4 text-xs font-semibold text-[#FCFBF7] transition-colors hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
            >
              Open StockMatch
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* 03. Two-Column Editorial Directory (Zero Icon Cards) */}
      <section
        id="workspace-index"
        className="border-b border-[rgba(28,25,21,0.14)] py-16 dark:border-[rgba(244,239,229,0.12)] lg:py-20"
      >
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-6">
              <span className="font-mono-tabular text-xs font-semibold text-[#0E7490] dark:text-[#4CC9D6]">
                03
              </span>
              <h2 className="mt-2 font-display text-3xl font-semibold leading-tight tracking-tight text-[#1C1915] sm:text-4xl dark:text-[#F4EFE5]">
                Six research desks sharing one data boundary.
              </h2>
            </div>
            <p className="text-sm leading-relaxed text-[#474139] lg:col-span-6 dark:text-[#C6BEB0]">
              When Yahoo Finance rate-limits or Gemini is unavailable, each desk displays deterministic
              local output and labels the exact data source rather than showing blank panels or mock AI copy.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-x-12 border-t border-[rgba(28,25,21,0.14)] md:grid-cols-2 dark:border-[rgba(244,239,229,0.12)]">
            {WORKSPACE_INDEX.map((item, i) => (
              <button
                key={item.route}
                type="button"
                onClick={() => navigate(item.route)}
                className="group flex cursor-pointer items-start justify-between gap-4 border-b border-[rgba(28,25,21,0.14)] py-5 text-left transition-colors hover:bg-[#EFECE3]/60 dark:border-[rgba(244,239,229,0.12)] dark:hover:bg-[#1A1815]"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="font-mono-tabular text-[11px] text-[#635B50] dark:text-[#9D9587]">
                      03.{i + 1}
                    </span>
                    <h3 className="font-display text-lg font-semibold text-[#1C1915] group-hover:text-[#1D4ED8] dark:text-[#F4EFE5] dark:group-hover:text-[#60A5FA]">
                      {item.title}
                    </h3>
                    <span className="font-mono-tabular text-[11px] text-[#635B50] dark:text-[#9D9587]">
                      {item.fact}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#474139] dark:text-[#C6BEB0]">
                    {item.summary}
                  </p>
                </div>
                <ArrowUpRight
                  className="mt-1 h-4 w-4 shrink-0 text-[#635B50] transition-colors group-hover:text-[#1D4ED8] dark:text-[#9D9587] dark:group-hover:text-[#60A5FA]"
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 04. Accountability Ledger Strip */}
      <section
        id="risk-accountability"
        className="border-b border-[rgba(28,25,21,0.14)] py-14 dark:border-[rgba(244,239,229,0.12)]"
      >
        <div className="mx-auto grid max-w-[1360px] grid-cols-1 gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:items-center lg:px-10">
          <div className="lg:col-span-5">
            <span className="font-mono-tabular text-xs font-semibold text-[#A91E73] dark:text-[#EC72C5]">
              04
            </span>
            <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-[#1C1915] sm:text-3xl dark:text-[#F4EFE5]">
              Every forecast logged against what happened next.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#474139] dark:text-[#C6BEB0]">
              Historical demo runs and forecast-linked paper trades stay scored by directional hit
              rate, MAE, and calibration sample size so misses stay visible.
            </p>
          </div>

          <div className="grid grid-cols-2 divide-y divide-[rgba(28,25,21,0.14)] border-y border-[rgba(28,25,21,0.14)] sm:grid-cols-4 sm:divide-x sm:divide-y-0 lg:col-span-7 dark:divide-[rgba(244,239,229,0.12)] dark:border-[rgba(244,239,229,0.12)]">
            <div className="py-4 sm:px-5 sm:first:pl-0">
              <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">Demo hit rate</div>
              <div className="mt-1 font-mono-tabular text-3xl font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                {hitRatePct}%
              </div>
            </div>
            <div className="py-4 sm:px-5">
              <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">Logged runs</div>
              <div className="mt-1 font-mono-tabular text-3xl font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">
                {history.length}
              </div>
            </div>
            <div className="py-4 sm:px-5">
              <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">Rule baselines</div>
              <div className="mt-1 font-mono-tabular text-3xl font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                5
              </div>
            </div>
            <div className="py-4 sm:px-5 sm:last:pr-0">
              <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">Split embargo</div>
              <div className="mt-1 font-mono-tabular text-3xl font-semibold text-[#A91E73] dark:text-[#EC72C5]">
                21d
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Editorial Closing */}
      <section className="py-14">
        <div className="mx-auto flex max-w-[1360px] flex-col items-start justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-end lg:px-10">
          <div>
            <h2 className="font-display text-3xl font-semibold tracking-tight text-[#1C1915] sm:text-4xl dark:text-[#F4EFE5]">
              MarketPulse AI.
            </h2>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-[#474139] dark:text-[#C6BEB0]">
              See the signal. Understand the market. Educational research tool only. Not investment
              advice and not SEBI registered.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => navigate('/overview')}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded bg-[#1D4ED8] px-5 text-sm font-semibold text-[#FCFBF7] transition-colors hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
            >
              Open Workspace
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/history')}
              className="border-b border-[#1C1915]/40 pb-0.5 text-sm font-medium text-[#1C1915] hover:border-[#1D4ED8] hover:text-[#1D4ED8] dark:border-[#F4EFE5]/40 dark:text-[#F4EFE5] dark:hover:border-[#60A5FA] dark:hover:text-[#60A5FA]"
            >
              View Forecast Ledger
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[rgba(28,25,21,0.14)] bg-[#EFECE3] py-6 dark:border-[rgba(244,239,229,0.12)] dark:bg-[#1A1815]">
        <div className="mx-auto flex max-w-[1360px] flex-col items-start justify-between gap-2 px-4 text-xs text-[#635B50] sm:flex-row sm:items-center sm:px-6 lg:px-10 dark:text-[#9D9587]">
          <span>MarketPulse AI · See the signal. Understand the market.</span>
          <span>Live/delayed Yahoo NSE proxy with deterministic fallback · Not investment advice</span>
        </div>
      </footer>
    </div>
  );
};
