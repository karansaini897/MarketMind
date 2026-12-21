import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ExternalLink, RefreshCw, Sparkles } from 'lucide-react';
import {
  fetchStockHistoryWithMeta,
  getIndexHistory,
  getMarketOverview,
  getNewsFeed,
  getSignalsWorthWatching,
  getStockList,
} from '../services/marketService';
import {
  requestMarketBrief,
  type GroundedSource,
  type MarketBriefData,
} from '../services/analystService';
import { useAmbientLoopActive } from '../hooks/useAmbientAllowed';
import { subscribeAmbientClock } from '../utils/ambientClock';
import type { CandlePoint, ChartStyle, TimeRange } from '../types/market';
import type { DataSourceMeta } from '../types/dataSource';
import {
  formatCompactVolume,
  formatINR,
  formatIndexValue,
  formatSignedNumber,
  formatSignedPercent,
} from '../utils/formatters';
import {
  AnimatedNumber,
  LiquidHeart,
  PageTransition,
  SignalSweepPanel,
  SkeletonHandoff,
  TabPillGuide,
} from '../components/motion/MotionPrimitives';
import { FinancialChart } from '../components/charts/FinancialChart';
import {
  MarketBreadthBar,
  SentimentTimelineChart,
  Sparkline,
} from '../components/charts/DataVisuals';
import { SectorSentimentHeatmap } from '../components/charts/SectorSentimentHeatmap';
import { normalizeDateKey } from '../services/sentiment/sentimentStore';
import type { HeadlineInput } from '../services/sentiment/types';
import {
  AISignalTag,
  DirectionIndicator,
  SignedDeltaText,
} from '../components/ui/SignalBadges';
import { useApp } from '../context/AppContext';

type MoverTab = 'gainers' | 'losers' | 'active' | 'unusual';

export const OverviewPage: React.FC = () => {
  const navigate = useNavigate();
  const { isWatchlisted, toggleWatchlist, pushToast, preferences, dataSource } = useApp();
  const overview = getMarketOverview();
  const stocks = getStockList();
  const fallbackSignals = useMemo(() => getSignalsWorthWatching(), []);
  const newsFeed = useMemo(() => getNewsFeed(), []);
  const candidateHeadlines: HeadlineInput[] = useMemo(() => {
    const expanded: HeadlineInput[] = [];
    for (const art of newsFeed) {
      const sym = art.relatedSymbols[0] ?? 'NIFTY';
      const sec = art.affectedSectors[0] ?? overview.sectors[0].name;
      expanded.push({
        id: art.id,
        symbol: sym,
        sector: sec,
        date: normalizeDateKey(art.timestamp),
        headline: art.headline,
        summary: art.summary,
        source: art.source,
      });
    }
    return expanded.slice(0, 20);
  }, [newsFeed, overview.sectors]);

  const [selectedIndexId, setSelectedIndexId] = useState(preferences.defaultIndexId || 'nifty50');
  const [range, setRange] = useState<TimeRange>('3M');
  const [chartStyle, setChartStyle] = useState<ChartStyle>('area');
  const [chartTransitioning, setChartTransitioning] = useState(false);
  const [moverTab, setMoverTab] = useState<MoverTab>('gainers');
  const [hoveredSectorId, setHoveredSectorId] = useState<string>(overview.sectors[0].id);
  const [summaryRefreshTime, setSummaryRefreshTime] = useState(overview.aiCommentary.generatedAt);
  const [sweepKey, setSweepKey] = useState(0);
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);
  const [aiBrief, setAiBrief] = useState<MarketBriefData | null>(null);
  const [briefSources, setBriefSources] = useState<GroundedSource[]>([]);
  const signalsSectionRef = React.useRef<HTMLElement>(null);
  const { active: signalsAmbientActive } = useAmbientLoopActive(signalsSectionRef, {
    disableOnMobile: true,
  });
  const [signalsHovered, setSignalsHovered] = useState(false);
  const [activeSignalIdx, setActiveSignalIdx] = useState(0);
  const signalCount = aiBrief ? aiBrief.signals.length : fallbackSignals.length;

  React.useEffect(() => {
    if (!signalsAmbientActive || signalsHovered || signalCount <= 1) return;
    let elapsed = 0;
    return subscribeAmbientClock((_now, dt) => {
      elapsed += dt;
      if (elapsed < 4500) return;
      elapsed = 0;
      setActiveSignalIdx((prev) => (prev + 1) % signalCount);
    });
  }, [signalsAmbientActive, signalsHovered, signalCount]);

  const handleGenerateBrief = async () => {
    setBriefLoading(true);
    setBriefError(null);
    const res = await requestMarketBrief({
      indices: overview.indices.map((i) => ({
        symbol: i.symbol,
        value: i.value,
        changePercent: i.changePercent,
      })),
      sectors: overview.sectors.map((s) => ({
        name: s.name,
        changePercent: s.changePercent,
        advancing: s.advancing,
        declining: s.declining,
      })),
      breadth: overview.breadth,
      dataSource: dataSource.source,
    });
    setBriefLoading(false);
    setSweepKey((k) => k + 1);
    if (res.ok) {
      setAiBrief(res.data);
      setBriefSources(res.sources ?? []);
      setSummaryRefreshTime(
        new Date(res.generatedAt ?? Date.now()).toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        }) + ' IST (Gemini)'
      );
      pushToast({
        type: 'success',
        title: 'Gemini daily brief refreshed',
        description: `Generated ${res.data.signals.length} grounded signals.`,
      });
    } else {
      setBriefError(res.error);
      pushToast({
        type: 'warning',
        title: 'AI unavailable, using deterministic scan',
        description: res.error,
      });
    }
  };

  const activeIndex = useMemo(
    () => overview.indices.find((i) => i.id === selectedIndexId) ?? overview.indices[0],
    [overview.indices, selectedIndexId]
  );

  const [liveIndexCandles, setLiveIndexCandles] = useState<CandlePoint[] | null>(null);
  const [indexHistoryMeta, setIndexHistoryMeta] = useState<DataSourceMeta | null>(null);

  useEffect(() => {
    let active = true;
    setLiveIndexCandles(null);
    setIndexHistoryMeta(null);
    fetchStockHistoryWithMeta(activeIndex.id, range).then((res) => {
      if (!active) return;
      if (res.candles.length >= 5) {
        setLiveIndexCandles(res.candles);
        setIndexHistoryMeta(res.meta);
      }
    });
    return () => {
      active = false;
    };
  }, [activeIndex.id, range]);

  const indexCandles = useMemo(
    () => liveIndexCandles ?? getIndexHistory(activeIndex.id, range),
    [liveIndexCandles, activeIndex.id, range]
  );

  const handleRangeChange = (next: TimeRange) => {
    setChartTransitioning(true);
    setRange(next);
    setTimeout(() => setChartTransitioning(false), 180);
  };

  const movers = useMemo(() => {
    const copy = [...stocks];
    if (moverTab === 'gainers') return copy.sort((a, b) => b.changePercent - a.changePercent).slice(0, 6);
    if (moverTab === 'losers') return copy.sort((a, b) => a.changePercent - b.changePercent).slice(0, 6);
    if (moverTab === 'active') return copy.sort((a, b) => b.volume - a.volume).slice(0, 6);
    return copy
      .filter((s) => s.isUnusualVolume || s.volume / s.avgVolume > 1.1)
      .sort((a, b) => b.volume / b.avgVolume - a.volume / a.avgVolume)
      .slice(0, 6);
  }, [stocks, moverTab]);

  const hoveredSector = useMemo(
    () => overview.sectors.find((s) => s.id === hoveredSectorId) ?? overview.sectors[0],
    [overview.sectors, hoveredSectorId]
  );

  return (
    <PageTransition>
      <div className="space-y-5">
        {/* Command Center Masthead */}
        <div className="flex flex-col justify-between gap-3 border-b border-[rgba(28,25,21,0.08)] pb-4 sm:flex-row sm:items-end dark:border-[rgba(244,239,229,0.12)]">
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#1C1915] dark:text-[#F4EFE5]">
                Market Command Center
              </h1>
              <AISignalTag label={overview.aiCommentary.regimeLabel} compact />
            </div>
            <p className="mt-1 text-sm text-[#474139] dark:text-[#C6BEB0]">
              See the signal. Understand the market across benchmark indices, breadth, and sector flow.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 whitespace-nowrap text-xs text-[#635B50] dark:text-[#C6BEB0]">
            <span>{overview.asOfDate}</span>
            <span aria-hidden="true">·</span>
            <span>Session: {overview.sessionStatus}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">Updated {overview.lastUpdated}</span>
          </div>
        </div>

        {/* Horizontal Market Pulse Strip (6 Benchmark Indices) */}
        <section aria-label="Market pulse indices strip">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {overview.indices.map((idx) => {
              const active = idx.id === activeIndex.id;
              const positive = idx.change >= 0;
              return (
                <button
                  key={idx.id}
                  type="button"
                  onClick={() => {
                    setSelectedIndexId(idx.id);
                    setSweepKey((k) => k + 1);
                  }}
                  className={`cursor-pointer rounded-md border p-3 text-left transition-all ${
                    active
                      ? 'border-[#2563EB]/60 bg-[#2563EB]/[0.07] dark:border-[#60A5FA]/60 dark:bg-[#282520]'
                      : 'border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] hover:border-[#2563EB]/35 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A] dark:hover:border-[#60A5FA]/35 dark:hover:bg-[#282520]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                      {idx.symbol}
                    </span>
                    <Sparkline values={idx.sparkline} positive={positive} width={52} height={20} />
                  </div>
                  <div className="mt-1.5 font-mono-tabular text-base font-bold text-[#1C1915] dark:text-[#F4EFE5]">
                    <AnimatedNumber value={idx.value} formatter={(v) => formatIndexValue(v)} />
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px]">
                    <SignedDeltaText
                      value={idx.changePercent}
                      formatted={formatSignedPercent(idx.changePercent)}
                    />
                    <span className="font-mono-tabular text-[#635B50] dark:text-[#9D9587]">
                      ({formatSignedNumber(idx.change)})
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 8 / 4 Asymmetric Command Split: Dominant Chart + Contextual Market Intelligence Rail */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 lg:col-span-8 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="flex flex-col justify-between gap-3 border-b border-[rgba(28,25,21,0.08)] pb-4 sm:flex-row sm:items-center dark:border-[rgba(244,239,229,0.12)]">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  <h2 className="font-display text-base font-semibold whitespace-nowrap shrink-0 text-[#1C1915] dark:text-[#F4EFE5]">
                    {activeIndex.symbol}
                  </h2>
                  <span className="truncate text-xs text-[#635B50] dark:text-[#C6BEB0]">
                    {activeIndex.name} · {(indexHistoryMeta?.source ?? 'demo').toUpperCase()}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-mono-tabular text-lg font-bold text-[#1C1915] dark:text-[#F4EFE5]">
                    {formatIndexValue(activeIndex.value)}
                  </span>
                  <SignedDeltaText
                    value={activeIndex.changePercent}
                    formatted={`${formatSignedNumber(activeIndex.change)} (${formatSignedPercent(
                      activeIndex.changePercent
                    )})`}
                  />
                  <button
                    type="button"
                    onClick={() => navigate(`/predictions?symbol=${encodeURIComponent(activeIndex.symbol)}`)}
                    className="cursor-pointer font-medium text-[#C83D9A] hover:underline dark:text-[#EC72C5]"
                  >
                    AI Forecast Cone →
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <TabPillGuide
                  ariaLabel="Chart style"
                  value={chartStyle}
                  onChange={(v) => setChartStyle(v as ChartStyle)}
                  options={[
                    { value: 'line', label: 'Line' },
                    { value: 'area', label: 'Area' },
                    { value: 'candlestick', label: 'Candles' },
                  ]}
                />
                <TabPillGuide
                  ariaLabel="Chart timeframe"
                  value={range}
                  onChange={(v) => handleRangeChange(v as TimeRange)}
                  options={[
                    { value: '1D', label: '1D' },
                    { value: '1W', label: '1W' },
                    { value: '1M', label: '1M' },
                    { value: '3M', label: '3M' },
                    { value: '6M', label: '6M' },
                    { value: '1Y', label: '1Y' },
                    { value: 'ALL', label: 'ALL' },
                  ]}
                />
              </div>
            </div>

            <div className="mt-4">
              <SkeletonHandoff
                loading={chartTransitioning}
                skeleton={
                  <div className="h-[380px] rounded-md bg-[#EBE6DA] dark:bg-[#282520]" />
                }
              >
                <FinancialChart
                  candles={indexCandles}
                  chartStyle={chartStyle}
                  indicators={{ volume: true, sma20: true, ema50: true }}
                  height={380}
                  label={`${activeIndex.symbol} price chart`}
                />
              </SkeletonHandoff>
            </div>

            {/* Inline Breadth + Sentiment Bar below dominant chart */}
            <div className="mt-5 grid grid-cols-1 gap-5 border-t border-[rgba(28,25,21,0.08)] pt-4 md:grid-cols-12 dark:border-[rgba(244,239,229,0.12)]">
              <div className="md:col-span-5">
                <MarketBreadthBar
                  advancing={overview.breadth.advancing}
                  declining={overview.breadth.declining}
                  unchanged={overview.breadth.unchanged}
                />
                <div className="mt-3 flex items-center justify-between text-xs">
                  <span className="text-[#635B50] dark:text-[#C6BEB0]">Session Sentiment</span>
                  <DirectionIndicator direction={overview.sentiment.overall} compact />
                </div>
              </div>
              <div className="md:col-span-7">
                <SentimentTimelineChart data={overview.sentiment.timeline} />
              </div>
            </div>
          </section>

          {/* Right Contextual Intelligence Rail */}
          <div className="flex flex-col gap-5 lg:col-span-4">
            {/* AI Regime & Commentary */}
            <SignalSweepPanel
              sweepKey={sweepKey}
              className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                      Market Regime Brief
                    </h2>
                    <AISignalTag label="AI" compact />
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
                    {activeIndex.symbol} · {activeIndex.volatilityLabel} Volatility
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleGenerateBrief()}
                  disabled={briefLoading}
                  className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#EC72C5]/45 bg-[#EC72C5]/12 px-3 text-xs font-semibold text-[#A91E73] transition-colors hover:bg-[#EC72C5]/20 disabled:opacity-60 whitespace-nowrap dark:text-[#EC72C5]"
                >
                  {briefLoading ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {briefLoading ? 'Generating...' : 'Gemini Brief'}
                </button>
              </div>

              <h3 className="mt-3 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                {aiBrief ? aiBrief.headline : overview.aiCommentary.headline}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#474139] dark:text-[#C6BEB0]">
                {aiBrief ? aiBrief.summary : overview.aiCommentary.body}
              </p>
              {briefError && (
                <p className="mt-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                  AI unavailable: showing deterministic scan below.
                </p>
              )}
              {briefSources.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {briefSources.slice(0, 3).map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                    >
                      <span className="max-w-[120px] truncate">{src.title}</span>
                      <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                    </a>
                  ))}
                </div>
              )}
              <p className="mt-3 border-t border-[rgba(28,25,21,0.08)] pt-2.5 font-mono-tabular text-[10px] text-[#635B50] dark:border-[rgba(244,239,229,0.1)] dark:text-[#9D9587]">
                Last evaluated: {summaryRefreshTime}
              </p>
            </SignalSweepPanel>

            {/* Signals Worth Watching */}
            <section
              ref={signalsSectionRef}
              onMouseEnter={() => setSignalsHovered(true)}
              onMouseLeave={() => setSignalsHovered(false)}
              data-tour="signals-panel"
              className="flex-1 rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]"
            >
              <div className="flex items-center justify-between border-b border-[rgba(28,25,21,0.08)] pb-3 dark:border-[rgba(244,239,229,0.12)]">
                <div>
                  <h2 className="font-display text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                    Signals Worth Watching
                  </h2>
                  <p className="text-[11px] text-[#635B50] dark:text-[#9D9587]">
                    {aiBrief
                      ? 'Grounded Gemini daily brief (AI-generated, not advice)'
                      : 'Deterministic fallback scan (click Gemini Brief for grounded AI)'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {briefLoading && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#635B50] dark:text-[#C6BEB0]">
                      <RefreshCw className="h-3 w-3 animate-spin" />
                      Checking Gemini...
                    </span>
                  )}
                  <AISignalTag label={aiBrief ? 'Grounded AI' : 'Fallback Scan'} compact />
                </div>
              </div>

              <div className="mt-3 divide-y divide-[rgba(28,25,21,0.07)] dark:divide-[rgba(244,239,229,0.08)]">
                  {aiBrief
                    ? aiBrief.signals.map((sig, i) => (
                        <div
                          key={`${sig.instrument}-${i}`}
                          className={`rounded-sm border-l-2 py-3 pl-2.5 transition-colors duration-500 first:pt-1.5 last:pb-1.5 ${
                            signalsAmbientActive && i === activeSignalIdx
                              ? 'border-l-[#EC72C5] bg-[#EC72C5]/[0.05]'
                              : 'border-l-transparent'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                              {sig.instrument}
                            </span>
                            <span
                              className={`font-mono-tabular text-[11px] font-medium ${
                                sig.strength === 'Strong'
                                  ? 'text-[#C83D9A] dark:text-[#EC72C5]'
                                  : sig.strength === 'Moderate'
                                    ? 'text-[#0E90A0] dark:text-[#4CC9D6]'
                                    : 'text-[#635B50] dark:text-[#9D9587]'
                              }`}
                            >
                              {sig.strength} Signal
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-medium text-[#474139] dark:text-[#F4EFE5]/90">
                            {sig.whatHappened}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
                            {sig.whyItMatters}
                          </p>
                        </div>
                      ))
                    : fallbackSignals.map((sig, i) => (
                        <button
                          key={sig.id}
                          type="button"
                          onClick={() => navigate(sig.route)}
                          className={`group w-full cursor-pointer rounded-sm border-l-2 py-3 pl-2.5 text-left transition-colors duration-500 first:pt-1.5 last:pb-1.5 ${
                            signalsAmbientActive && i === activeSignalIdx
                              ? 'border-l-[#2563EB] bg-[#2563EB]/[0.05] dark:border-l-[#60A5FA] dark:bg-[#60A5FA]/[0.06]'
                              : 'border-l-transparent'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-[#1C1915] group-hover:text-[#2563EB] dark:text-[#F4EFE5] dark:group-hover:text-[#60A5FA]">
                              {sig.instrument}
                            </span>
                            <span
                              className={`font-mono-tabular text-[11px] font-medium ${
                                sig.strength === 'Strong'
                                  ? 'text-[#C83D9A] dark:text-[#EC72C5]'
                                  : sig.strength === 'Moderate'
                                    ? 'text-[#0E90A0] dark:text-[#4CC9D6]'
                                    : 'text-[#635B50] dark:text-[#9D9587]'
                              }`}
                            >
                              {sig.strength} Signal
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-medium text-[#474139] dark:text-[#F4EFE5]/90">
                            {sig.whatHappened}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
                            {sig.whyItMatters}
                          </p>
                        </button>
                      ))}
              </div>
            </section>
          </div>
        </div>

        {/* 7 / 5 Split: Market Activity Ledger + Interactive Sector Heatmap */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 lg:col-span-7 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                Market Activity Ledger
              </h2>
              <TabPillGuide
                ariaLabel="Movers category"
                value={moverTab}
                onChange={(v) => setMoverTab(v as MoverTab)}
                options={[
                  { value: 'gainers', label: 'Gainers' },
                  { value: 'losers', label: 'Losers' },
                  { value: 'active', label: 'Most Active' },
                  { value: 'unusual', label: 'Unusual Vol' },
                ]}
              />
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[rgba(28,25,21,0.08)] text-[#635B50] dark:border-[rgba(244,239,229,0.12)] dark:text-[#9D9587]">
                  <tr>
                    <th className="pb-2.5 font-medium">Stock</th>
                    <th className="pb-2.5 text-right font-medium">Price</th>
                    <th className="pb-2.5 text-right font-medium">Change</th>
                    <th className="pb-2.5 text-right font-medium">Volume</th>
                    <th className="pb-2.5 text-right font-medium">AI Signal</th>
                    <th className="pb-2.5 text-right font-medium">Watch</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgba(28,25,21,0.06)] dark:divide-[rgba(244,239,229,0.08)]">
                  {movers.map((stk) => (
                    <tr
                      key={stk.symbol}
                      className="transition-colors hover:bg-[#EBE6DA]/70 dark:hover:bg-[#282520]"
                    >
                      <td className="py-2.5 pr-2">
                        <button
                          type="button"
                          onClick={() => navigate(`/stocks/${stk.symbol}`)}
                          className="cursor-pointer text-left"
                        >
                          <div className="font-semibold text-[#1C1915] hover:text-[#2563EB] dark:text-[#F4EFE5] dark:hover:text-[#60A5FA]">
                            {stk.symbol}
                          </div>
                          <div className="text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
                            {stk.sector}
                          </div>
                        </button>
                      </td>
                      <td className="py-2.5 text-right font-mono-tabular text-[#1C1915] dark:text-[#F4EFE5]">
                        {formatINR(stk.price)}
                      </td>
                      <td className="py-2.5 text-right">
                        <SignedDeltaText
                          value={stk.changePercent}
                          formatted={formatSignedPercent(stk.changePercent)}
                        />
                      </td>
                      <td className="py-2.5 text-right font-mono-tabular text-[#474139] dark:text-[#C6BEB0]">
                        {formatCompactVolume(stk.volume)}
                      </td>
                      <td className="py-2.5 text-right">
                        <DirectionIndicator direction={stk.predictionDirection} compact />
                      </td>
                      <td className="py-2 text-right">
                        <LiquidHeart
                          symbol={stk.symbol}
                          active={isWatchlisted(stk.symbol)}
                          onToggle={() => toggleWatchlist(stk.symbol)}
                          size={17}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-3 flex justify-end border-t border-[rgba(28,25,21,0.08)] pt-3 dark:border-[rgba(244,239,229,0.12)]">
              <button
                type="button"
                onClick={() => navigate('/explorer')}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline dark:text-[#60A5FA]"
              >
                Open full Stock Explorer
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </section>

          {/* Interactive Sector Heatmap */}
          <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 lg:col-span-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                Sector Performance Map
              </h2>
              <span className="text-[11px] text-[#635B50] dark:text-[#9D9587]">
                Hover to inspect · Click to filter
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
              {overview.sectors.map((sec) => {
                const pos = sec.changePercent >= 0;
                const selected = sec.id === hoveredSector.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onMouseEnter={() => setHoveredSectorId(sec.id)}
                    onFocus={() => setHoveredSectorId(sec.id)}
                    onClick={() => navigate(`/explorer?sector=${encodeURIComponent(sec.name)}`)}
                    className={`cursor-pointer rounded-lg border p-3 text-left transition-all ${
                      pos
                        ? 'border-emerald-500/25 bg-emerald-500/10 hover:bg-emerald-500/18'
                        : 'border-rose-500/25 bg-rose-500/10 hover:bg-rose-500/18'
                    } ${selected ? 'ring-2 ring-[#2563EB]/60 dark:ring-[#60A5FA]/60' : ''}`}
                  >
                    <div className="truncate text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                      {sec.name}
                    </div>
                    <div className="mt-1 font-mono-tabular text-sm font-bold">
                      <SignedDeltaText
                        value={sec.changePercent}
                        formatted={formatSignedPercent(sec.changePercent)}
                      />
                    </div>
                    <div className="mt-1 text-[10px] text-[#474139] dark:text-[#C6BEB0]">
                      {sec.advancing}A / {sec.declining}D
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 rounded-md border border-[rgba(28,25,21,0.08)] bg-[#EBE6DA]/70 p-4 dark:border-[rgba(244,239,229,0.12)] dark:bg-[#282520]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                  {hoveredSector.name} · Beta {hoveredSector.beta.toFixed(2)}
                </span>
                <SignedDeltaText
                  value={hoveredSector.changePercent}
                  formatted={formatSignedPercent(hoveredSector.changePercent)}
                />
              </div>
              <p className="mt-1.5 text-xs text-[#474139] dark:text-[#C6BEB0]">
                {hoveredSector.regimeNote}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-3 border-t border-[rgba(28,25,21,0.08)] pt-2.5 text-xs dark:border-[rgba(244,239,229,0.1)]">
                <div>
                  <span className="text-[11px] text-[#635B50] dark:text-[#9D9587]">Leader</span>
                  <div className="mt-0.5 font-medium text-emerald-600 dark:text-emerald-400">
                    {hoveredSector.leadingStock.symbol} (
                    {formatSignedPercent(hoveredSector.leadingStock.changePercent)})
                  </div>
                </div>
                <div>
                  <span className="text-[11px] text-[#635B50] dark:text-[#9D9587]">Laggard</span>
                  <div className="mt-0.5 font-medium text-rose-600 dark:text-rose-400">
                    {hoveredSector.weakestStock.symbol} (
                    {formatSignedPercent(hoveredSector.weakestStock.changePercent)})
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>

        <SectorSentimentHeatmap
          sectors={overview.sectors.map((s) => s.name)}
          candidateHeadlines={candidateHeadlines}
        />
      </div>
    </PageTransition>
  );
};
