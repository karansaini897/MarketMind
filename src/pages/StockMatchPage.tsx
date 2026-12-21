import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  GitCompareArrows,
  Loader2,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  buildSeedFundamentals,
  buildVolatilityRangeForecast,
  fetchStockFundamentals,
  getNewsFeed,
  getStockList,
  type FundamentalsRecord,
} from '../services/marketService';
import {
  requestMatchExplain,
  requestNewsSentiment,
  type MatchExplainData,
  type NewsSentimentItem,
} from '../services/analystService';
import type { PredictionHorizon } from '../types/market';
import {
  DEFAULT_STOCKMATCH_WEIGHTS,
  diagnoseBlockingFilter,
  findMatchAlternatives,
  normalizeWeights,
  rankStockMatches,
  type MatchCapTier,
  type MatchHorizon,
  type MatchRiskTolerance,
  type MatchStyle,
  type StockMatchFeatures,
  type StockMatchWeights,
} from '../utils/stockmatch';
import { useMlArtifacts } from '../hooks/useMlArtifacts';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { getMlForecast } from '../services/providers/mlProvider';
import { PageTransition, useMotionEnabled } from '../components/motion/MotionPrimitives';
import { StockMatchCard } from '../components/stockmatch/StockMatchCard';
import { AISignalTag } from '../components/ui/SignalBadges';
import { MlStatusBadge } from '../components/ui/MlStatusBadge';

const RISK_OPTIONS: MatchRiskTolerance[] = ['Low', 'Moderate', 'High'];
const HORIZON_OPTIONS: MatchHorizon[] = ['1W', '1M', '3M', '6M+'];
const STYLE_OPTIONS: MatchStyle[] = ['Growth', 'Stable', 'Dividend'];
const CAP_OPTIONS: MatchCapTier[] = ['Large Cap', 'Mid Cap', 'Small Cap'];
const WEIGHT_META: Array<{ key: keyof StockMatchWeights; label: string }> = [
  { key: 'sector', label: 'Sector' },
  { key: 'risk', label: 'Risk' },
  { key: 'horizon', label: 'Horizon' },
  { key: 'style', label: 'Style' },
  { key: 'capTier', label: 'Cap Tier' },
];

function mapHorizonToForecast(h: MatchHorizon): { horizon: PredictionHorizon; label: string } {
  if (h === '1W') return { horizon: '1W', label: '1W' };
  if (h === '1M') return { horizon: '1M', label: '1M' };
  if (h === '3M') return { horizon: '3M', label: '3M' };
  return { horizon: '3M', label: '3M cone' };
}

export const StockMatchPage: React.FC = () => {
  const navigate = useNavigate();
  const motionEnabled = useMotionEnabled();
  const mlState = useMlArtifacts();
  const {
    stockMatchPrefs,
    updateStockMatchPrefs,
    resetStockMatchPrefs,
    isWatchlisted,
    toggleWatchlist,
    pushToast,
    dataSource,
  } = useApp();

  const allStocks = useMemo(() => getStockList(), [dataSource.source, dataSource.asOf]);
  const allSectors = useMemo(
    () => Array.from(new Set(allStocks.map((s) => s.sector))).sort(),
    [allStocks]
  );
  const allNews = useMemo(() => getNewsFeed(), []);

  const [fundamentalsMap, setFundamentalsMap] = useState<Record<string, FundamentalsRecord>>(() => {
    const init: Record<string, FundamentalsRecord> = {};
    for (const stk of allStocks) {
      init[stk.symbol] = buildSeedFundamentals(stk.symbol);
    }
    return init;
  });
  const [fundSource, setFundSource] = useState<'live' | 'delayed' | 'seed'>('seed');
  const [fundLoading, setFundLoading] = useState(true);
  const [fundError, setFundError] = useState<string | null>(null);

  const [filtersOpenMobile, setFiltersOpenMobile] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [compareSymbols, setCompareSymbols] = useState<string[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);

  const [sentimentBySymbol, setSentimentBySymbol] = useState<Record<string, NewsSentimentItem>>({});
  const [sentimentLoadingSet, setSentimentLoadingSet] = useState<Record<string, boolean>>({});
  const [bulkSentimentLoading, setBulkSentimentLoading] = useState(false);

  const [explainByKey, setExplainByKey] = useState<Record<string, MatchExplainData>>({});
  const [explainLoadingSet, setExplainLoadingSet] = useState<Record<string, boolean>>({});
  const [aiNotice, setAiNotice] = useState<string | null>(null);

  const compareTrapRef = useFocusTrap<HTMLDivElement>({
    active: compareModalOpen && compareSymbols.length >= 2,
    onEscape: () => setCompareModalOpen(false),
  });

  const loadFundamentals = useCallback(async () => {
    setFundLoading(true);
    setFundError(null);
    const symbols = allStocks.map((s) => s.symbol);
    const res = await fetchStockFundamentals(symbols);
    setFundamentalsMap(res.records);
    setFundSource(res.source);
    if (res.source === 'seed') {
      setFundError(
        'Live fundamentals endpoint unavailable. Showing seed-derived metrics (dividend yields marked N/A).'
      );
    } else if (res.failedCount > 0) {
      setFundError(
        `${res.failedCount} of ${symbols.length} symbols fell back to seed-derived metrics.`
      );
    }
    setFundLoading(false);
  }, [allStocks]);

  useEffect(() => {
    void loadFundamentals();
  }, [loadFundamentals]);

  const featureList: StockMatchFeatures[] = useMemo(
    () =>
      allStocks.map((stk) => {
        const rec = fundamentalsMap[stk.symbol] ?? buildSeedFundamentals(stk.symbol);
        return {
          symbol: stk.symbol,
          name: stk.name,
          sector: stk.sector,
          capTier: stk.marketCapTier,
          price: rec.lastClose && rec.source !== 'seed' ? rec.lastClose : stk.price,
          avgVolume20d: rec.avgVolume20d ?? stk.avgVolume,
          trailingReturn1M: rec.trailingReturn1M,
          trailingReturn3M: rec.trailingReturn3M,
          trailingReturn6M: rec.trailingReturn6M,
          trailingReturn1Y: rec.trailingReturn1Y,
          realizedVol60d: rec.realizedVol60d,
          beta: rec.beta,
          maxDrawdown1Y: rec.maxDrawdown1Y,
          trailingDividendYield: rec.trailingDividendYield,
          source: rec.source,
        };
      }),
    [allStocks, fundamentalsMap]
  );

  const ranked = useMemo(
    () => rankStockMatches(featureList, stockMatchPrefs),
    [featureList, stockMatchPrefs]
  );
  const top10Symbols = useMemo(
    () => new Set(ranked.matches.slice(0, 10).map((m) => m.symbol)),
    [ranked.matches]
  );
  const blockingFilter = useMemo(
    () => (ranked.matches.length === 0 ? diagnoseBlockingFilter(featureList, stockMatchPrefs) : null),
    [ranked.matches.length, featureList, stockMatchPrefs]
  );

  const forecastCfg = useMemo(
    () => mapHorizonToForecast(stockMatchPrefs.horizon),
    [stockMatchPrefs.horizon]
  );

  const normWeights = useMemo(
    () => normalizeWeights(stockMatchPrefs.weights),
    [stockMatchPrefs.weights]
  );

  const toggleSector = (sector: string) => {
    const exists = stockMatchPrefs.sectors.includes(sector);
    updateStockMatchPrefs({
      sectors: exists
        ? stockMatchPrefs.sectors.filter((s) => s !== sector)
        : [...stockMatchPrefs.sectors, sector],
    });
  };

  const toggleStyle = (style: MatchStyle) => {
    const exists = stockMatchPrefs.styles.includes(style);
    updateStockMatchPrefs({
      styles: exists
        ? stockMatchPrefs.styles.filter((s) => s !== style)
        : [...stockMatchPrefs.styles, style],
    });
  };

  const toggleCap = (cap: MatchCapTier) => {
    const exists = stockMatchPrefs.capTiers.includes(cap);
    updateStockMatchPrefs({
      capTiers: exists
        ? stockMatchPrefs.capTiers.filter((c) => c !== cap)
        : [...stockMatchPrefs.capTiers, cap],
    });
  };

  const toggleCompare = (symbol: string) => {
    setCompareSymbols((prev) => {
      if (prev.includes(symbol)) return prev.filter((s) => s !== symbol);
      if (prev.length >= 3) {
        pushToast({
          type: 'warning',
          title: 'Compare limit reached',
          description: 'Select at most 3 stocks to compare side by side.',
        });
        return prev;
      }
      return [...prev, symbol];
    });
  };

  const buildArticleInputForSymbol = useCallback(
    (symbol: string, sector: string, companyName: string) => {
      const matched = allNews.find(
        (n) => n.relatedSymbols.includes(symbol) || n.affectedSectors.includes(sector)
      );
      if (matched) {
        return {
          id: symbol,
          headline: matched.headline,
          summary: matched.summary,
        };
      }
      return {
        id: symbol,
        headline: `${companyName} (${symbol}) sector context in ${sector}`,
        summary: `No direct symbol headline in baseline curated feed; evaluate neutral ${sector} positioning conservatively.`,
      };
    },
    [allNews]
  );

  const scoreSentimentForSymbols = useCallback(
    async (symbolsToScore: string[]) => {
      const targets = symbolsToScore
        .filter((s) => top10Symbols.has(s) && !sentimentBySymbol[s])
        .slice(0, 10);
      if (targets.length === 0) return;

      const loadingPatch: Record<string, boolean> = {};
      for (const s of targets) loadingPatch[s] = true;
      setSentimentLoadingSet((prev) => ({ ...prev, ...loadingPatch }));

      const articles = targets.map((sym) => {
        const match = ranked.matches.find((m) => m.symbol === sym);
        return buildArticleInputForSymbol(sym, match?.sector ?? 'Equities', match?.name ?? sym);
      });

      const res = await requestNewsSentiment(articles);
      const clearPatch: Record<string, boolean> = {};
      for (const s of targets) clearPatch[s] = false;
      setSentimentLoadingSet((prev) => ({ ...prev, ...clearPatch }));

      if (res.ok && Array.isArray(res.data?.items)) {
        setSentimentBySymbol((prev) => {
          const next = { ...prev };
          for (const item of res.data.items) {
            next[item.id.toUpperCase()] = item;
          }
          return next;
        });
        setAiNotice(null);
        pushToast({
          type: 'success',
          title: 'Sentiment updated',
          description: `Scored ${res.data.items.length} stock context item(s) via Gemini.`,
        });
      } else if (!res.ok) {
        setAiNotice(`AI unavailable: ${res.error} Showing quantitative factor scores only.`);
        pushToast({
          type: 'warning',
          title: 'AI unavailable: sentiment scoring',
          description: res.error,
        });
      }
    },
    [top10Symbols, sentimentBySymbol, ranked.matches, buildArticleInputForSymbol, pushToast]
  );

  const handleBulkScoreTop10 = async () => {
    setBulkSentimentLoading(true);
    await scoreSentimentForSymbols(ranked.matches.slice(0, 10).map((m) => m.symbol));
    setBulkSentimentLoading(false);
  };

  const handleExplainMatch = async (match: (typeof ranked.matches)[number]) => {
    const cacheKey = `${match.symbol}:${match.matchScore}:${stockMatchPrefs.riskTolerance}:${stockMatchPrefs.horizon}:${stockMatchPrefs.styles.join(',')}`;
    setExplainLoadingSet((prev) => ({ ...prev, [match.symbol]: true }));
    const res = await requestMatchExplain({
      symbol: match.symbol,
      sector: match.sector,
      matchScore: match.matchScore,
      riskClass: match.riskClass,
      components: match.components.map((c) => ({
        key: c.key,
        label: c.label,
        score: c.score,
        weight: c.weight,
        contribution: c.contribution,
      })),
      preferences: {
        sectors: stockMatchPrefs.sectors,
        riskTolerance: stockMatchPrefs.riskTolerance,
        horizon: stockMatchPrefs.horizon,
        styles: stockMatchPrefs.styles,
        capTiers: stockMatchPrefs.capTiers,
      },
    });
    setExplainLoadingSet((prev) => ({ ...prev, [match.symbol]: false }));
    if (res.ok) {
      setAiNotice(null);
      setExplainByKey((prev) => ({ ...prev, [cacheKey]: res.data }));
    } else {
      setAiNotice(`AI unavailable: ${res.error} Showing deterministic match factor bars.`);
      pushToast({
        type: 'warning',
        title: 'AI unavailable: explanation',
        description: res.error,
      });
    }
  };

  const visibleMatches = ranked.matches.slice(0, 18);

  return (
    <PageTransition>
      <div className="space-y-5">
        {/* Masthead */}
        <div className="flex flex-col justify-between gap-3 border-b border-[rgba(28,25,21,0.08)] pb-4 sm:flex-row sm:items-end dark:border-[rgba(244,239,229,0.12)]">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#1C1915] dark:text-[#F4EFE5]">
                AI StockMatch
              </h1>
              <AISignalTag label="Match vs Outlook Split" compact />
            </div>
            <p className="mt-1 text-sm text-[#474139] dark:text-[#C6BEB0]">
              Rank NIFTY 50 stocks against your sector, risk, horizon, style, and cap-tier filters.
              A high match score is not a return guarantee.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap">
            <MlStatusBadge
              status={mlState.status}
              trainedAt={mlState.trainedAt}
              ageDays={mlState.ageDays}
              compact
            />
            <span
              className={`rounded-md border px-2 py-1 font-mono-tabular text-[11px] font-medium ${
                fundSource === 'live'
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : fundSource === 'delayed'
                    ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'border-slate-300 bg-[#EBE6DA] text-slate-600 dark:border-[rgba(244,239,229,0.2)] dark:bg-[#282520] dark:text-[#C6BEB0]'
              }`}
            >
              Fundamentals: {fundSource.toUpperCase()}
            </span>
            <button
              type="button"
              onClick={() => void loadFundamentals()}
              disabled={fundLoading}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] px-2.5 text-xs font-medium text-[#1C1915] hover:bg-[#EBE6DA] disabled:opacity-50 dark:border-[rgba(244,239,229,0.16)] dark:bg-[#201E1A] dark:text-[#F4EFE5] dark:hover:bg-[#282520]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${fundLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Sticky Preference Form (Collapsible on Mobile at 390px) */}
        <section
          aria-label="StockMatch preference controls"
          className="rounded-md border border-[rgba(28,25,21,0.1)] bg-[#FCFBF7] p-4 lg:sticky lg:top-14 lg:z-20 dark:border-[rgba(244,239,229,0.15)] dark:bg-[#201E1A]"
        >
          <div className="flex items-center justify-between gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => setFiltersOpenMobile((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
              Preferences ({ranked.matches.length} matches)
              {filtersOpenMobile ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={resetStockMatchPrefs}
              className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[#635B50] hover:text-[#1C1915] dark:text-[#C6BEB0]"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>

          <div className={`${filtersOpenMobile ? 'mt-3 block' : 'hidden'} space-y-3 lg:block`}>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
              {/* Risk Tolerance */}
              <div>
                <div className="mb-1 text-[10px] font-semibold tracking-wide text-[#635B50] uppercase dark:text-[#9D9587]">
                  Risk Tolerance
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {RISK_OPTIONS.map((opt) => {
                    const active = stockMatchPrefs.riskTolerance === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => updateStockMatchPrefs({ riskTolerance: opt })}
                        className={`cursor-pointer rounded-md border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                          active
                            ? 'border-[#2563EB] bg-[#2563EB] text-white'
                            : 'border-[rgba(28,25,21,0.12)] bg-[#EFECE3] text-[#474139] hover:border-[#2563EB]/40 dark:border-[rgba(244,239,229,0.14)] dark:bg-[#1A1815] dark:text-[#C6BEB0]'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Horizon */}
              <div>
                <div className="mb-1 text-[10px] font-semibold tracking-wide text-[#635B50] uppercase dark:text-[#9D9587]">
                  Horizon
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {HORIZON_OPTIONS.map((opt) => {
                    const active = stockMatchPrefs.horizon === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => updateStockMatchPrefs({ horizon: opt })}
                        className={`cursor-pointer rounded-md border px-1.5 py-1.5 text-[11px] font-semibold transition-colors ${
                          active
                            ? 'border-[#2563EB] bg-[#2563EB] text-white'
                            : 'border-[rgba(28,25,21,0.12)] bg-[#EFECE3] text-[#474139] hover:border-[#2563EB]/40 dark:border-[rgba(244,239,229,0.14)] dark:bg-[#1A1815] dark:text-[#C6BEB0]'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Styles (multi) */}
              <div>
                <div className="mb-1 text-[10px] font-semibold tracking-wide text-[#635B50] uppercase dark:text-[#9D9587]">
                  Styles (Multi)
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {STYLE_OPTIONS.map((opt) => {
                    const active = stockMatchPrefs.styles.includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => toggleStyle(opt)}
                        className={`cursor-pointer rounded-md border px-1.5 py-1.5 text-[11px] font-semibold transition-colors ${
                          active
                            ? 'border-[#2563EB]/70 bg-[#2563EB]/15 text-[#1D5AD1] dark:border-[#60A5FA] dark:bg-[#2563EB]/25 dark:text-[#60A5FA]'
                            : 'border-[rgba(28,25,21,0.12)] bg-[#EFECE3] text-[#474139] hover:border-[#2563EB]/40 dark:border-[rgba(244,239,229,0.14)] dark:bg-[#1A1815] dark:text-[#C6BEB0]'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Cap Tiers (multi) */}
              <div>
                <div className="mb-1 text-[10px] font-semibold tracking-wide text-[#635B50] uppercase dark:text-[#9D9587]">
                  Cap Tiers
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {CAP_OPTIONS.map((opt) => {
                    const active = stockMatchPrefs.capTiers.includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => toggleCap(opt)}
                        className={`cursor-pointer rounded-md border px-1 py-1.5 text-[10px] font-semibold transition-colors ${
                          active
                            ? 'border-[#2563EB]/70 bg-[#2563EB]/15 text-[#1D5AD1] dark:border-[#60A5FA] dark:bg-[#2563EB]/25 dark:text-[#60A5FA]'
                            : 'border-[rgba(28,25,21,0.12)] bg-[#EFECE3] text-[#474139] hover:border-[#2563EB]/40 dark:border-[rgba(244,239,229,0.14)] dark:bg-[#1A1815] dark:text-[#C6BEB0]'
                        }`}
                      >
                        {opt.replace(' Cap', '')}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Sectors Row + Advanced Weights Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[rgba(28,25,21,0.08)] pt-2.5 dark:border-[rgba(244,239,229,0.12)]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[10px] font-semibold tracking-wide text-[#635B50] uppercase dark:text-[#9D9587]">
                  Sectors:
                </span>
                <button
                  type="button"
                  onClick={() => updateStockMatchPrefs({ sectors: [] })}
                  className={`cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                    stockMatchPrefs.sectors.length === 0
                      ? 'border-[#2563EB] bg-[#2563EB] text-white'
                      : 'border-[rgba(28,25,21,0.12)] text-[#474139] dark:border-[rgba(244,239,229,0.16)] dark:text-[#C6BEB0]'
                  }`}
                >
                  All
                </button>
                {allSectors.map((sec) => {
                  const active = stockMatchPrefs.sectors.includes(sec);
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => toggleSector(sec)}
                      className={`cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-[#2563EB]/70 bg-[#2563EB]/15 text-[#1D5AD1] dark:border-[#60A5FA] dark:text-[#60A5FA]'
                          : 'border-[rgba(28,25,21,0.1)] text-[#474139] hover:border-[#2563EB]/40 dark:border-[rgba(244,239,229,0.14)] dark:text-[#C6BEB0]'
                      }`}
                    >
                      {sec}
                    </button>
                  );
                })}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAdvancedOpen((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[rgba(28,25,21,0.12)] px-2.5 py-1 text-[11px] font-semibold text-[#1C1915] hover:bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.16)] dark:text-[#F4EFE5] dark:hover:bg-[#282520]"
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  Advanced Weights
                </button>
                <button
                  type="button"
                  onClick={resetStockMatchPrefs}
                  className="hidden cursor-pointer items-center gap-1 text-[11px] font-medium text-[#635B50] hover:text-[#1C1915] lg:inline-flex dark:text-[#C6BEB0] dark:hover:text-[#F4EFE5]"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              </div>
            </div>

            {/* Advanced Weight Controls */}
            <AnimatePresence initial={false}>
              {advancedOpen && (
                <motion.div
                  initial={motionEnabled ? { opacity: 0, height: 0 } : { opacity: 1 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={motionEnabled ? { opacity: 0, height: 0 } : { opacity: 0 }}
                  className="overflow-hidden border-t border-[rgba(28,25,21,0.08)] pt-3 dark:border-[rgba(244,239,229,0.12)]"
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-[#474139] dark:text-[#C6BEB0]">
                      Adjust relative factor weights. Values normalize automatically to 100%.
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateStockMatchPrefs({ weights: { ...DEFAULT_STOCKMATCH_WEIGHTS } })
                      }
                      className="cursor-pointer font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                    >
                      Reset weights to default
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    {WEIGHT_META.map(({ key, label }) => (
                      <label key={key} className="space-y-1 text-[11px]">
                        <span className="flex justify-between">
                          <span className="font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                            {label}
                          </span>
                          <span className="font-mono-tabular text-[#2563EB] dark:text-[#60A5FA]">
                            {Math.round(normWeights[key] * 100)}%
                          </span>
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={Math.round(stockMatchPrefs.weights[key] * 100)}
                          onChange={(e) =>
                            updateStockMatchPrefs({
                              weights: {
                                ...stockMatchPrefs.weights,
                                [key]: Number(e.target.value) / 100,
                              },
                            })
                          }
                          className="w-full accent-[#2563EB]"
                        />
                      </label>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>

        {/* Honest Error / Fallback Banner */}
        {fundError && (
          <div className="flex items-start gap-2.5 rounded-md border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{fundError}</span>
          </div>
        )}

        {aiNotice && (
          <div
            role="status"
            className="flex items-start justify-between gap-3 rounded-md border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{aiNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setAiNotice(null)}
              aria-label="Dismiss AI unavailable notice"
              className="shrink-0 cursor-pointer rounded p-0.5 hover:bg-amber-500/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Permanent Legend & Top-10 Sentiment Control */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#474139] dark:text-[#C6BEB0]">
            <span>
              Showing <strong className="text-[#1C1915] dark:text-[#F4EFE5]">{ranked.matches.length}</strong> matches
              {ranked.excluded.length > 0 ? ` (${ranked.excluded.length} excluded by filters)` : ''}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#2563EB] dark:bg-[#60A5FA]" />
              Match = preference fit
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#EC72C5]" />
              Outlook = realized-volatility range (not a target)
            </span>
          </div>
          {ranked.matches.length > 0 && (
            <button
              type="button"
              onClick={() => void handleBulkScoreTop10()}
              disabled={bulkSentimentLoading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#EC72C5]/45 bg-[#EC72C5]/12 px-3 py-1.5 text-[11px] font-semibold text-[#A91E73] hover:bg-[#EC72C5]/20 disabled:opacity-50 dark:text-[#EC72C5]"
            >
              {bulkSentimentLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              Score Top 10 Sentiment
            </button>
          )}
        </div>

        {/* Loading State */}
        {fundLoading && (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="shimmer-wave h-64 rounded-md border border-[rgba(28,25,21,0.08)] bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.12)] dark:bg-[#201E1A]"
              />
            ))}
          </div>
        )}

        {/* Empty State naming exact blocking filter */}
        {!fundLoading && ranked.matches.length === 0 && (
          <div className="rounded-md border border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] p-8 text-center dark:border-[rgba(244,239,229,0.14)] dark:bg-[#201E1A]">
            <AlertTriangle className="mx-auto h-7 w-7 text-amber-500" />
            <h2 className="mt-3 font-display text-lg font-bold text-[#1C1915] dark:text-[#F4EFE5]">
              {blockingFilter?.message ?? 'No stock matches your current filters.'}
            </h2>
            <p className="mt-1.5 text-xs text-[#635B50] dark:text-[#C6BEB0]">
              Adjust sectors or cap tiers above to widen the matching NSE universe.
            </p>
            <button
              type="button"
              onClick={resetStockMatchPrefs}
              className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Relax filters to default
            </button>
          </div>
        )}

        {/* Results Grid */}
        {!fundLoading && visibleMatches.length > 0 && (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {visibleMatches.map((match, idx) => {
              const outlook = buildVolatilityRangeForecast(match.symbol, forecastCfg.horizon);
              const mlFc = getMlForecast(match.symbol, forecastCfg.horizon);
              const mlOutlook =
                mlFc.available &&
                mlFc.consensusProbUp !== null &&
                mlFc.consensusDirection !== null &&
                mlFc.consensusConfidence !== null
                  ? {
                      probUp: mlFc.consensusProbUp,
                      direction: mlFc.consensusDirection,
                      confidence: mlFc.consensusConfidence,
                      sourceLabel:
                        mlFc.source === 'ml-stale'
                          ? `ML stale (${mlFc.mlHorizon})`
                          : `ML (${mlFc.mlHorizon})`,
                      isMl: true,
                    }
                  : {
                      probUp: outlook.directionalProbability / 100,
                      direction: outlook.predictedDirection,
                      confidence: outlook.confidenceTier,
                      sourceLabel: 'Baseline',
                      isMl: false,
                    };
              const alternatives = findMatchAlternatives(match, ranked.all);
              const explainCacheKey = `${match.symbol}:${match.matchScore}:${stockMatchPrefs.riskTolerance}:${stockMatchPrefs.horizon}:${stockMatchPrefs.styles.join(',')}`;
              return (
                <StockMatchCard
                  key={match.symbol}
                  rank={idx + 1}
                  result={match}
                  outlook={outlook}
                  outlookHorizonLabel={forecastCfg.label}
                  mlOutlook={mlOutlook}
                  alternatives={alternatives}
                  preferences={stockMatchPrefs}
                  sentiment={sentimentBySymbol[match.symbol]}
                  sentimentLoading={Boolean(sentimentLoadingSet[match.symbol])}
                  onScoreSentiment={() => void scoreSentimentForSymbols([match.symbol])}
                  canAutoScoreSentiment={top10Symbols.has(match.symbol)}
                  explanation={explainByKey[explainCacheKey]}
                  explainLoading={Boolean(explainLoadingSet[match.symbol])}
                  onExplain={() => void handleExplainMatch(match)}
                  watchlisted={isWatchlisted(match.symbol)}
                  onToggleWatchlist={() => toggleWatchlist(match.symbol)}
                  compared={compareSymbols.includes(match.symbol)}
                  compareDisabled={compareSymbols.length >= 3}
                  onToggleCompare={() => toggleCompare(match.symbol)}
                  onOpenStock={(sym) => navigate(`/stocks/${sym}`)}
                />
              );
            })}
          </div>
        )}

        {/* Permanent Compliance Disclaimer Banner */}
        <p className="rounded-lg border border-[rgba(28,25,21,0.08)] bg-[#EFECE3] px-4 py-2.5 text-[11px] text-[#635B50] dark:border-[rgba(244,239,229,0.12)] dark:bg-[#1A1815] dark:text-[#C6BEB0]">
          Note: A high StockMatch score measures alignment with your selected filter preferences and
          is not a return guarantee or investment recommendation. Outlook cones are statistical
          volatility bands, not price targets. Dividend yields show N/A whenever trailing 12-month
          event data is unavailable and are excluded from weighting rather than scored as zero.
        </p>

        {/* Sticky Compare Bar (when 1-3 stocks selected) */}
        <AnimatePresence>
          {compareSymbols.length > 0 && (
            <motion.div
              initial={motionEnabled ? { opacity: 0, y: 18 } : { opacity: 1 }}
              animate={{ opacity: 1, y: 0 }}
              exit={motionEnabled ? { opacity: 0, y: 18 } : { opacity: 0 }}
              className="fixed bottom-4 left-1/2 z-40 flex w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 flex-wrap items-center justify-between gap-3 rounded-md border border-[#2563EB]/50 bg-[#1A1815] px-4 py-3 text-xs text-white"
            >
              <div className="flex flex-wrap items-center gap-2">
                <GitCompareArrows className="h-4 w-4 text-[#60A5FA]" />
                <span className="font-semibold">Compare ({compareSymbols.length}/3):</span>
                {compareSymbols.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => toggleCompare(sym)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded bg-[#282520] px-2 py-0.5 font-mono-tabular text-[11px] text-[#F4EFE5] hover:bg-[#36312A]"
                  >
                    {sym}
                    <X className="h-3 w-3 text-[#9D9587]" />
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCompareSymbols([])}
                  className="cursor-pointer text-[11px] text-[#C6BEB0] hover:text-white"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setCompareModalOpen(true)}
                  disabled={compareSymbols.length < 2}
                  className="cursor-pointer rounded-md bg-[#2563EB] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#2563EB] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Open Comparison
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Inline Side-by-Side Comparison Modal (max 3 stocks) */}
        <AnimatePresence>
          {compareModalOpen && compareSymbols.length >= 2 && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              role="dialog"
              aria-modal="true"
              aria-label="StockMatch side-by-side comparison"
            >
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setCompareModalOpen(false)}
                className="fixed inset-0 bg-[#141311]/70"
              />
              <motion.div
                ref={compareTrapRef}
                tabIndex={-1}
                initial={motionEnabled ? { opacity: 0, scale: 0.96 } : { opacity: 1 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={motionEnabled ? { opacity: 0, scale: 0.96 } : { opacity: 0 }}
                className="relative z-10 w-full max-w-2xl overflow-hidden rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] p-5 focus:outline-none dark:border-[rgba(244,239,229,0.16)] dark:bg-[#201E1A]"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[rgba(28,25,21,0.08)] pb-3 dark:border-[rgba(244,239,229,0.12)]">
                  <h2 className="font-display text-base font-bold text-[#1C1915] dark:text-[#F4EFE5]">
                    StockMatch Side-by-Side Comparison
                  </h2>
                  <button
                    type="button"
                    onClick={() => setCompareModalOpen(false)}
                    aria-label="Close comparison dialog"
                    className="cursor-pointer rounded p-1 text-[#635B50] hover:text-[#1C1915] dark:text-[#C6BEB0] dark:hover:text-[#F4EFE5]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[rgba(28,25,21,0.08)] text-[10px] tracking-wide text-[#635B50] uppercase dark:border-[rgba(244,239,229,0.12)] dark:text-[#9D9587]">
                        <th className="py-2 pr-3">Metric</th>
                        {compareSymbols.map((sym) => (
                          <th key={sym} className="px-2 py-2 font-mono-tabular text-[#1C1915] dark:text-[#F4EFE5]">
                            {sym}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[rgba(28,25,21,0.06)] font-mono-tabular dark:divide-[rgba(244,239,229,0.08)]">
                      {(() => {
                        const picks = compareSymbols
                          .map((s) => ranked.all.find((r) => r.symbol === s))
                          .filter((x): x is NonNullable<typeof x> => Boolean(x));
                        const rows: Array<{ label: string; render: (r: (typeof picks)[number]) => string }> = [
                          { label: 'Match Score', render: (r) => `${r.matchScore}/100` },
                          { label: 'Risk Class', render: (r) => r.riskClass },
                          { label: 'Sector', render: (r) => r.sector },
                          { label: '60d Realized Vol', render: (r) => (r.realizedVol60d !== null ? `${r.realizedVol60d.toFixed(1)}%` : 'N/A') },
                          { label: 'Beta (vs NIFTY)', render: (r) => (r.beta !== null ? r.beta.toFixed(2) : 'N/A') },
                          { label: '3M Return', render: (r) => (r.trailingReturn3M !== null ? `${r.trailingReturn3M >= 0 ? '+' : ''}${r.trailingReturn3M.toFixed(2)}%` : 'N/A') },
                          { label: '6M Return', render: (r) => (r.trailingReturn6M !== null ? `${r.trailingReturn6M >= 0 ? '+' : ''}${r.trailingReturn6M.toFixed(2)}%` : 'N/A') },
                          { label: '1Y Max Drawdown', render: (r) => (r.maxDrawdown1Y !== null ? `-${r.maxDrawdown1Y.toFixed(1)}%` : 'N/A') },
                          { label: 'Trailing Div Yield', render: (r) => (r.trailingDividendYield !== null ? `${r.trailingDividendYield.toFixed(2)}%` : 'N/A') },
                          { label: 'Data Source', render: (r) => r.source.toUpperCase() },
                        ];
                        return rows.map((row) => (
                          <tr key={row.label}>
                            <td className="py-2 pr-3 font-sans text-[#474139] dark:text-[#C6BEB0]">{row.label}</td>
                            {picks.map((p) => (
                              <td key={`${row.label}-${p.symbol}`} className="px-2 py-2 text-[#1C1915] dark:text-[#F4EFE5]">
                                {row.render(p)}
                              </td>
                            ))}
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </PageTransition>
  );
};
