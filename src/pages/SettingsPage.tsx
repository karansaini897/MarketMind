import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Database, Info, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  getDatasetInventory,
  getMarketIndices,
  getStockList,
} from '../services/marketService';
import type { PredictionHorizon } from '../types/market';
import { formatINR, formatSignedPercent } from '../utils/formatters';
import {
  LiquidHeart,
  PageTransition,
  TabPillGuide,
  ToggleSquash,
} from '../components/motion/MotionPrimitives';
import { SignedDeltaText } from '../components/ui/SignalBadges';
import { DataSourceBadge } from '../components/ui/DataSourceBadge';

export const SettingsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const {
    preferences,
    updatePreferences,
    watchlist,
    toggleWatchlist,
    pushToast,
    dataSource,
    refreshMarketData,
  } = useApp();

  const tab = searchParams.get('tab') === 'help' ? 'help' : 'preferences';
  const indices = getMarketIndices();
  const stocks = getStockList();
  const inventory = getDatasetInventory();
  const watchlistedStocks = stocks.filter((s) => watchlist.includes(s.symbol));

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 border-b border-[rgba(28,25,21,0.08)] pb-4 sm:flex-row sm:items-end dark:border-[rgba(244,239,229,0.12)]">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#1C1915] dark:text-[#F4EFE5]">
              Settings & Documentation
            </h1>
            <p className="mt-1 text-sm text-[#474139] dark:text-[#C6BEB0]">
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

        {/* Runtime Data Source Banner */}
        <section className="flex flex-col justify-between gap-3 rounded-md border border-[#2563EB]/25 bg-[#2563EB]/8 p-4 sm:flex-row sm:items-center dark:border-[#60A5FA]/25 dark:bg-[#60A5FA]/8">
          <div className="flex items-start gap-3">
            <Database className="mt-0.5 h-5 w-5 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                  Active Market Feed: {dataSource.source.toUpperCase()}
                </h2>
                <DataSourceBadge />
              </div>
              <p className="mt-0.5 text-xs text-[#474139] dark:text-[#C6BEB0]">
                {dataSource.reason ?? 'Quotes fetched server-side with automatic fallback to deterministic seed data when upstream feeds are unavailable.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              await refreshMarketData();
              pushToast({
                type: 'info',
                title: 'Market data check complete',
                description: 'Header badge reflects the current upstream feed status.',
              });
            }}
            className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#2563EB]/30 bg-[#FCFBF7] px-3 text-xs font-medium text-[#2563EB] transition-colors hover:bg-[#EBE6DA] whitespace-nowrap dark:border-[#60A5FA]/30 dark:bg-[#201E1A] dark:text-[#60A5FA] dark:hover:bg-[#312D27]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry Live Feed
          </button>
        </section>

        {/* What is real vs simulated panel */}
        <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                What is real vs simulated
              </h2>
              <p className="mt-0.5 text-xs text-[#635B50] dark:text-[#C6BEB0]">
                Transparent provenance for every dataset, metric, and AI surface inside MarketPulse AI.
              </p>
            </div>
            <span className="font-mono-tabular text-[11px] text-[#635B50] dark:text-[#9D9587]">
              Universe: {stocks.length} NSE equities + {indices.length} indices
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[rgba(28,25,21,0.08)] text-[11px] font-semibold uppercase tracking-wider text-[#635B50] dark:border-[rgba(244,239,229,0.12)] dark:text-[#9D9587]">
                  <th className="py-2 pr-4">Dataset / Feature</th>
                  <th className="py-2 pr-4">Source</th>
                  <th className="py-2 pr-4">Refresh / Cache</th>
                  <th className="py-2">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(28,25,21,0.06)] dark:divide-[rgba(244,239,229,0.08)]">
                {inventory.map((row) => {
                  const badgeTone =
                    row.source === 'live'
                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : row.source === 'delayed'
                        ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                        : row.source === 'ai-grounded'
                          ? 'bg-[#EC72C5]/15 text-[#A91E73] dark:text-[#EC72C5]'
                          : row.source === 'computed'
                            ? 'bg-[#2563EB]/12 text-[#2563EB] dark:text-[#60A5FA]'
                            : 'bg-[#F6F3EC]0/12 text-[#474139] dark:text-[#C6BEB0]';
                  const label =
                    row.source === 'ai-grounded'
                      ? 'AI / Grounded'
                      : row.source === 'computed'
                        ? 'Computed'
                        : row.source === 'demo'
                          ? 'Seed Fallback'
                          : row.source.toUpperCase();
                  return (
                    <tr key={row.id}>
                      <td className="py-2.5 pr-4 font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                        {row.label}
                      </td>
                      <td className="py-2.5 pr-4 whitespace-nowrap">
                        <span className={`rounded-md px-2 py-0.5 font-mono-tabular text-[10px] font-semibold ${badgeTone}`}>
                          {label}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 font-mono-tabular text-[11px] text-[#635B50] whitespace-nowrap dark:text-[#C6BEB0]">
                        {row.refreshPolicy}
                      </td>
                      <td className="py-2.5 text-[#474139] dark:text-[#C6BEB0]">
                        {row.description}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {tab === 'preferences' ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Appearance & Motion */}
            <section className="space-y-5 rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 lg:col-span-6 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
              <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                Appearance & Motion
              </h2>

              <div className="flex items-center justify-between gap-4 border-b border-[rgba(28,25,21,0.08)] pb-4 dark:border-[rgba(244,239,229,0.1)]">
                <div>
                  <div className="text-sm font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                    Dark Theme
                  </div>
                  <div className="text-xs text-[#635B50] dark:text-[#C6BEB0]">
                    Midnight navy canvas optimized for extended chart and terminal inspection.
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

              <div className="flex items-center justify-between gap-4 border-b border-[rgba(28,25,21,0.08)] pb-4 dark:border-[rgba(244,239,229,0.1)]">
                <div>
                  <div className="text-sm font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                    Reduced Motion
                  </div>
                  <div className="text-xs text-[#635B50] dark:text-[#C6BEB0]">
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

              <div className="flex items-center justify-between gap-4 border-b border-[rgba(28,25,21,0.08)] pb-4 dark:border-[rgba(244,239,229,0.1)]">
                <div>
                  <div className="text-sm font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                    Reduce ambient motion
                  </div>
                  <div className="text-xs text-[#635B50] dark:text-[#C6BEB0]">
                    Stops all looping tickers, chart replays, scan lines, live dot pulses, and shimmer sweeps.
                  </div>
                </div>
                <ToggleSquash
                  id="toggle-reduce-ambient-motion"
                  label="Reduce ambient motion"
                  checked={Boolean(preferences.reduceAmbientMotion)}
                  onChange={(checked) => updatePreferences({ reduceAmbientMotion: checked })}
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                    Simulated Alert Notifications
                  </div>
                  <div className="text-xs text-[#635B50] dark:text-[#C6BEB0]">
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
            <section className="space-y-4 rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 lg:col-span-6 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
              <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                Default Research Parameters
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="default-market"
                    className="block text-xs font-medium text-[#474139] dark:text-[#C6BEB0]"
                  >
                    Default Exchange
                  </label>
                  <select
                    id="default-market"
                    value={preferences.defaultMarket}
                    onChange={(e) =>
                      updatePreferences({ defaultMarket: e.target.value as 'NSE' | 'BSE' })
                    }
                    className="mt-1.5 h-9 w-full rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#EBE6DA]/60 px-3 text-xs text-[#1C1915] dark:border-[rgba(244,239,229,0.14)] dark:bg-[#282520] dark:text-[#F4EFE5]"
                  >
                    <option value="NSE">NSE (National Stock Exchange)</option>
                    <option value="BSE">BSE (Bombay Stock Exchange)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="default-index"
                    className="block text-xs font-medium text-[#474139] dark:text-[#C6BEB0]"
                  >
                    Default Benchmark Index
                  </label>
                  <select
                    id="default-index"
                    value={preferences.defaultIndexId}
                    onChange={(e) => updatePreferences({ defaultIndexId: e.target.value })}
                    className="mt-1.5 h-9 w-full rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#EBE6DA]/60 px-3 text-xs text-[#1C1915] dark:border-[rgba(244,239,229,0.14)] dark:bg-[#282520] dark:text-[#F4EFE5]"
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
                <span className="block text-xs font-medium text-[#474139] dark:text-[#C6BEB0]">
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
            <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 lg:col-span-12 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
              <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                Watchlist Management ({watchlistedStocks.length})
              </h2>
              {watchlistedStocks.length === 0 ? (
                <p className="mt-2 text-xs text-[#635B50] dark:text-[#C6BEB0]">
                  Your watchlist is empty. Heart any stock in Explorer or Overview to track it here.
                </p>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {watchlistedStocks.map((stk) => (
                    <div
                      key={stk.symbol}
                      className="flex items-center justify-between rounded-md border border-[rgba(28,25,21,0.09)] bg-[#EBE6DA]/50 p-3 dark:border-[rgba(244,239,229,0.12)] dark:bg-[#282520]"
                    >
                      <button
                        type="button"
                        onClick={() => navigate(`/stocks/${stk.symbol}`)}
                        className="cursor-pointer text-left"
                      >
                        <div className="text-xs font-semibold text-[#1C1915] hover:text-[#2563EB] dark:text-[#F4EFE5] dark:hover:text-[#60A5FA]">
                          {stk.symbol} · {stk.sector}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 font-mono-tabular text-xs text-[#1C1915] dark:text-[#F4EFE5]">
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
          <section className="space-y-5 rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-6 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" />
              <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                About MarketPulse AI, Methodology & Limitations
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-6 text-xs leading-relaxed text-[#474139] md:grid-cols-2 dark:text-[#C6BEB0]">
              <div>
                <h3 className="font-display text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                  Methodology & Honesty Principles
                </h3>
                <ul className="mt-2 space-y-2">
                  <li>
                    · <strong className="text-[#1C1915] dark:text-[#F4EFE5]">Volatility Ranges, Not Targets:</strong> Forecast cones scale realized rolling daily standard deviation by the square root of horizon sessions.
                  </li>
                  <li>
                    · <strong className="text-[#1C1915] dark:text-[#F4EFE5]">Walk-Forward Quantitative Models:</strong> Model Arena compares 5 real rules (Momentum 12-1, Mean Reversion z-score, Volatility-Regime filter, Naive baseline, and Buy & Hold) with transaction costs and no lookahead.
                  </li>
                  <li>
                    · <strong className="text-[#1C1915] dark:text-[#F4EFE5]">Immutable Prediction Ledger:</strong> Forecasts saved to the ledger carry a deterministic hash and are auto-scored only after their horizon matures.
                  </li>
                  <li>
                    · <strong className="text-[#1C1915] dark:text-[#F4EFE5]">Grounded AI Research:</strong> Server-side Gemini endpoints use Google Search grounding for move explanations and market briefs, never emitting buy/sell advice or invented prices.
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="font-display text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                  Architecture & Known Limitations
                </h3>
                <p className="mt-2">
                  The Express server (<code className="font-mono-tabular text-[#2563EB] dark:text-[#60A5FA]">server.ts</code>) proxies Yahoo Finance chart endpoints for NSE tickers with a 60s quote cache and 15m history cache, keeps <code className="font-mono-tabular text-[#2563EB] dark:text-[#60A5FA]">GEMINI_API_KEY</code> strictly server-side, and enforces rate limits and Zod schema validation.
                </p>
                <p className="mt-2">
                  When upstream market feeds or Gemini credentials are unavailable, the UI degrades explicitly to local seed fallbacks and shows the active status in the top bar badge. Historical shock replays (2008, 2020, 2022) are sector/beta approximations, not tick-level reconstructions.
                </p>
                <p className="mt-3 text-[#635B50] dark:text-[#9D9587]">
                  Keyboard shortcuts: Press <kbd className="font-mono-tabular">/</kbd> or{' '}
                  <kbd className="font-mono-tabular">Ctrl/Cmd + K</kbd> anywhere to open the Natural-Language Command Bar.
                </p>
              </div>
            </div>
          </section>
        )}
      </div>
    </PageTransition>
  );
};
