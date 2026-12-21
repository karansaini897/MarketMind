import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, Filter, GitCompare, RotateCcw, Search, X } from 'lucide-react';
import { getNormalizedStockComparison, getStockList } from '../services/marketService';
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
import { NormalizedComparisonChart, Sparkline } from '../components/charts/DataVisuals';
import { DemoDisclosure, DirectionIndicator, SignedDeltaText } from '../components/ui/SignalBadges';
import { useApp } from '../context/AppContext';

type SortField = 'marketCap' | 'price' | 'changePercent' | 'volume' | 'aiConfidence';

export const ExplorerPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isWatchlisted, toggleWatchlist, watchlist, pushToast } = useApp();
  const allStocks = getStockList();

  const initialSector = searchParams.get('sector') ?? 'All';

  const [query, setQuery] = useState('');
  const [sector, setSector] = useState(initialSector);
  const [capFilter, setCapFilter] = useState<'All' | MarketCapTier>('All');
  const [movementFilter, setMovementFilter] = useState<'All' | 'Gainers' | 'Losers'>('All');
  const [sentimentFilter, setSentimentFilter] = useState<'All' | Direction>('All');
  const [volFilter, setVolFilter] = useState<'All' | 'Low' | 'Moderate' | 'High'>('All');
  const [watchlistOnly, setWatchlistOnly] = useState(false);

  const [compareSymbols, setCompareSymbols] = useState<string[]>(['RELIANCE', 'INFY']);
  const [showComparePanel, setShowComparePanel] = useState(false);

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

  const toggleCompare = (sym: string) => {
    setCompareSymbols((prev) => {
      if (prev.includes(sym)) return prev.filter((s) => s !== sym);
      if (prev.length >= 3) {
        pushToast({
          type: 'info',
          title: 'Comparison limit reached',
          description: 'Up to 3 stocks can be normalized together. Uncheck one to swap.',
        });
        return prev;
      }
      setShowComparePanel(true);
      return [...prev, sym];
    });
  };

  const normalizedCompareSeries = useMemo(
    () => getNormalizedStockComparison(compareSymbols, 65),
    [compareSymbols]
  );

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
      <div className="space-y-5">
        <div className="flex flex-col justify-between gap-3 border-b border-[rgba(28,25,21,0.08)] pb-4 sm:flex-row sm:items-end dark:border-[rgba(244,239,229,0.12)]">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#1C1915] dark:text-[#F4EFE5]">
              Stock Discovery Workspace
            </h1>
            <p className="mt-1 text-sm text-[#474139] dark:text-[#C6BEB0]">
              Screen NSE equities, compare up to 3 tickers on a normalized Base-100 baseline, and inspect AI conviction.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowComparePanel((v) => !v)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                showComparePanel
                  ? 'border-[#2563EB]/50 bg-[#2563EB] text-white'
                  : 'border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] text-[#1C1915] hover:bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.15)] dark:bg-[#201E1A] dark:text-[#F4EFE5] dark:hover:bg-[#312D27]'
              }`}
            >
              <GitCompare className="h-3.5 w-3.5" />
              Compare ({compareSymbols.length}/3)
            </button>
            <DemoDisclosure compact />
          </div>
        </div>

        {/* Inline Normalized Comparison Drawer */}
        {showComparePanel && (
          <section className="rounded-md border border-[#2563EB]/30 bg-[#FCFBF7] p-5 dark:border-[#60A5FA]/30 dark:bg-[#201E1A]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(28,25,21,0.08)] pb-3 dark:border-[rgba(244,239,229,0.12)]">
              <div>
                <h2 className="font-display text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                  Relative Equity Comparison (3M Normalized Base = 100)
                </h2>
                <p className="text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
                  Select up to 3 rows via the Compare column below.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {compareSymbols.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => toggleCompare(sym)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[rgba(28,25,21,0.12)] bg-[#EBE6DA] px-2 py-1 font-mono-tabular text-[11px] font-medium text-[#1C1915] dark:border-[rgba(244,239,229,0.15)] dark:bg-[#282520] dark:text-[#F4EFE5]"
                  >
                    {sym}
                    <X className="h-3 w-3 text-[#9D9587]" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setShowComparePanel(false)}
                  className="ml-1 cursor-pointer text-xs text-[#635B50] hover:text-[#1C1915] dark:text-[#C6BEB0] dark:hover:text-[#F4EFE5]"
                >
                  Hide
                </button>
              </div>
            </div>
            <div className="mt-4">
              {normalizedCompareSeries.length > 0 ? (
                <NormalizedComparisonChart series={normalizedCompareSeries} height={220} />
              ) : (
                <p className="py-6 text-center text-xs text-[#635B50] dark:text-[#C6BEB0]">
                  Select at least one stock below to render its Base-100 trajectory.
                </p>
              )}
            </div>
          </section>
        )}

        {/* Search & Filter Controls */}
        <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-4 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-4">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#635B50] dark:text-[#9D9587]" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search symbol, company, sector..."
                aria-label="Filter stocks by name or ticker"
                className="h-9 w-full rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#EBE6DA]/60 pr-3 pl-9 text-xs text-[#1C1915] placeholder:text-[#635B50] focus:border-[#2563EB] focus:outline-none dark:border-[rgba(244,239,229,0.15)] dark:bg-[#282520] dark:text-[#F4EFE5] dark:placeholder:text-[#9D9587]"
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
                className="h-9 w-full rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#EBE6DA]/60 px-2.5 text-xs text-[#1C1915] focus:border-[#2563EB] focus:outline-none dark:border-[rgba(244,239,229,0.15)] dark:bg-[#282520] dark:text-[#F4EFE5]"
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
                className="h-9 w-full rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#EBE6DA]/60 px-2.5 text-xs text-[#1C1915] focus:border-[#2563EB] focus:outline-none dark:border-[rgba(244,239,229,0.15)] dark:bg-[#282520] dark:text-[#F4EFE5]"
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
                className="h-9 w-full rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#EBE6DA]/60 px-2.5 text-xs text-[#1C1915] focus:border-[#2563EB] focus:outline-none dark:border-[rgba(244,239,229,0.15)] dark:bg-[#282520] dark:text-[#F4EFE5]"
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
                    ? 'border-[#EC72C5]/60 bg-[#EC72C5]/18 text-[#C83D9A] dark:text-[#EC72C5]'
                    : 'border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] text-[#474139] hover:bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.15)] dark:bg-[#282520] dark:text-[#C6BEB0]'
                }`}
              >
                Watchlist ({watchlist.length})
              </button>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[rgba(28,25,21,0.08)] pt-3 dark:border-[rgba(244,239,229,0.1)]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs text-[#635B50] dark:text-[#C6BEB0]">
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

              <span className="ml-2 text-xs text-[#635B50] dark:text-[#C6BEB0]">AI Outlook:</span>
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

            <div className="flex items-center gap-3 text-xs text-[#635B50] dark:text-[#C6BEB0]">
              <span className="font-mono-tabular">{filtered.length} stocks matched</span>
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex cursor-pointer items-center gap-1 text-[#2563EB] hover:underline dark:text-[#60A5FA]"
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
            <div className="space-y-2 rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-4 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-11 rounded-lg bg-[#EBE6DA] dark:bg-[#282520]" />
              ))}
            </div>
          }
        >
          {pagedStocks.length === 0 ? (
            <div className="rounded-md border border-dashed border-[rgba(28,25,21,0.16)] bg-[#FCFBF7] p-10 text-center dark:border-[rgba(244,239,229,0.18)] dark:bg-[#201E1A]">
              <p className="text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                No equities match your current filter criteria
              </p>
              <p className="mt-1 text-xs text-[#635B50] dark:text-[#C6BEB0]">
                Try clearing sector, volatility, or watchlist constraints.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 cursor-pointer rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:bg-[#60A5FA]"
              >
                Reset all filters
              </button>
            </div>
          ) : (
            <section className="overflow-hidden rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[rgba(28,25,21,0.08)] bg-[#EBE6DA]/70 text-[#635B50] dark:border-[rgba(244,239,229,0.12)] dark:bg-[#282520] dark:text-[#C6BEB0]">
                    <tr>
                      <th className="px-3 py-3 text-center font-medium">Compare</th>
                      <th className="px-3 py-3 font-medium">Company</th>
                      <th className="px-3 py-3 font-medium">Symbol</th>
                      <th className="px-3 py-3 text-right font-medium">
                        <button
                          type="button"
                          onClick={() => toggleSort('price')}
                          className="cursor-pointer hover:text-[#1C1915] dark:hover:text-[#F4EFE5]"
                        >
                          Price (Sim)
                          <SortIcon field="price" />
                        </button>
                      </th>
                      <th className="px-3 py-3 text-right font-medium">
                        <button
                          type="button"
                          onClick={() => toggleSort('changePercent')}
                          className="cursor-pointer hover:text-[#1C1915] dark:hover:text-[#F4EFE5]"
                        >
                          1D Change
                          <SortIcon field="changePercent" />
                        </button>
                      </th>
                      <th className="px-3 py-3 text-right font-medium">
                        <button
                          type="button"
                          onClick={() => toggleSort('volume')}
                          className="cursor-pointer hover:text-[#1C1915] dark:hover:text-[#F4EFE5]"
                        >
                          Volume
                          <SortIcon field="volume" />
                        </button>
                      </th>
                      <th className="px-3 py-3 text-right font-medium">
                        <button
                          type="button"
                          onClick={() => toggleSort('marketCap')}
                          className="cursor-pointer hover:text-[#1C1915] dark:hover:text-[#F4EFE5]"
                        >
                          Market Cap
                          <SortIcon field="marketCap" />
                        </button>
                      </th>
                      <th className="px-3 py-3 font-medium">
                        <button
                          type="button"
                          onClick={() => toggleSort('aiConfidence')}
                          className="cursor-pointer hover:text-[#1C1915] dark:hover:text-[#F4EFE5]"
                        >
                          AI Signal
                          <SortIcon field="aiConfidence" />
                        </button>
                      </th>
                      <th className="px-3 py-3 text-right font-medium">24D Trend</th>
                      <th className="px-4 py-3 text-right font-medium">Watch</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(28,25,21,0.06)] dark:divide-[rgba(244,239,229,0.08)]">
                    {pagedStocks.map((stk) => {
                      const isCompared = compareSymbols.includes(stk.symbol);
                      return (
                        <tr
                          key={stk.symbol}
                          onClick={() => navigate(`/stocks/${stk.symbol}`)}
                          className="cursor-pointer transition-colors hover:bg-[#EBE6DA]/70 dark:hover:bg-[#282520]"
                        >
                          <td
                            className="px-3 py-3 text-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={isCompared}
                              onChange={() => toggleCompare(stk.symbol)}
                              aria-label={`Select ${stk.symbol} for comparison`}
                              className="h-3.5 w-3.5 cursor-pointer accent-[#2563EB]"
                            />
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                              {stk.name}
                            </div>
                            <div className="text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
                              {stk.sector} · {stk.marketCapTier}
                            </div>
                          </td>
                          <td className="px-3 py-3 font-mono-tabular font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                            {stk.symbol}
                          </td>
                          <td className="px-3 py-3 text-right font-mono-tabular font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                            {formatINR(stk.price)}
                          </td>
                          <td className="px-3 py-3 text-right">
                            <SignedDeltaText
                              value={stk.changePercent}
                              formatted={formatSignedPercent(stk.changePercent)}
                            />
                          </td>
                          <td className="px-3 py-3 text-right font-mono-tabular text-[#474139] dark:text-[#C6BEB0]">
                            {formatCompactVolume(stk.volume)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono-tabular text-[#474139] dark:text-[#C6BEB0]">
                            {formatMarketCapCr(stk.marketCapCr)}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-2">
                              <DirectionIndicator direction={stk.predictionDirection} compact />
                              <span className="font-mono-tabular text-[11px] text-[#C83D9A] dark:text-[#EC72C5]">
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
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-[rgba(28,25,21,0.08)] px-4 py-3 text-xs dark:border-[rgba(244,239,229,0.1)]">
                  <span className="text-[#635B50] dark:text-[#C6BEB0]">
                    Page {page} of {totalPages}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={page === 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="cursor-pointer rounded-md border border-[rgba(28,25,21,0.12)] px-2.5 py-1 disabled:opacity-40 dark:border-[rgba(244,239,229,0.14)]"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={page === totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="cursor-pointer rounded-md border border-[rgba(28,25,21,0.12)] px-2.5 py-1 disabled:opacity-40 dark:border-[rgba(244,239,229,0.14)]"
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
