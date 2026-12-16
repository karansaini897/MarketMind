import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, RefreshCw } from 'lucide-react';
import {
  getIndexHistory,
  getMarketOverview,
  getStockList,
} from '../services/marketService';
import type { ChartStyle, TimeRange } from '../types/market';
import {
  formatCompactVolume,
  formatINR,
  formatIndexValue,
  formatSignedNumber,
  formatSignedPercent,
} from '../utils/formatters';
import {
  AnimatedNumber,
  ButtonToProgress,
  LiquidHeart,
  PageTransition,
  SkeletonHandoff,
  TabPillGuide,
} from '../components/motion/MotionPrimitives';
import { FinancialChart } from '../components/charts/FinancialChart';
import { SentimentTimelineChart, Sparkline } from '../components/charts/DataVisuals';
import { DemoDisclosure, DirectionIndicator, SignedDeltaText } from '../components/ui/SignalBadges';
import { useApp } from '../context/AppContext';

type MoverTab = 'gainers' | 'losers' | 'active' | 'unusual';

export const OverviewPage: React.FC = () => {
  const navigate = useNavigate();
  const { isWatchlisted, toggleWatchlist, pushToast, preferences } = useApp();
  const overview = getMarketOverview();
  const stocks = getStockList();

  const [selectedIndexId, setSelectedIndexId] = useState(preferences.defaultIndexId || 'nifty50');
  const [range, setRange] = useState<TimeRange>('3M');
  const [chartStyle, setChartStyle] = useState<ChartStyle>('area');
  const [chartTransitioning, setChartTransitioning] = useState(false);
  const [moverTab, setMoverTab] = useState<MoverTab>('gainers');
  const [hoveredSectorId, setHoveredSectorId] = useState<string>(overview.sectors[0].id);
  const [summaryRefreshTime, setSummaryRefreshTime] = useState(overview.aiCommentary.generatedAt);

  const activeIndex = useMemo(
    () => overview.indices.find((i) => i.id === selectedIndexId) ?? overview.indices[0],
    [overview.indices, selectedIndexId]
  );

  const indexCandles = useMemo(
    () => getIndexHistory(activeIndex.id, range),
    [activeIndex.id, range]
  );

  const handleRangeChange = (next: TimeRange) => {
    setChartTransitioning(true);
    setRange(next);
    setTimeout(() => setChartTransitioning(false), 180);
  };

  const movers = useMemo(() => {
    const copy = [...stocks];
    if (moverTab === 'gainers') return copy.sort((a, b) => b.changePercent - a.changePercent).slice(0, 5);
    if (moverTab === 'losers') return copy.sort((a, b) => a.changePercent - b.changePercent).slice(0, 5);
    if (moverTab === 'active') return copy.sort((a, b) => b.volume - a.volume).slice(0, 5);
    return copy
      .filter((s) => s.isUnusualVolume || s.volume / s.avgVolume > 1.1)
      .sort((a, b) => b.volume / b.avgVolume - a.volume / a.avgVolume)
      .slice(0, 5);
  }, [stocks, moverTab]);

  const hoveredSector = useMemo(
    () => overview.sectors.find((s) => s.id === hoveredSectorId) ?? overview.sectors[0],
    [overview.sectors, hoveredSectorId]
  );

  const totalBreadth =
    overview.breadth.advancing + overview.breadth.declining + overview.breadth.unchanged;
  const advPct = (overview.breadth.advancing / totalBreadth) * 100;
  const unchPct = (overview.breadth.unchanged / totalBreadth) * 100;
  const decPct = (overview.breadth.declining / totalBreadth) * 100;

  return (
    <PageTransition>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Market Overview
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Your market intelligence, all in one place.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span>{overview.asOfDate}</span>
            <span aria-hidden="true">·</span>
            <span>Session: {overview.sessionStatus}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">Updated {overview.lastUpdated}</span>
            <span aria-hidden="true">·</span>
            <DemoDisclosure compact />
          </div>
        </div>

        {/* 6 Market Indices Strip */}
        <section aria-label="Market indices">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {overview.indices.map((idx) => {
              const active = idx.id === activeIndex.id;
              const positive = idx.change >= 0;
              return (
                <button
                  key={idx.id}
                  type="button"
                  onClick={() => setSelectedIndexId(idx.id)}
                  className={`cursor-pointer rounded-xl border p-3.5 text-left transition-all ${
                    active
                      ? 'border-indigo-500/60 bg-indigo-50/40 dark:border-indigo-400/50 dark:bg-indigo-500/10'
                      : 'border-slate-200 bg-white hover:border-slate-300 dark:border-white/8 dark:bg-[#12151B] dark:hover:border-white/15'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {idx.symbol}
                    </span>
                    <Sparkline values={idx.sparkline} positive={positive} width={54} height={22} />
                  </div>
                  <div className="mt-2 font-mono-tabular text-base font-bold text-slate-900 dark:text-white">
                    <AnimatedNumber value={idx.value} formatter={(v) => formatIndexValue(v)} />
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-[11px]">
                    <SignedDeltaText
                      value={idx.changePercent}
                      formatted={formatSignedPercent(idx.changePercent)}
                    />
                    <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                      ({formatSignedNumber(idx.change)})
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Main Interactive Chart + AI Summary */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8 dark:border-white/8 dark:bg-[#12151B]">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center dark:border-white/8">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  <h2 className="text-base font-semibold whitespace-nowrap shrink-0 text-slate-900 dark:text-white">
                    {activeIndex.symbol}
                  </h2>
                  <span className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {activeIndex.name} · Simulated
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-mono-tabular text-lg font-bold text-slate-900 dark:text-white">
                    {formatIndexValue(activeIndex.value)}
                  </span>
                  <SignedDeltaText
                    value={activeIndex.changePercent}
                    formatted={`${formatSignedNumber(activeIndex.change)} (${formatSignedPercent(
                      activeIndex.changePercent
                    )})`}
                  />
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
                  <div className="h-[340px] rounded-xl bg-slate-100 dark:bg-[#181C24]" />
                }
              >
                <FinancialChart
                  candles={indexCandles}
                  chartStyle={chartStyle}
                  indicators={{ volume: true }}
                  height={340}
                  label={`${activeIndex.symbol} price chart`}
                />
              </SkeletonHandoff>
            </div>
          </section>

          {/* AI Market Summary + Breadth & Sentiment */}
          <div className="flex flex-col gap-6 lg:col-span-4">
            <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#12151B]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    AI Market Summary
                  </h2>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {overview.aiCommentary.regimeLabel} · Demo commentary
                  </p>
                </div>
                <ButtonToProgress
                  label="Refresh"
                  runningLabel="Updating"
                  doneLabel="Refreshed"
                  icon={<RefreshCw className="h-3.5 w-3.5" />}
                  onRun={() => {
                    setSummaryRefreshTime('16 Dec 2026, 15:35 IST (Demo)');
                    pushToast({
                      type: 'info',
                      title: 'AI Market Summary refreshed',
                      description: 'Evaluated simulated breadth, sector dispersion, and VIX regime.',
                    });
                  }}
                  className="min-w-[116px] h-8 px-3"
                />
              </div>

              <h3 className="mt-3 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                {overview.aiCommentary.headline}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {overview.aiCommentary.body}
              </p>
              <p className="mt-3 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-white/8 dark:text-slate-400">
                Last evaluated: {summaryRefreshTime}
              </p>
            </section>

            {/* Market Breadth & Sentiment */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#12151B]">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Market Breadth & Sentiment
              </h2>

              <div className="mt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-emerald-600 dark:text-emerald-400 font-mono-tabular">
                    Advancing {overview.breadth.advancing}
                  </span>
                  <span className="text-slate-500 font-mono-tabular">
                    Unch {overview.breadth.unchanged}
                  </span>
                  <span className="text-rose-600 dark:text-rose-400 font-mono-tabular">
                    Declining {overview.breadth.declining}
                  </span>
                </div>
                <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                  <div style={{ width: `${advPct}%` }} className="bg-emerald-500" />
                  <div style={{ width: `${unchPct}%` }} className="bg-slate-400" />
                  <div style={{ width: `${decPct}%` }} className="bg-rose-500" />
                </div>
              </div>

              <div className="mt-4 border-t border-slate-100 pt-3.5 dark:border-white/8">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Overall Sentiment</span>
                  <DirectionIndicator direction={overview.sentiment.overall} />
                </div>
                <SentimentTimelineChart data={overview.sentiment.timeline} />
              </div>
            </section>
          </div>
        </div>

        {/* Top Movers + Sector Performance Heatmap */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Top Movers */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 dark:border-white/8 dark:bg-[#12151B]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Top Movers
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
                <thead className="border-b border-slate-100 text-slate-500 dark:border-white/8 dark:text-slate-400">
                  <tr>
                    <th className="pb-2.5 font-medium">Stock</th>
                    <th className="pb-2.5 text-right font-medium">Price</th>
                    <th className="pb-2.5 text-right font-medium">Change</th>
                    <th className="pb-2.5 text-right font-medium">Volume</th>
                    <th className="pb-2.5 text-right font-medium">Watch</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {movers.map((stk) => (
                    <tr
                      key={stk.symbol}
                      className="transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                    >
                      <td className="py-2.5 pr-2">
                        <button
                          type="button"
                          onClick={() => navigate(`/stocks/${stk.symbol}`)}
                          className="cursor-pointer text-left"
                        >
                          <div className="font-semibold text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400">
                            {stk.symbol}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {stk.sector}
                          </div>
                        </button>
                      </td>
                      <td className="py-2.5 text-right font-mono-tabular text-slate-900 dark:text-slate-100">
                        {formatINR(stk.price)}
                      </td>
                      <td className="py-2.5 text-right">
                        <SignedDeltaText
                          value={stk.changePercent}
                          formatted={formatSignedPercent(stk.changePercent)}
                        />
                      </td>
                      <td className="py-2.5 text-right font-mono-tabular text-slate-500 dark:text-slate-400">
                        {formatCompactVolume(stk.volume)}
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

            <div className="mt-3 flex justify-end border-t border-slate-100 pt-3 dark:border-white/8">
              <button
                type="button"
                onClick={() => navigate('/explorer')}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Open full Stock Explorer
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </section>

          {/* Interactive Sector Heatmap */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 dark:border-white/8 dark:bg-[#12151B]">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Sector Heatmap
              </h2>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Hover for details · Click to filter stocks
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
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
                    } ${selected ? 'ring-2 ring-indigo-500/60' : ''}`}
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      {sec.name}
                    </div>
                    <div className="mt-1 font-mono-tabular text-sm font-bold">
                      <SignedDeltaText
                        value={sec.changePercent}
                        formatted={formatSignedPercent(sec.changePercent)}
                      />
                    </div>
                    <div className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                      {sec.advancing} Adv · {sec.declining} Dec
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Hovered Sector Inspector */}
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/8 dark:bg-[#161A22]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  {hoveredSector.name} Sector Breakdown
                </span>
                <SignedDeltaText
                  value={hoveredSector.changePercent}
                  formatted={formatSignedPercent(hoveredSector.changePercent)}
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                {hoveredSector.regimeNote}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-200/80 pt-2.5 text-xs dark:border-white/8">
                <div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Leading</span>
                  <div className="mt-0.5 font-medium text-emerald-600 dark:text-emerald-400">
                    {hoveredSector.leadingStock.symbol} (
                    {formatSignedPercent(hoveredSector.leadingStock.changePercent)})
                  </div>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Weakest</span>
                  <div className="mt-0.5 font-medium text-rose-600 dark:text-rose-400">
                    {hoveredSector.weakestStock.symbol} (
                    {formatSignedPercent(hoveredSector.weakestStock.changePercent)})
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </PageTransition>
  );
};
