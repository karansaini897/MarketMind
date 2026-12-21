import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Compass,
  Newspaper,
  Search,
  Sparkles,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { usePaper } from '../../context/PaperContext';
import { getMarketIndices, getNewsFeed, getStockList } from '../../services/marketService';
import {
  requestCommandInterpretation,
  type CommandAction,
} from '../../services/analystService';
import { formatINR, formatIndexValue, formatSignedPercent } from '../../utils/formatters';
import { parsePaperCommand } from '../../utils/paper';
import { useMotionEnabled } from '../motion/MotionPrimitives';

interface PaletteItem {
  id: string;
  group: 'Quick Actions' | 'Stocks' | 'Indices' | 'Sections' | 'News Topics';
  title: string;
  subtitle: string;
  meta?: string;
  route?: string;
  action?: () => void;
  searchKey: string;
}

const DASHBOARD_SECTIONS: PaletteItem[] = [
  {
    id: 'sec-overview',
    group: 'Sections',
    title: 'Market Overview',
    subtitle: 'Command center, indices, breadth, sector heatmap, and signals',
    route: '/overview',
    searchKey: 'overview dashboard nifty sensex summary',
  },
  {
    id: 'sec-markets',
    group: 'Sections',
    title: 'Markets & Sectors',
    subtitle: 'Normalized index comparison and sector rotation',
    route: '/markets',
    searchKey: 'markets sectors indices breadth normalized',
  },
  {
    id: 'sec-explorer',
    group: 'Sections',
    title: 'Stock Explorer',
    subtitle: 'Filter, sort, and compare NSE equities',
    route: '/explorer',
    searchKey: 'stock explorer screener table compare',
  },
  {
    id: 'sec-stockmatch',
    group: 'Sections',
    title: 'AI StockMatch',
    subtitle: 'Rank NIFTY 50 stocks by sector, risk, horizon, style, and cap tier',
    route: '/stockmatch',
    searchKey: 'ai stockmatch match screener preferences rank dividend growth stable',
  },
  {
    id: 'sec-predictions',
    group: 'Sections',
    title: 'AI Predictions',
    subtitle: 'Stock & index forecasts, uncertainty cones, and attribution',
    route: '/predictions',
    searchKey: 'ai predictions forecast horizon confidence explainable',
  },
  {
    id: 'sec-news',
    group: 'Sections',
    title: 'News Intelligence',
    subtitle: 'Editorial briefs, sentiment timeline, and event impact map',
    route: '/news',
    searchKey: 'news intelligence sentiment rbi macro',
  },
  {
    id: 'sec-models',
    group: 'Sections',
    title: 'Model Arena',
    subtitle: 'Compare 5 walk-forward quant models vs Buy & Hold',
    route: '/models',
    searchKey: 'model arena momentum mean reversion volatility naive backtest buy and hold',
  },
  {
    id: 'sec-risk',
    group: 'Sections',
    title: 'Risk Intelligence',
    subtitle: 'Stock or portfolio VaR, CVaR, drawdown, Sharpe, and alerts',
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
    subtitle: 'Historical forecast error timeline, MAE, RMSE, and audit log',
    route: '/history',
    searchKey: 'prediction history accountability mae rmse accuracy',
  },
  {
    id: 'sec-paper',
    group: 'Sections',
    title: 'Paper Trading',
    subtitle: 'Virtual NSE order execution, equity vs NIFTY 50, and model scorecard',
    route: '/paper',
    searchKey: 'paper trading buy sell orders virtual balance scorecard',
  },
  {
    id: 'sec-settings',
    group: 'Sections',
    title: 'Settings & Documentation',
    subtitle: 'Theme, motion preferences, watchlist, and architecture',
    route: '/settings',
    searchKey: 'settings theme preferences watchlist help docs',
  },
];

export const CommandPalette: React.FC = () => {
  const { commandOpen, setCommandOpen, recentSearches, addRecentSearch, toggleTheme, preferences } =
    useApp();
  const { openOrderTicket } = usePaper();
  const motionEnabled = useMotionEnabled();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<CommandAction | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const isNaturalLanguage = useMemo(() => {
    const trimmed = query.trim();
    if (parsePaperCommand(trimmed)) return false;
    return trimmed.split(/\s+/).length >= 3;
  }, [query]);

  const interpretWithGemini = async () => {
    const trimmed = query.trim();
    if (trimmed.length < 3) return;
    setAiLoading(true);
    setAiError(null);
    setPendingAction(null);
    const res = await requestCommandInterpretation(trimmed);
    setAiLoading(false);
    if (res.ok) {
      setPendingAction(res.data);
    } else {
      setAiError(res.error);
    }
  };

  const executeCommandAction = (action: CommandAction) => {
    setCommandOpen(false);
    setPendingAction(null);
    switch (action.name) {
      case 'navigate':
        navigate(action.args.route);
        return;
      case 'openStock': {
        const sym = action.args.symbol.toUpperCase();
        const tab = action.args.tab ?? 'overview';
        if (tab === 'predictions') navigate(`/predictions?symbol=${sym}`);
        else if (tab === 'models') navigate(`/models?symbol=${sym}`);
        else if (tab === 'risk') navigate(`/risk?symbol=${sym}`);
        else navigate(`/stocks/${sym}`);
        return;
      }
      case 'compare': {
        const syms = action.args.symbols.map((s) => s.toUpperCase()).join(',');
        navigate(`/explorer?compare=${encodeURIComponent(syms)}&range=${action.args.range ?? '3M'}`);
        return;
      }
      case 'runScenario': {
        const qs = new URLSearchParams();
        if (action.args.interestRateBpsDelta) qs.set('rate', String(action.args.interestRateBpsDelta));
        if (action.args.crudeOilDeltaPct) qs.set('oil', String(action.args.crudeOilDeltaPct));
        if (action.args.inflationDeltaPct) qs.set('inflation', String(action.args.inflationDeltaPct));
        if (action.args.niftyShockPct) qs.set('nifty', String(action.args.niftyShockPct));
        if (action.args.sectorTilt && action.args.sectorTilt !== 'None') {
          qs.set('sector', action.args.sectorTilt);
        }
        navigate(`/simulator?${qs.toString()}`);
        return;
      }
      case 'openPortfolioMetric':
        navigate(`/portfolio?focus=${action.args.focus}`);
        return;
    }
  };

  const allItems = useMemo<PaletteItem[]>(() => {
    const stockList = getStockList();
    const topMover = [...stockList].sort(
      (a, b) => Math.abs(b.changePercent) - Math.abs(a.changePercent)
    )[0];

    const quickActions: PaletteItem[] = [
      {
        id: 'act-theme',
        group: 'Quick Actions',
        title: `Switch to ${preferences.theme === 'dark' ? 'Architectural Light' : 'Midnight Dark'} Theme`,
        subtitle: 'Instant workspace theme contrast switch',
        action: () => toggleTheme(),
        searchKey: 'toggle dark light theme appearance mode switch',
      },
      {
        id: 'act-stress',
        group: 'Quick Actions',
        title: 'Run Macro Stress Test',
        subtitle: 'Open Scenario Simulator with live interest rate & crude shocks',
        route: '/simulator',
        searchKey: 'run scenario stress test macro shock',
      },
      {
        id: 'act-predict-nifty',
        group: 'Quick Actions',
        title: 'Inspect NIFTY 50 AI Forecast Cone',
        subtitle: 'Jump to simulated index forecast and attribution',
        route: '/predictions?symbol=NIFTY+50',
        searchKey: 'nifty 50 ai prediction forecast cone',
      },
      ...(topMover
        ? [
            {
              id: 'act-top-mover',
              group: 'Quick Actions' as const,
              title: `Jump to Top Mover (${topMover.symbol})`,
              subtitle: `${topMover.name} · ${formatSignedPercent(topMover.changePercent)}`,
              meta: formatINR(topMover.price),
              route: `/stocks/${topMover.symbol}`,
              searchKey: `top mover ${topMover.symbol} ${topMover.name}`.toLowerCase(),
            },
          ]
        : []),
    ];

    const stocks: PaletteItem[] = stockList.map((s) => ({
      id: `stk-${s.symbol}`,
      group: 'Stocks',
      title: `${s.symbol} · ${s.name}`,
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

    return [...quickActions, ...stocks, ...indices, ...DASHBOARD_SECTIONS, ...newsTopics];
  }, [preferences.theme, toggleTheme]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const recentMatched = recentSearches
        .map((r) => allItems.find((item) => item.title.startsWith(r)))
        .filter((x): x is PaletteItem => Boolean(x));
      const suggested = [
        ...recentMatched,
        ...allItems.filter((i) => i.group === 'Quick Actions'),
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
    const parsedPaper = parsePaperCommand(query);
    const matches = allItems.filter((item) => item.searchKey.includes(q)).slice(0, 14);
    if (parsedPaper) {
      const stockMatch = getStockList().find(
        (s) => s.symbol.toUpperCase() === parsedPaper.symbol
      );
      const paperAction: PaletteItem = {
        id: `act-paper-${parsedPaper.side}-${parsedPaper.symbol}-${parsedPaper.quantity}`,
        group: 'Quick Actions',
        title: `Paper ${parsedPaper.side} ${parsedPaper.quantity} ${parsedPaper.symbol}`,
        subtitle: stockMatch
          ? `Open prefilled order ticket for ${stockMatch.name}`
          : `Open prefilled order ticket (symbol ${parsedPaper.symbol})`,
        meta: stockMatch ? formatINR(stockMatch.price) : undefined,
        action: () =>
          openOrderTicket({
            symbol: parsedPaper.symbol,
            side: parsedPaper.side,
            quantity: parsedPaper.quantity,
          }),
        searchKey: q,
      };
      return [paperAction, ...matches];
    }
    return matches;
  }, [query, allItems, recentSearches, openOrderTicket]);

  useEffect(() => {
    if (commandOpen) {
      setQuery('');
      setActiveIndex(0);
      setAiError(null);
      setPendingAction(null);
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
    if (item.action) {
      item.action();
    } else if (item.route) {
      navigate(item.route);
    }
  };

  const groupIcon = (group: PaletteItem['group']) => {
    switch (group) {
      case 'Quick Actions':
        return <Zap className="h-3.5 w-3.5 text-[#F16BC8]" />;
      case 'Stocks':
        return <TrendingUp className="h-3.5 w-3.5 text-[#4CA5FF]" />;
      case 'Indices':
        return <Activity className="h-3.5 w-3.5 text-[#48D9E8]" />;
      case 'News Topics':
        return <Newspaper className="h-3.5 w-3.5 text-amber-500" />;
      default:
        return <Compass className="h-3.5 w-3.5 text-[#697790]" />;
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
            className="fixed inset-0 bg-[#070A12]/70 backdrop-blur-xs"
          />

          <motion.div
            initial={motionEnabled ? { opacity: 0, scale: 0.96, y: -10 } : { opacity: 1 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={motionEnabled ? { opacity: 0, scale: 0.96, y: -10 } : { opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-[rgba(11,16,32,0.12)] bg-white shadow-2xl dark:border-[rgba(155,177,215,0.16)] dark:bg-[#10182B]"
          >
            <div className="flex items-center border-b border-[rgba(11,16,32,0.09)] px-4 dark:border-[rgba(155,177,215,0.12)]">
              <Search className="h-4 w-4 shrink-0 text-[#6E7D96] dark:text-[#697790]" />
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
                placeholder='Search, run "paper buy 10 INFY", or ask "Compare INFY and TCS"'
                aria-label="Search or enter natural language command"
                className="h-12 w-full bg-transparent px-3 text-sm text-[#0A1020] placeholder:text-[#6E7D96] focus:outline-none dark:text-[#F5F7FF] dark:placeholder:text-[#697790]"
              />
              <button
                type="button"
                onClick={() => setCommandOpen(false)}
                aria-label="Close command palette"
                className="rounded-md p-1 text-[#6E7D96] hover:text-[#0A1020] dark:text-[#697790] dark:hover:text-[#F5F7FF]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isNaturalLanguage && (
              <div className="border-b border-[rgba(11,16,32,0.08)] bg-[#F16BC8]/6 px-4 py-2.5 dark:border-[rgba(155,177,215,0.1)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#B41E8A] dark:text-[#F16BC8]">
                    <Sparkles className="h-3.5 w-3.5" />
                    Natural-language command detected
                  </span>
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => void interpretWithGemini()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#F16BC8]/45 bg-[#F16BC8]/15 px-2.5 py-1 text-[11px] font-semibold text-[#B41E8A] hover:bg-[#F16BC8]/25 disabled:opacity-60 dark:text-[#F16BC8]"
                  >
                    {aiLoading ? 'Interpreting...' : 'Interpret with Gemini'}
                  </button>
                </div>

                {aiError && (
                  <p className="mt-2 text-[11px] text-amber-700 dark:text-amber-300">
                    AI unavailable: {aiError}
                  </p>
                )}

                {pendingAction && (
                  <div className="mt-2.5 rounded-lg border border-[#F16BC8]/40 bg-white p-3 text-xs dark:bg-[#10182B]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-tabular text-[10px] font-semibold uppercase text-[#B41E8A] dark:text-[#F16BC8]">
                        Action: {pendingAction.name}
                      </span>
                      <span className="text-[10px] text-[#6E7D96] dark:text-[#A5B1C7]">
                        Confirm before running
                      </span>
                    </div>
                    <p className="mt-1 font-medium text-[#0A1020] dark:text-[#F5F7FF]">
                      {pendingAction.explanation}
                    </p>
                    <p className="mt-1 font-mono-tabular text-[10px] text-[#6E7D96] dark:text-[#A5B1C7]">
                      {JSON.stringify(pendingAction.args)}
                    </p>
                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => executeCommandAction(pendingAction)}
                        className="cursor-pointer rounded-md bg-[#3478F6] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#2563EB]"
                      >
                        Execute Action
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingAction(null)}
                        className="cursor-pointer rounded-md border border-[rgba(11,16,32,0.12)] px-2.5 py-1 text-[11px] text-[#465570] dark:border-[rgba(155,177,215,0.15)] dark:text-[#A5B1C7]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {!query && recentSearches.length > 0 && (
              <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2 text-[11px] text-[#6E7D96] dark:border-[rgba(155,177,215,0.08)] dark:text-[#A5B1C7]">
                <span>Recent:</span>
                {recentSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setQuery(term)}
                    className="cursor-pointer font-mono-tabular text-[#3478F6] hover:underline dark:text-[#4CA5FF]"
                  >
                    {term}
                  </button>
                ))}
              </div>
            )}

            <div className="max-h-84 overflow-y-auto py-1.5">
              {filtered.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-[#6E7D96] dark:text-[#A5B1C7]">
                  <BarChart3 className="mx-auto mb-2 h-5 w-5 opacity-50" />
                  No exact ticker match for "{query}". Click "Interpret with Gemini" above to translate it into an action.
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
                          ? 'bg-[#3478F6]/10 text-[#0A1020] dark:bg-[#1A2942] dark:text-[#F5F7FF]'
                          : 'text-[#465570] hover:bg-[#EDF2FA] dark:text-[#A5B1C7] dark:hover:bg-[#131E33]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[rgba(11,16,32,0.1)] bg-[#EDF2FA] dark:border-[rgba(155,177,215,0.14)] dark:bg-[#131E33]">
                          {groupIcon(item.group)}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                            {item.title}
                          </div>
                          <div className="truncate text-[11px] text-[#6E7D96] dark:text-[#A5B1C7]">
                            {item.group} · {item.subtitle}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {item.meta && (
                          <span className="font-mono-tabular text-[11px] text-[#465570] dark:text-[#A5B1C7]">
                            {item.meta}
                          </span>
                        )}
                        <ArrowRight className="h-3.5 w-3.5 text-[#697790]" />
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[rgba(11,16,32,0.09)] bg-[#EDF2FA]/70 px-4 py-2 text-[11px] text-[#6E7D96] dark:border-[rgba(155,177,215,0.12)] dark:bg-[#0B1020] dark:text-[#A5B1C7]">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3 w-3 text-[#F16BC8]" />
                <span>Navigate with ↑ ↓ and Enter · Esc to close</span>
              </span>
              <span className="font-mono-tabular">AI Command Router</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
