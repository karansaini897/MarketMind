import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Compass,
  Newspaper,
  Search,
  TrendingUp,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { getMarketIndices, getNewsFeed, getStockList } from '../../services/marketService';
import { formatINR, formatIndexValue, formatSignedPercent } from '../../utils/formatters';
import { useMotionEnabled } from '../motion/MotionPrimitives';

interface PaletteItem {
  id: string;
  group: 'Stocks' | 'Indices' | 'Sections' | 'News Topics';
  title: string;
  subtitle: string;
  meta?: string;
  route: string;
  searchKey: string;
}

const DASHBOARD_SECTIONS: PaletteItem[] = [
  {
    id: 'sec-overview',
    group: 'Sections',
    title: 'Market Overview',
    subtitle: 'Indices, breadth, sector heatmap, and AI summary',
    route: '/overview',
    searchKey: 'overview dashboard nifty sensex summary',
  },
  {
    id: 'sec-markets',
    group: 'Sections',
    title: 'Markets & Sectors',
    subtitle: 'Index deep dive and sector rotation',
    route: '/markets',
    searchKey: 'markets sectors indices breadth',
  },
  {
    id: 'sec-explorer',
    group: 'Sections',
    title: 'Stock Explorer',
    subtitle: 'Filter and sort NSE/BSE equities',
    route: '/explorer',
    searchKey: 'stock explorer screener table',
  },
  {
    id: 'sec-predictions',
    group: 'Sections',
    title: 'AI Predictions',
    subtitle: 'Multi-horizon forecasts, uncertainty cones, and XAI attribution',
    route: '/predictions',
    searchKey: 'ai predictions forecast horizon confidence explainable',
  },
  {
    id: 'sec-news',
    group: 'Sections',
    title: 'News Intelligence',
    subtitle: 'Simulated headlines, sentiment timeline, and event impact map',
    route: '/news',
    searchKey: 'news intelligence sentiment rbi macro',
  },
  {
    id: 'sec-models',
    group: 'Sections',
    title: 'Model Arena',
    subtitle: 'Compare 7 ML/DL architectures and disagreement signals',
    route: '/models',
    searchKey: 'model arena xgboost lstm transformer ensemble disagreement',
  },
  {
    id: 'sec-risk',
    group: 'Sections',
    title: 'Risk Intelligence',
    subtitle: 'VaR, CVaR, drawdown, Sharpe, Sortino, and correlations',
    route: '/risk',
    searchKey: 'risk intelligence volatility var drawdown sharpe correlation',
  },
  {
    id: 'sec-simulator',
    group: 'Sections',
    title: 'Scenario Simulator',
    subtitle: 'Macro stress tests on rates, crude oil, inflation, and FX',
    route: '/simulator',
    searchKey: 'scenario simulator stress test interest rates oil inflation',
  },
  {
    id: 'sec-portfolio',
    group: 'Sections',
    title: 'Portfolio Lab',
    subtitle: 'Holdings builder, sector allocation, and diversification score',
    route: '/portfolio',
    searchKey: 'portfolio lab holdings allocation diversification',
  },
  {
    id: 'sec-history',
    group: 'Sections',
    title: 'Prediction History',
    subtitle: 'Historical forecast calibration, MAE, RMSE, and audit log',
    route: '/history',
    searchKey: 'prediction history accountability mae rmse accuracy',
  },
  {
    id: 'sec-settings',
    group: 'Sections',
    title: 'Settings & Documentation',
    subtitle: 'Theme, motion preferences, watchlist, and data mode',
    route: '/settings',
    searchKey: 'settings theme preferences watchlist help docs',
  },
];

export const CommandPalette: React.FC = () => {
  const { commandOpen, setCommandOpen, recentSearches, addRecentSearch } = useApp();
  const motionEnabled = useMotionEnabled();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const allItems = useMemo<PaletteItem[]>(() => {
    const stocks: PaletteItem[] = getStockList().map((s) => ({
      id: `stk-${s.symbol}`,
      group: 'Stocks',
      title: `${s.symbol} — ${s.name}`,
      subtitle: `${s.sector} · ${s.industry}`,
      meta: `${formatINR(s.price)} (${formatSignedPercent(s.changePercent)})`,
      route: `/stocks/${s.symbol}`,
      searchKey: `${s.symbol} ${s.name} ${s.sector} ${s.industry}`.toLowerCase(),
    }));

    const indices: PaletteItem[] = getMarketIndices().map((idx) => ({
      id: `idx-${idx.id}`,
      group: 'Indices',
      title: idx.symbol,
      subtitle: idx.name,
      meta: `${formatIndexValue(idx.value)} (${formatSignedPercent(idx.changePercent)})`,
      route: `/markets?index=${idx.id}`,
      searchKey: `${idx.symbol} ${idx.name}`.toLowerCase(),
    }));

    const newsTopics: PaletteItem[] = getNewsFeed().map((n) => ({
      id: `news-${n.id}`,
      group: 'News Topics',
      title: n.headline,
      subtitle: `${n.category} · ${n.sentiment} Sentiment`,
      route: `/news?article=${n.id}`,
      searchKey: `${n.headline} ${n.category} ${n.relatedSymbols.join(' ')}`.toLowerCase(),
    }));

    return [...stocks, ...indices, ...DASHBOARD_SECTIONS, ...newsTopics];
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // Suggested items + recent searches prioritized
      const recentMatched = recentSearches
        .map((r) => allItems.find((item) => item.title.startsWith(r)))
        .filter((x): x is PaletteItem => Boolean(x));
      const suggested = [
        ...recentMatched,
        ...DASHBOARD_SECTIONS.slice(0, 4),
        ...allItems.filter((i) => i.group === 'Stocks').slice(0, 4),
      ];
      const seen = new Set<string>();
      return suggested.filter((item) => {
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });
    }
    return allItems.filter((item) => item.searchKey.includes(q)).slice(0, 12);
  }, [query, allItems, recentSearches]);

  useEffect(() => {
    if (commandOpen) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [commandOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen(!commandOpen);
      } else if (e.key === '/' && !isInput && !commandOpen) {
        e.preventDefault();
        setCommandOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandOpen, setCommandOpen]);

  const selectItem = (item: PaletteItem) => {
    if (item.group === 'Stocks') {
      const sym = item.title.split(' ')[0];
      addRecentSearch(sym);
    }
    setCommandOpen(false);
    navigate(item.route);
  };

  const groupIcon = (group: PaletteItem['group']) => {
    switch (group) {
      case 'Stocks':
        return <TrendingUp className="h-3.5 w-3.5 text-indigo-500" />;
      case 'Indices':
        return <Activity className="h-3.5 w-3.5 text-emerald-500" />;
      case 'News Topics':
        return <Newspaper className="h-3.5 w-3.5 text-amber-500" />;
      default:
        return <Compass className="h-3.5 w-3.5 text-slate-400" />;
    }
  };

  return (
    <AnimatePresence>
      {commandOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-16 sm:pt-24"
          role="dialog"
          aria-modal="true"
          aria-label="Global market command search"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCommandOpen(false)}
            className="fixed inset-0 bg-black/55 backdrop-blur-xs"
          />

          <motion.div
            initial={motionEnabled ? { opacity: 0, scale: 0.96, y: -10 } : { opacity: 1 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={motionEnabled ? { opacity: 0, scale: 0.96, y: -10 } : { opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/12 dark:bg-[#141820]"
          >
            <div className="flex items-center border-b border-slate-200 px-4 dark:border-white/10">
              <Search className="h-4 w-4 shrink-0 text-slate-400" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setCommandOpen(false);
                  } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActiveIndex((i) => Math.max(0, i - 1));
                  } else if (e.key === 'Enter' && filtered[activeIndex]) {
                    e.preventDefault();
                    selectItem(filtered[activeIndex]);
                  }
                }}
                placeholder="Search stocks, NIFTY indices, pages, or news topics..."
                aria-label="Search commands"
                className="h-12 w-full bg-transparent px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => setCommandOpen(false)}
                aria-label="Close command palette"
                className="rounded-md p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!query && recentSearches.length > 0 && (
              <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2 text-[11px] text-slate-500 dark:border-white/5 dark:text-slate-400">
                <span>Recent:</span>
                {recentSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setQuery(term)}
                    className="cursor-pointer font-mono-tabular text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    {term}
                  </button>
                ))}
              </div>
            )}

            <div className="max-h-80 overflow-y-auto py-1.5">
              {filtered.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  <BarChart3 className="mx-auto mb-2 h-5 w-5 opacity-50" />
                  No matching tickers, indices, or intelligence views for "{query}".
                </div>
              ) : (
                filtered.map((item, idx) => {
                  const active = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => selectItem(item)}
                      className={`flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors ${
                        active
                          ? 'bg-indigo-600/10 text-slate-900 dark:bg-indigo-500/15 dark:text-white'
                          : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-white/5'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#1B202B]">
                          {groupIcon(item.group)}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold">{item.title}</div>
                          <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {item.group} · {item.subtitle}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {item.meta && (
                          <span className="font-mono-tabular text-[11px] text-slate-600 dark:text-slate-300">
                            {item.meta}
                          </span>
                        )}
                        <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/80 px-4 py-2 text-[11px] text-slate-500 dark:border-white/10 dark:bg-[#10131A] dark:text-slate-400">
              <span>Navigate with ↑ ↓ and Enter · Esc to close</span>
              <span className="font-mono-tabular">Simulated Demo Dataset</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
