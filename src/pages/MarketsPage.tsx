import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  getIndexHistory,
  getMarketOverview,
  getNormalizedIndexComparison,
} from '../services/marketService';
import type { ChartStyle, TimeRange } from '../types/market';
import { formatIndexValue, formatSignedNumber, formatSignedPercent } from '../utils/formatters';
import { PageTransition, TabPillGuide } from '../components/motion/MotionPrimitives';
import { FinancialChart } from '../components/charts/FinancialChart';
import {
  MarketBreadthBar,
  NormalizedComparisonChart,
  Sparkline,
} from '../components/charts/DataVisuals';
import { DemoDisclosure, SignedDeltaText } from '../components/ui/SignalBadges';

export const MarketsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const overview = getMarketOverview();

  const initialIdx = searchParams.get('index') ?? overview.indices[0].id;
  const [selectedId, setSelectedId] = useState(initialIdx);
  const [range, setRange] = useState<TimeRange>('6M');
  const [chartStyle, setChartStyle] = useState<ChartStyle>('candlestick');
  const [compareIds, setCompareIds] = useState<string[]>([
    'nifty50',
    'banknifty',
    'niftyit',
    'niftyauto',
  ]);
  const [compareDays, setCompareDays] = useState<number>(65);

  const activeIndex = useMemo(
    () => overview.indices.find((i) => i.id === selectedId) ?? overview.indices[0],
    [overview.indices, selectedId]
  );

  const candles = useMemo(
    () => getIndexHistory(activeIndex.id, range),
    [activeIndex.id, range]
  );

  const normalizedSeries = useMemo(
    () => getNormalizedIndexComparison(compareIds, compareDays),
    [compareIds, compareDays]
  );

  const toggleCompareIndex = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((x) => x !== id)
          : prev
        : [...prev, id]
    );
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 border-b border-[rgba(11,16,32,0.08)] pb-4 sm:flex-row sm:items-end dark:border-[rgba(155,177,215,0.12)]">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#0A1020] dark:text-[#F5F7FF]">
              Markets & Benchmark Rotation
            </h1>
            <p className="mt-1 text-sm text-[#465570] dark:text-[#A5B1C7]">
              Relative Base-100 index performance, candlestick structure, and sector beta dispersion.
            </p>
          </div>
          <DemoDisclosure compact />
        </div>

        {/* Normalized Multi-Index Comparison Panel */}
        <section className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-5 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
          <div className="flex flex-col justify-between gap-3 border-b border-[rgba(11,16,32,0.08)] pb-4 lg:flex-row lg:items-center dark:border-[rgba(155,177,215,0.12)]">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                Normalized Benchmark Comparison (Base = 100)
              </h2>
              <p className="mt-0.5 text-xs text-[#6E7D96] dark:text-[#A5B1C7]">
                Compare cross-index momentum from a synchronized starting baseline.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {overview.indices.map((idx) => {
                const active = compareIds.includes(idx.id);
                return (
                  <button
                    key={idx.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleCompareIndex(idx.id)}
                    className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#3478F6]/50 bg-[#3478F6]/12 text-[#3478F6] dark:border-[#4CA5FF]/50 dark:bg-[#4CA5FF]/15 dark:text-[#4CA5FF]'
                        : 'border-[rgba(11,16,32,0.12)] text-[#6E7D96] hover:bg-[#EDF2FA] dark:border-[rgba(155,177,215,0.14)] dark:text-[#A5B1C7] dark:hover:bg-[#1A2942]'
                    }`}
                  >
                    {idx.symbol}
                  </button>
                );
              })}
              <TabPillGuide
                ariaLabel="Comparison lookback window"
                value={String(compareDays)}
                onChange={(v) => setCompareDays(Number(v))}
                options={[
                  { value: '30', label: '1M' },
                  { value: '65', label: '3M' },
                  { value: '130', label: '6M' },
                  { value: '250', label: '1Y' },
                ]}
              />
            </div>
          </div>

          <div className="mt-4">
            <NormalizedComparisonChart series={normalizedSeries} height={240} />
          </div>
        </section>

        {/* Index Selector + Dominant Candlestick Inspector */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-2.5 lg:col-span-4">
            {overview.indices.map((idx) => {
              const active = idx.id === activeIndex.id;
              return (
                <button
                  key={idx.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(idx.id);
                    setSearchParams({ index: idx.id });
                  }}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-xl border p-3.5 text-left transition-colors ${
                    active
                      ? 'border-[#3478F6]/60 bg-[#3478F6]/[0.07] dark:border-[#4CA5FF]/60 dark:bg-[#131E33]'
                      : 'border-[rgba(11,16,32,0.09)] bg-white hover:bg-[#EDF2FA] dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B] dark:hover:bg-[#131E33]'
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                      {idx.symbol}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#6E7D96] dark:text-[#A5B1C7]">
                      {idx.advancing} Adv · {idx.declining} Dec · {idx.volatilityLabel}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Sparkline values={idx.sparkline} positive={idx.change >= 0} width={56} height={24} />
                    <div className="text-right">
                      <div className="font-mono-tabular text-xs font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                        {formatIndexValue(idx.value)}
                      </div>
                      <div className="text-[11px]">
                        <SignedDeltaText
                          value={idx.changePercent}
                          formatted={formatSignedPercent(idx.changePercent)}
                        />
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}

            <div className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-4 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
              <MarketBreadthBar
                advancing={activeIndex.advancing}
                declining={activeIndex.declining}
                unchanged={activeIndex.unchanged}
              />
            </div>
          </div>

          <section className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-5 lg:col-span-8 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(11,16,32,0.08)] pb-4 dark:border-[rgba(155,177,215,0.12)]">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                  {activeIndex.symbol} — {activeIndex.name}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-mono-tabular text-lg font-bold text-[#0A1020] dark:text-[#F5F7FF]">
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
                    className="cursor-pointer font-medium text-[#C83D9A] hover:underline dark:text-[#F16BC8]"
                  >
                    Inspect AI Forecast →
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <TabPillGuide
                  ariaLabel="Index chart style"
                  value={chartStyle}
                  onChange={(v) => setChartStyle(v as ChartStyle)}
                  options={[
                    { value: 'candlestick', label: 'Candles' },
                    { value: 'area', label: 'Area' },
                    { value: 'line', label: 'Line' },
                  ]}
                />
                <TabPillGuide
                  ariaLabel="Index timeframe"
                  value={range}
                  onChange={(v) => setRange(v as TimeRange)}
                  options={[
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
              <FinancialChart
                candles={candles}
                chartStyle={chartStyle}
                indicators={{ sma20: true, ema50: true, volume: true }}
                height={380}
                label={`${activeIndex.symbol} detailed chart`}
              />
            </div>
          </section>
        </div>

        {/* Sector Participation & Rotation Ledger */}
        <section className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-5 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
          <h2 className="font-display text-base font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
            Sector Participation & Sensitivity
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[rgba(11,16,32,0.08)] text-[#6E7D96] dark:border-[rgba(155,177,215,0.12)] dark:text-[#697790]">
                <tr>
                  <th className="pb-2.5 font-medium">Sector</th>
                  <th className="pb-2.5 text-right font-medium">1D Change</th>
                  <th className="pb-2.5 text-right font-medium">Breadth (Adv/Dec)</th>
                  <th className="pb-2.5 text-right font-medium">Beta</th>
                  <th className="pb-2.5 pl-4 font-medium">Leader</th>
                  <th className="pb-2.5 font-medium">Regime Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(11,16,32,0.06)] dark:divide-[rgba(155,177,215,0.08)]">
                {overview.sectors.map((sec) => (
                  <tr
                    key={sec.id}
                    onClick={() => navigate(`/explorer?sector=${encodeURIComponent(sec.name)}`)}
                    className="cursor-pointer transition-colors hover:bg-[#EDF2FA]/70 dark:hover:bg-[#131E33]"
                  >
                    <td className="py-3 font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                      {sec.name}
                    </td>
                    <td className="py-3 text-right">
                      <SignedDeltaText
                        value={sec.changePercent}
                        formatted={formatSignedPercent(sec.changePercent)}
                      />
                    </td>
                    <td className="py-3 text-right font-mono-tabular text-[#465570] dark:text-[#A5B1C7]">
                      {sec.advancing} / {sec.declining}
                    </td>
                    <td className="py-3 text-right font-mono-tabular text-[#465570] dark:text-[#A5B1C7]">
                      {sec.beta.toFixed(2)}
                    </td>
                    <td className="py-3 pl-4 font-medium text-emerald-600 dark:text-emerald-400">
                      {sec.leadingStock.symbol} ({formatSignedPercent(sec.leadingStock.changePercent)})
                    </td>
                    <td className="py-3 text-[#6E7D96] dark:text-[#A5B1C7]">{sec.regimeNote}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </PageTransition>
  );
};
