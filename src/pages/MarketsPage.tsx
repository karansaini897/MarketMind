import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getIndexHistory, getMarketOverview } from '../services/marketService';
import type { ChartStyle, TimeRange } from '../types/market';
import { formatIndexValue, formatSignedNumber, formatSignedPercent } from '../utils/formatters';
import { PageTransition, TabPillGuide } from '../components/motion/MotionPrimitives';
import { FinancialChart } from '../components/charts/FinancialChart';
import { Sparkline } from '../components/charts/DataVisuals';
import { DemoDisclosure, SignedDeltaText } from '../components/ui/SignalBadges';

export const MarketsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const overview = getMarketOverview();

  const initialIdx = searchParams.get('index') ?? overview.indices[0].id;
  const [selectedId, setSelectedId] = useState(initialIdx);
  const [range, setRange] = useState<TimeRange>('6M');
  const [chartStyle, setChartStyle] = useState<ChartStyle>('candlestick');

  const activeIndex = useMemo(
    () => overview.indices.find((i) => i.id === selectedId) ?? overview.indices[0],
    [overview.indices, selectedId]
  );

  const candles = useMemo(
    () => getIndexHistory(activeIndex.id, range),
    [activeIndex.id, range]
  );

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Markets & Sectors
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Benchmark index structure, constituent breadth, and sector beta dispersion.
            </p>
          </div>
          <DemoDisclosure compact />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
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
                      ? 'border-indigo-500/60 bg-indigo-50/50 dark:border-indigo-400/50 dark:bg-indigo-500/10'
                      : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-white/8 dark:bg-[#12151B] dark:hover:bg-[#171B23]'
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      {idx.symbol}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {idx.advancing} Adv · {idx.declining} Dec · {idx.volatilityLabel}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Sparkline values={idx.sparkline} positive={idx.change >= 0} width={56} height={24} />
                    <div className="text-right">
                      <div className="font-mono-tabular text-xs font-semibold text-slate-900 dark:text-white">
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
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8 dark:border-white/8 dark:bg-[#12151B]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-white/8">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {activeIndex.symbol} — {activeIndex.name}
                </h2>
                <div className="mt-1 flex items-center gap-3 text-xs">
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
                indicators={{ sma20: true, volume: true }}
                height={360}
                label={`${activeIndex.symbol} detailed chart`}
              />
            </div>
          </section>
        </div>

        {/* Sector Table */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#12151B]">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Sector Participation & Sensitivity
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 text-slate-500 dark:border-white/8 dark:text-slate-400">
                <tr>
                  <th className="pb-2.5 font-medium">Sector</th>
                  <th className="pb-2.5 text-right font-medium">1D Change</th>
                  <th className="pb-2.5 text-right font-medium">Breadth (Adv/Dec)</th>
                  <th className="pb-2.5 text-right font-medium">Beta</th>
                  <th className="pb-2.5 font-medium pl-4">Leader</th>
                  <th className="pb-2.5 font-medium">Regime Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {overview.sectors.map((sec) => (
                  <tr
                    key={sec.id}
                    onClick={() => navigate(`/explorer?sector=${encodeURIComponent(sec.name)}`)}
                    className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                  >
                    <td className="py-3 font-semibold text-slate-900 dark:text-white">
                      {sec.name}
                    </td>
                    <td className="py-3 text-right">
                      <SignedDeltaText
                        value={sec.changePercent}
                        formatted={formatSignedPercent(sec.changePercent)}
                      />
                    </td>
                    <td className="py-3 text-right font-mono-tabular text-slate-600 dark:text-slate-300">
                      {sec.advancing} / {sec.declining}
                    </td>
                    <td className="py-3 text-right font-mono-tabular text-slate-600 dark:text-slate-300">
                      {sec.beta.toFixed(2)}
                    </td>
                    <td className="py-3 pl-4 font-medium text-emerald-600 dark:text-emerald-400">
                      {sec.leadingStock.symbol} ({formatSignedPercent(sec.leadingStock.changePercent)})
                    </td>
                    <td className="py-3 text-slate-500 dark:text-slate-400">{sec.regimeNote}</td>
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
