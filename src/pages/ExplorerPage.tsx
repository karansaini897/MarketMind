import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, Filter, RotateCcw, Search } from 'lucide-react';
import { getStockList } from '../services/marketService';
import type { Direction, MarketCapTier } from '../types/market';
import {
  formatCompactVolume,
  formatINR,
  formatMarketCapCr,
  formatSignedPercent,
} from '../utils/formatters';
import {
  LiquidHeart,
  PageTransition,
  SkeletonHandoff,
  TabPillGuide,
} from '../components/motion/MotionPrimitives';
import { Sparkline } from '../components/charts/DataVisuals';
import { DemoDisclosure, DirectionIndicator, SignedDeltaText } from '../components/ui/SignalBadges';
import { useApp } from '../context/AppContext';

type SortField = 'marketCap' | 'price' | 'changePercent' | 'volume' | 'aiConfidence';

export const ExplorerPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isWatchlisted, toggleWatchlist, watchlist } = useApp();
  const allStocks = getStockList();

  const initialSector = searchParams.get('sector') ?? 'All';

  const [query, setQuery] = useState('');
  const [sector, setSector] = useState(initialSector);
  const [capFilter, setCapFilter] = useState<'All' | MarketCapTier>('All');
  const [movementFilter, setMovementFilter] = useState<'All' | 'Gainers' | 'Losers'>('All');
  const [sentimentFilter, setSentimentFilter] = useState<'All' | Direction>('All');
  const [volFilter, setVolFilter] = useState<'All' | 'Low' | 'Moderate' | 'High'>('All');
  const [watchlistOnly, setWatchlistOnly] = useState(false);

  const [sortBy, setSortBy] = useState<SortField>('marketCap');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const [filtering, setFiltering] = useState(false);

  const sectors = useMemo(
    () => ['All', ...Array.from(new Set(allStocks.map((s) => s.sector))).sort()],
    [allStocks]
  );

  const triggerBriefHandoff = () => {
    setFiltering(true);
    setPage(1);
    setTimeout(() => setFiltering(false), 160);
  };

  const resetFilters = () => {
    setQuery('');
    setSector('All');
    setCapFilter('All');
    setMovementFilter('All');
    setSentimentFilter('All');
    setVolFilter('All');
    setWatchlistOnly(false);
    setPage(1);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allStocks
      .filter((s) => {
        if (q) {
          const hit =
            s.symbol.toLowerCase().includes(q) ||
            s.name.toLowerCase().includes(q) ||
            s.sector.toLowerCase().includes(q) ||
            s.industry.toLowerCase().includes(q);
          if (!hit) return false;
        }
        if (sector !== 'All' && s.sector !== sector) return false;
        if (capFilter !== 'All' && s.marketCapTier !== capFilter) return false;
        if (movementFilter === 'Gainers' && s.changePercent <= 0) return false;
        if (movementFilter === 'Losers' && s.changePercent >= 0) return false;
        if (sentimentFilter !== 'All' && s.aiSentiment !== sentimentFilter) return false;
        if (volFilter === 'Low' && s.volatilityAnnualized >= 18) return false;
        if (
          volFilter === 'Moderate' &&
          (s.volatilityAnnualized < 18 || s.volatilityAnnualized > 24)
        ) {
          return false;
        }
        if (volFilter === 'High' && s.volatilityAnnualized <= 24) return false;
        if (watchlistOnly && !watchlist.includes(s.symbol)) return false;
        return true;
      })
      .sort((a, b) => {
        const mult = sortAsc ? 1 : -1;
        switch (sortBy) {
          case 'price':
            return (a.price - b.price) * mult;
          case 'changePercent':
            return (a.changePercent - b.changePercent) * mult;
          case 'volume':
            return (a.volume - b.volume) * mult;
          case 'aiConfidence':
            return (a.aiConfidenceScore - b.aiConfidenceScore) * mult;
          default:
            return (a.marketCapCr - b.marketCapCr) * mult;
        }
      });
  }, [
    allStocks,
    query,
    sector,
    capFilter,
    movementFilter,
    sentimentFilter,
    volFilter,
    watchlistOnly,
    watchlist,
    sortBy,
    sortAsc,
  ]);

  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pagedStocks = filtered.slice((page - 1) * pageSize, page * pageSize);

  const toggleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortAsc((v) => !v);
    } else {
      setSortBy(field);
      setSortAsc(false);
    }
  };

  const SortIcon: React.FC<{ field: SortField }> = ({ field }) =>
    sortBy === field ? (
      sortAsc ? (
        <ArrowUp className="inline h-3 w-3 ml-1" />
      ) : (
        <ArrowDown className="inline h-3 w-3 ml-1" />
      )
    ) : null;

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Stock Explorer
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Screen NSE large and mid-cap equities across momentum, volatility, and AI outlook.
            </p>
          </div>
          <DemoDisclosure compact />
        </div>

        {/* Search & Filter Controls */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-white/8 dark:bg-[#12151B]">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-4">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search symbol, company, sector..."
                aria-label="Filter stocks by name or ticker"
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#181C24] dark:text-slate-100"
              />
            </div>

            <div className="md:col-span-2">
              <select
                aria-label="Filter by sector"
                value={sector}
                onChange={(e) => {
                  setSector(e.target.value);
                  triggerBriefHandoff();
                }}
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#181C24] dark:text-slate-100"
              >
                {sectors.map((s) => (
                  <option key={s} value={s}>
                    {s === 'All' ? 'All Sectors' : s}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                aria-label="Filter by market cap"
                value={capFilter}
                onChange={(e) => {
                  setCapFilter(e.target.value as 'All' | MarketCapTier);
                  triggerBriefHandoff();
                }}
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#181C24] dark:text-slate-100"
              >
                <option value="All">All Market Caps</option>
                <option value="Large Cap">Large Cap</option>
                <option value="Mid Cap">Mid Cap</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                aria-label="Filter by volatility"
                value={volFilter}
                onChange={(e) => {
                  setVolFilter(e.target.value as 'All' | 'Low' | 'Moderate' | 'High');
                  triggerBriefHandoff();
                }}
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#181C24] dark:text-slate-100"
              >
                <option value="All">All Volatility</option>
                <option value="Low">Low (&lt;18%)</option>
                <option value="Moderate">Moderate (18-24%)</option>
                <option value="High">High (&gt;24%)</option>
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 md:col-span-2">
              <button
                type="button"
                onClick={() => {
                  setWatchlistOnly((v) => !v);
                  setPage(1);
                }}
                className={`h-9 cursor-pointer rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                  watchlistOnly
                    ? 'border-indigo-500 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-[#181C24] dark:text-slate-300'
                }`}
              >
                Watchlist ({watchlist.length})
              </button>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-white/8">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                <Filter className="h-3.5 w-3.5" />
                Movement:
              </span>
              <TabPillGuide
                ariaLabel="Filter by price movement"
                value={movementFilter}
                onChange={(v) => {
                  setMovementFilter(v as 'All' | 'Gainers' | 'Losers');
                  triggerBriefHandoff();
                }}
                options={[
                  { value: 'All', label: 'All' },
                  { value: 'Gainers', label: 'Gainers' },
                  { value: 'Losers', label: 'Losers' },
                ]}
              />

              <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">AI Outlook:</span>
              <TabPillGuide
                ariaLabel="Filter by AI sentiment"
                value={sentimentFilter}
                onChange={(v) => {
                  setSentimentFilter(v as 'All' | Direction);
                  triggerBriefHandoff();
                }}
                options={[
                  { value: 'All', label: 'All' },
                  { value: 'Bullish', label: 'Bullish' },
                  { value: 'Neutral', label: 'Neutral' },
                  { value: 'Bearish', label: 'Bearish' },
                ]}
              />
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono-tabular">{filtered.length} stocks matched</span>
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex cursor-pointer items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-400"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            </div>
          </div>
        </section>

        {/* Stock Table with SkeletonHandoff */}
        <SkeletonHandoff
          loading={filtering}
          skeleton={
            <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-white/8 dark:bg-[#12151B]">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-11 rounded-lg bg-slate-100 dark:bg-[#181C24]"
                />
              ))}
            </div>
          }
        >
          {pagedStocks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-white/10 dark:bg-[#12151B]">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                No equities match your current filter criteria
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Try clearing sector, volatility, or watchlist constraints.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 cursor-pointer rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
              >
                Reset all filters
              </button>
            </div>
          ) : (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-white/8 dark:bg-[#12151B]">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-500 dark:border-white/8 dark:bg-[#161A22] dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-medium">Company</th>
                      <th className="px-3 py-3 font-medium">Symbol</th>
                      <th className="px-3 py-3 text-right font-medium">
                        <button
                          type="button"
                          onClick={() => toggleSort('price')}
                          className="cursor-pointer hover:text-slate-900 dark:hover:text-white"
                        >
                          Price (Sim)
                          <SortIcon field="price" />
                        </button>
                      </th>
                      <th className="px-3 py-3 text-right font-medium">
                        <button
                          type="button"
                          onClick={() => toggleSort('changePercent')}
                          className="cursor-pointer hover:text-slate-900 dark:hover:text-white"
                        >
                          1D Change
                          <SortIcon field="changePercent" />
                        </button>
                      </th>
                      <th className="px-3 py-3 text-right font-medium">
                        <button
                          type="button"
                          onClick={() => toggleSort('volume')}
                          className="cursor-pointer hover:text-slate-900 dark:hover:text-white"
                        >
                          Volume
                          <SortIcon field="volume" />
                        </button>
                      </th>
                      <th className="px-3 py-3 text-right font-medium">
                        <button
                          type="button"
                          onClick={() => toggleSort('marketCap')}
                          className="cursor-pointer hover:text-slate-900 dark:hover:text-white"
                        >
                          Market Cap
                          <SortIcon field="marketCap" />
                        </button>
                      </th>
                      <th className="px-3 py-3 font-medium">
                        <button
                          type="button"
                          onClick={() => toggleSort('aiConfidence')}
                          className="cursor-pointer hover:text-slate-900 dark:hover:text-white"
                        >
                          AI Outlook
                          <SortIcon field="aiConfidence" />
                        </button>
                      </th>
                      <th className="px-3 py-3 text-right font-medium">24D Trend</th>
                      <th className="px-4 py-3 text-right font-medium">Watch</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    {pagedStocks.map((stk) => (
                      <tr
                        key={stk.symbol}
                        onClick={() => navigate(`/stocks/${stk.symbol}`)}
                        className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {stk.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {stk.sector} · {stk.marketCapTier}
                          </div>
                        </td>
                        <td className="px-3 py-3 font-mono-tabular font-semibold text-indigo-600 dark:text-indigo-400">
                          {stk.symbol}
                        </td>
                        <td className="px-3 py-3 text-right font-mono-tabular font-medium text-slate-900 dark:text-slate-100">
                          {formatINR(stk.price)}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <SignedDeltaText
                            value={stk.changePercent}
                            formatted={formatSignedPercent(stk.changePercent)}
                          />
                        </td>
                        <td className="px-3 py-3 text-right font-mono-tabular text-slate-600 dark:text-slate-300">
                          {formatCompactVolume(stk.volume)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono-tabular text-slate-600 dark:text-slate-300">
                          {formatMarketCapCr(stk.marketCapCr)}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2">
                            <DirectionIndicator direction={stk.predictionDirection} compact />
                            <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                              {stk.aiConfidenceScore}%
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right">
                          <div className="inline-flex justify-end">
                            <Sparkline
                              values={stk.sparkline}
                              positive={stk.change >= 0}
                              width={72}
                              height={24}
                            />
                          </div>
                        </td>
                        <td
                          className="px-4 py-2 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <LiquidHeart
                            symbol={stk.symbol}
                            active={isWatchlisted(stk.symbol)}
                            onToggle={() => toggleWatchlist(stk.symbol)}
                            size={18}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs dark:border-white/8">
                  <span className="text-slate-500 dark:text-slate-400">
                    Page {page} of {totalPages}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={page === 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="cursor-pointer rounded-md border border-slate-200 px-2.5 py-1 disabled:opacity-40 dark:border-white/10"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={page === totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="cursor-pointer rounded-md border border-slate-200 px-2.5 py-1 disabled:opacity-40 dark:border-white/10"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
        </SkeletonHandoff>
      </div>
    </PageTransition>
  );
};
