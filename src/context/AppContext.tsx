import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  getCandlesBySymbol,
  getDataSourceStatus,
  getPortfolio,
  hydrateLiveMarketData,
  subscribeDataSource,
} from '../services/marketService';
import { loadLocalLedger, saveLocalLedger, scoreLedgerEntries } from '../utils/ledger';
import {
  DEFAULT_STOCKMATCH_PREFERENCES,
  type StockMatchPreferences,
} from '../utils/stockmatch';
import { setAmbientReduced } from '../utils/ambientClock';
import type { DataSourceMeta } from '../types/dataSource';
import type { SimulatedPortfolio, UserPreferences } from '../types/market';

export interface ToastItem {
  id: string;
  type: 'success' | 'warning' | 'error' | 'info';
  title: string;
  description?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  timestamp: string;
  read: boolean;
  route: string;
}

interface AppContextValue {
  preferences: UserPreferences;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  toggleTheme: () => void;
  watchlist: string[];
  toggleWatchlist: (symbol: string) => void;
  isWatchlisted: (symbol: string) => boolean;
  portfolios: SimulatedPortfolio[];
  activePortfolioId: string;
  setActivePortfolioId: (id: string) => void;
  savePortfolio: (portfolio: SimulatedPortfolio) => void;
  createPortfolio: (name: string, cashReserve: number) => void;
  deletePortfolio: (id: string) => void;
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  notifications: NotificationItem[];
  markAllNotificationsRead: () => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  mobileNavOpen: boolean;
  setMobileNavOpen: (v: boolean) => void;
  commandOpen: boolean;
  setCommandOpen: (v: boolean) => void;
  recentSearches: string[];
  addRecentSearch: (term: string) => void;
  dataSource: DataSourceMeta;
  refreshMarketData: () => Promise<void>;
  stockMatchPrefs: StockMatchPreferences;
  updateStockMatchPrefs: (patch: Partial<StockMatchPreferences>) => void;
  resetStockMatchPrefs: () => void;
}

const PREFS_KEY = 'marketmind_prefs_v1';
const WATCHLIST_KEY = 'marketmind_watchlist_v1';
const PORTFOLIOS_KEY = 'marketmind_portfolios_v1';
const RECENT_KEY = 'marketmind_recent_searches_v1';
const STOCKMATCH_KEY = 'marketmind_stockmatch_prefs_v1';

const DEFAULT_PREFS: UserPreferences = {
  theme: 'dark',
  reducedMotion: false,
  reduceAmbientMotion: false,
  defaultMarket: 'NSE',
  defaultIndexId: 'nifty50',
  defaultHorizon: '1W',
  notificationsEnabled: true,
  alertThresholdPct: 2.0,
};

const DEFAULT_WATCHLIST = ['RELIANCE', 'HDFCBANK', 'INFY', 'ICICIBANK', 'BHARTIARTL'];

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'not-1',
    title: 'Model disagreement detected on TATAMOTORS',
    detail: '1M horizon spread reached 4.2% between Linear Regression and Transformer.',
    timestamp: '14m ago · Demo',
    read: false,
    route: '/models?symbol=TATAMOTORS',
  },
  {
    id: 'not-2',
    title: 'Unusual simulated volume on AXISBANK',
    detail: 'Session volume 1.94x trailing 20-day average alongside +1.94% move.',
    timestamp: '42m ago · Demo',
    read: false,
    route: '/stocks/AXISBANK',
  },
  {
    id: 'not-3',
    title: 'AI Market Summary refreshed',
    detail: 'Regime classified as Moderate Bullish with elevated sector dispersion.',
    timestamp: '1h ago · Demo',
    read: true,
    route: '/overview',
  },
];

const AppContext = createContext<AppContextValue | null>(null);

function loadStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [preferences, setPreferences] = useState<UserPreferences>(() =>
    loadStorage<UserPreferences>(PREFS_KEY, DEFAULT_PREFS)
  );
  const [watchlist, setWatchlist] = useState<string[]>(() =>
    loadStorage<string[]>(WATCHLIST_KEY, DEFAULT_WATCHLIST)
  );
  const [portfolios, setPortfolios] = useState<SimulatedPortfolio[]>(() =>
    loadStorage<SimulatedPortfolio[]>(PORTFOLIOS_KEY, getPortfolio())
  );
  const [activePortfolioId, setActivePortfolioId] = useState<string>(() => {
    const loaded = loadStorage<SimulatedPortfolio[]>(PORTFOLIOS_KEY, getPortfolio());
    return loaded[0]?.id ?? 'core-india-growth';
  });
  const [recentSearches, setRecentSearches] = useState<string[]>(() =>
    loadStorage<string[]>(RECENT_KEY, ['RELIANCE', 'HDFCBANK', 'INFY'])
  );
  const [stockMatchPrefs, setStockMatchPrefs] = useState<StockMatchPreferences>(() => {
    const saved = loadStorage<Partial<StockMatchPreferences>>(STOCKMATCH_KEY, {});
    return {
      ...DEFAULT_STOCKMATCH_PREFERENCES,
      ...saved,
      weights: {
        ...DEFAULT_STOCKMATCH_PREFERENCES.weights,
        ...(saved.weights ?? {}),
      },
    };
  });

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [dataSource, setDataSource] = useState<DataSourceMeta>(() => getDataSourceStatus());

  useEffect(() => {
    const unsubscribe = subscribeDataSource(setDataSource);
    void hydrateLiveMarketData();
    const existingLedger = loadLocalLedger();
    if (existingLedger.length > 0) {
      const scored = scoreLedgerEntries(existingLedger, getCandlesBySymbol);
      if (scored.newlyScoredCount > 0) {
        saveLocalLedger(scored.entries);
      }
    }
    return unsubscribe;
  }, []);

  const refreshMarketData = useCallback(async () => {
    await hydrateLiveMarketData(true);
  }, []);

  // Sync dark/light class onto <html>
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const reduceAmbient = Boolean(preferences.reducedMotion || preferences.reduceAmbientMotion);
    if (reduceAmbient) {
      root.setAttribute('data-ambient-reduced', 'true');
    } else {
      root.removeAttribute('data-ambient-reduced');
    }
    setAmbientReduced(reduceAmbient);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(preferences));
    } catch {
      // ignore storage errors
    }
  }, [preferences]);

  useEffect(() => {
    try {
      localStorage.setItem(WATCHLIST_KEY, JSON.stringify(watchlist));
    } catch {
      // ignore
    }
  }, [watchlist]);

  useEffect(() => {
    try {
      localStorage.setItem(PORTFOLIOS_KEY, JSON.stringify(portfolios));
    } catch {
      // ignore
    }
  }, [portfolios]);

  useEffect(() => {
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(recentSearches));
    } catch {
      // ignore
    }
  }, [recentSearches]);

  useEffect(() => {
    try {
      localStorage.setItem(STOCKMATCH_KEY, JSON.stringify(stockMatchPrefs));
    } catch {
      // ignore
    }
  }, [stockMatchPrefs]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      setTimeout(() => {
        dismissToast(id);
      }, 3600);
    },
    [dismissToast]
  );

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
  }, []);

  const toggleTheme = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  }, []);

  const toggleWatchlist = useCallback(
    (symbol: string) => {
      const upper = symbol.toUpperCase();
      setWatchlist((prev) => {
        const exists = prev.includes(upper);
        const next = exists ? prev.filter((s) => s !== upper) : [...prev, upper];
        pushToast({
          type: exists ? 'info' : 'success',
          title: exists ? `Removed ${upper} from Watchlist` : `Added ${upper} to Watchlist`,
          description: 'Saved in local workspace preferences.',
        });
        return next;
      });
    },
    [pushToast]
  );

  const isWatchlisted = useCallback(
    (symbol: string) => watchlist.includes(symbol.toUpperCase()),
    [watchlist]
  );

  const savePortfolio = useCallback((updated: SimulatedPortfolio) => {
    setPortfolios((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  }, []);

  const createPortfolio = useCallback(
    (name: string, cashReserve: number) => {
      const id = `pf-${Date.now()}`;
      const next: SimulatedPortfolio = {
        id,
        name: name.trim(),
        cashReserve,
        holdings: [],
        createdAt: '2026-12-16',
      };
      setPortfolios((prev) => [...prev, next]);
      setActivePortfolioId(id);
      pushToast({
        type: 'success',
        title: `Created "${next.name}"`,
        description: 'Add simulated holdings to analyze allocation and risk.',
      });
    },
    [pushToast]
  );

  const deletePortfolio = useCallback(
    (id: string) => {
      setPortfolios((prev) => {
        if (prev.length <= 1) return prev;
        const filtered = prev.filter((p) => p.id !== id);
        if (activePortfolioId === id && filtered[0]) {
          setActivePortfolioId(filtered[0].id);
        }
        return filtered;
      });
    },
    [activePortfolioId]
  );

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const addRecentSearch = useCallback((term: string) => {
    const clean = term.trim().toUpperCase();
    if (!clean) return;
    setRecentSearches((prev) => [clean, ...prev.filter((t) => t !== clean)].slice(0, 6));
  }, []);

  const updateStockMatchPrefs = useCallback((patch: Partial<StockMatchPreferences>) => {
    setStockMatchPrefs((prev) => ({
      ...prev,
      ...patch,
      weights: patch.weights ? { ...prev.weights, ...patch.weights } : prev.weights,
    }));
  }, []);

  const resetStockMatchPrefs = useCallback(() => {
    setStockMatchPrefs({
      ...DEFAULT_STOCKMATCH_PREFERENCES,
      weights: { ...DEFAULT_STOCKMATCH_PREFERENCES.weights },
    });
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      preferences,
      updatePreferences,
      toggleTheme,
      watchlist,
      toggleWatchlist,
      isWatchlisted,
      portfolios,
      activePortfolioId,
      setActivePortfolioId,
      savePortfolio,
      createPortfolio,
      deletePortfolio,
      toasts,
      pushToast,
      dismissToast,
      notifications,
      markAllNotificationsRead,
      sidebarCollapsed,
      setSidebarCollapsed,
      mobileNavOpen,
      setMobileNavOpen,
      commandOpen,
      setCommandOpen,
      recentSearches,
      addRecentSearch,
      dataSource,
      refreshMarketData,
      stockMatchPrefs,
      updateStockMatchPrefs,
      resetStockMatchPrefs,
    }),
    [
      preferences,
      updatePreferences,
      toggleTheme,
      watchlist,
      toggleWatchlist,
      isWatchlisted,
      portfolios,
      activePortfolioId,
      savePortfolio,
      createPortfolio,
      deletePortfolio,
      toasts,
      pushToast,
      dismissToast,
      notifications,
      markAllNotificationsRead,
      sidebarCollapsed,
      mobileNavOpen,
      commandOpen,
      recentSearches,
      addRecentSearch,
      dataSource,
      refreshMarketData,
      stockMatchPrefs,
      updateStockMatchPrefs,
      resetStockMatchPrefs,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
