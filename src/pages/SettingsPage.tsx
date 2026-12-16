import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Database, Info } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEMO_MODE, getMarketIndices, getStockList } from '../services/marketService';
import type { PredictionHorizon } from '../types/market';
import { formatINR, formatSignedPercent } from '../utils/formatters';
import {
  LiquidHeart,
  PageTransition,
  TabPillGuide,
  ToggleSquash,
} from '../components/motion/MotionPrimitives';
import { DemoDisclosure, SignedDeltaText } from '../components/ui/SignalBadges';

export const SettingsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { preferences, updatePreferences, watchlist, toggleWatchlist, pushToast } = useApp();

  const tab = searchParams.get('tab') === 'help' ? 'help' : 'preferences';
  const indices = getMarketIndices();
  const stocks = getStockList();
  const watchlistedStocks = stocks.filter((s) => watchlist.includes(s.symbol));

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Settings & Documentation
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Customize appearance, motion preferences, default market views, and watchlist.
            </p>
          </div>

          <TabPillGuide
            ariaLabel="Settings section"
            value={tab}
            onChange={(v) => setSearchParams(v === 'help' ? { tab: 'help' } : {})}
            options={[
              { value: 'preferences', label: 'Preferences' },
              { value: 'help', label: 'Help & Architecture' },
            ]}
          />
        </div>

        {/* Clear Demo Mode Banner */}
        <section className="flex flex-col justify-between gap-3 rounded-xl border border-indigo-500/30 bg-indigo-500/8 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <Database className="mt-0.5 h-5 w-5 shrink-0 text-indigo-500" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Data Mode: {DEMO_MODE ? 'DEMO_MODE = true (Simulated)' : 'Connected'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                MARKETMIND currently serves deterministic simulated Indian market data, sample news
                briefs, and illustrative model projections locally in your browser.
              </p>
            </div>
          </div>
          <DemoDisclosure compact />
        </section>

        {tab === 'preferences' ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Appearance & Motion */}
            <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 dark:border-white/8 dark:bg-[#12151B]">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Appearance & Motion
              </h2>

              <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4 dark:border-white/8">
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-white">
                    Dark Theme
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Deep charcoal canvas optimized for extended chart inspection.
                  </div>
                </div>
                <ToggleSquash
                  id="toggle-dark-theme"
                  label="Toggle dark theme"
                  checked={preferences.theme === 'dark'}
                  onChange={(checked) => {
                    updatePreferences({ theme: checked ? 'dark' : 'light' });
                    pushToast({
                      type: 'info',
                      title: `Switched to ${checked ? 'Dark' : 'Light'} theme`,
                    });
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4 dark:border-white/8">
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-white">
                    Reduced Motion
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Minimize spring transitions and path-drawing animations globally.
                  </div>
                </div>
                <ToggleSquash
                  id="toggle-reduced-motion"
                  label="Toggle reduced motion"
                  checked={preferences.reducedMotion}
                  onChange={(checked) => updatePreferences({ reducedMotion: checked })}
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-white">
                    Simulated Alert Notifications
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Notify when model disagreement or unusual volume thresholds trigger.
                  </div>
                </div>
                <ToggleSquash
                  id="toggle-notifications"
                  label="Toggle alert notifications"
                  checked={preferences.notificationsEnabled}
                  onChange={(checked) => updatePreferences({ notificationsEnabled: checked })}
                />
              </div>
            </section>

            {/* Market Defaults */}
            <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 dark:border-white/8 dark:bg-[#12151B]">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Default Research Parameters
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="default-market"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Default Exchange
                  </label>
                  <select
                    id="default-market"
                    value={preferences.defaultMarket}
                    onChange={(e) =>
                      updatePreferences({ defaultMarket: e.target.value as 'NSE' | 'BSE' })
                    }
                    className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs dark:border-white/10 dark:bg-[#181C24]"
                  >
                    <option value="NSE">NSE (National Stock Exchange)</option>
                    <option value="BSE">BSE (Bombay Stock Exchange)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="default-index"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Default Benchmark Index
                  </label>
                  <select
                    id="default-index"
                    value={preferences.defaultIndexId}
                    onChange={(e) => updatePreferences({ defaultIndexId: e.target.value })}
                    className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs dark:border-white/10 dark:bg-[#181C24]"
                  >
                    {indices.map((idx) => (
                      <option key={idx.id} value={idx.id}>
                        {idx.symbol}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Default AI Prediction Horizon
                </span>
                <div className="mt-2">
                  <TabPillGuide
                    ariaLabel="Default prediction horizon"
                    value={preferences.defaultHorizon}
                    onChange={(v) => updatePreferences({ defaultHorizon: v as PredictionHorizon })}
                    options={[
                      { value: '1D', label: '1D' },
                      { value: '1W', label: '1W' },
                      { value: '1M', label: '1M' },
                      { value: '3M', label: '3M' },
                    ]}
                  />
                </div>
              </div>
            </section>

            {/* Watchlist Management */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-12 dark:border-white/8 dark:bg-[#12151B]">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Watchlist Management ({watchlistedStocks.length})
              </h2>
              {watchlistedStocks.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Your watchlist is empty. Heart any stock in Explorer or Overview to track it here.
                </p>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {watchlistedStocks.map((stk) => (
                    <div
                      key={stk.symbol}
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-white/8 dark:bg-[#161A22]"
                    >
                      <button
                        type="button"
                        onClick={() => navigate(`/stocks/${stk.symbol}`)}
                        className="cursor-pointer text-left"
                      >
                        <div className="text-xs font-semibold text-slate-900 hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400">
                          {stk.symbol} · {stk.sector}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 font-mono-tabular text-xs">
                          <span>{formatINR(stk.price)}</span>
                          <SignedDeltaText
                            value={stk.changePercent}
                            formatted={formatSignedPercent(stk.changePercent)}
                          />
                        </div>
                      </button>
                      <LiquidHeart
                        symbol={stk.symbol}
                        active
                        onToggle={() => toggleWatchlist(stk.symbol)}
                        size={18}
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : (
          <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 dark:border-white/8 dark:bg-[#12151B]">
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 text-indigo-500" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                About MARKETMIND & Future API Integration
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Methodology & Honesty Principles
                </h3>
                <ul className="mt-2 space-y-2">
                  <li>
                    · <strong>Uncertainty First:</strong> All forecasts render central estimates
                    alongside upper and lower confidence bands rather than point guarantees.
                  </li>
                  <li>
                    · <strong>Explainable Attributions:</strong> Feature weights illustrate model
                    inputs (momentum, volume, volatility, sentiment) without claiming causality.
                  </li>
                  <li>
                    · <strong>Disagreement Signals:</strong> Model Arena surfaces dispersion across
                    7 architectures whenever models diverge.
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Backend Integration Boundary
                </h3>
                <p className="mt-2">
                  All views consume typed data through centralized service methods in{' '}
                  <code className="font-mono-tabular text-indigo-500">
                    src/services/marketService.ts
                  </code>{' '}
                  controlled by <code className="font-mono-tabular text-indigo-500">DEMO_MODE</code>.
                  Connecting a Python FastAPI + PostgreSQL + ML inference backend requires only
                  swapping those service adapters without rewriting UI modules.
                </p>
                <p className="mt-3 text-slate-500 dark:text-slate-400">
                  Keyboard shortcuts: Press <kbd className="font-mono-tabular">/</kbd> or{' '}
                  <kbd className="font-mono-tabular">Ctrl/Cmd + K</kbd> anywhere to open Global
                  Command Search.
                </p>
              </div>
            </div>
          </section>
        )}
      </div>
    </PageTransition>
  );
};
