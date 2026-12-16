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
        <div className="flex flex-col justify-between gap-4 border-b border-[rgba(11,16,32,0.08)] pb-4 sm:flex-row sm:items-end dark:border-[rgba(155,177,215,0.12)]">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#0A1020] dark:text-[#F5F7FF]">
              Settings & Documentation
            </h1>
            <p className="mt-1 text-sm text-[#465570] dark:text-[#A5B1C7]">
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
        <section className="flex flex-col justify-between gap-3 rounded-xl border border-[#3478F6]/25 bg-[#3478F6]/8 p-4 sm:flex-row sm:items-center dark:border-[#4CA5FF]/25 dark:bg-[#4CA5FF]/8">
          <div className="flex items-start gap-3">
            <Database className="mt-0.5 h-5 w-5 shrink-0 text-[#3478F6] dark:text-[#4CA5FF]" />
            <div>
              <h2 className="text-sm font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                Data Mode: {DEMO_MODE ? 'DEMO_MODE = true (Simulated)' : 'Connected'}
              </h2>
              <p className="mt-0.5 text-xs text-[#465570] dark:text-[#A5B1C7]">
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
            <section className="space-y-5 rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-5 lg:col-span-6 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
              <h2 className="font-display text-base font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                Appearance & Motion
              </h2>

              <div className="flex items-center justify-between gap-4 border-b border-[rgba(11,16,32,0.08)] pb-4 dark:border-[rgba(155,177,215,0.1)]">
                <div>
                  <div className="text-sm font-medium text-[#0A1020] dark:text-[#F5F7FF]">
                    Dark Theme
                  </div>
                  <div className="text-xs text-[#6E7D96] dark:text-[#A5B1C7]">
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

              <div className="flex items-center justify-between gap-4 border-b border-[rgba(11,16,32,0.08)] pb-4 dark:border-[rgba(155,177,215,0.1)]">
                <div>
                  <div className="text-sm font-medium text-[#0A1020] dark:text-[#F5F7FF]">
                    Reduced Motion
                  </div>
                  <div className="text-xs text-[#6E7D96] dark:text-[#A5B1C7]">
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
                  <div className="text-sm font-medium text-[#0A1020] dark:text-[#F5F7FF]">
                    Simulated Alert Notifications
                  </div>
                  <div className="text-xs text-[#6E7D96] dark:text-[#A5B1C7]">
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
            <section className="space-y-4 rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-5 lg:col-span-6 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
              <h2 className="font-display text-base font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                Default Research Parameters
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="default-market"
                    className="block text-xs font-medium text-[#465570] dark:text-[#A5B1C7]"
                  >
                    Default Exchange
                  </label>
                  <select
                    id="default-market"
                    value={preferences.defaultMarket}
                    onChange={(e) =>
                      updatePreferences({ defaultMarket: e.target.value as 'NSE' | 'BSE' })
                    }
                    className="mt-1.5 h-9 w-full rounded-lg border border-[rgba(11,16,32,0.12)] bg-[#EDF2FA]/60 px-3 text-xs text-[#0A1020] dark:border-[rgba(155,177,215,0.14)] dark:bg-[#131E33] dark:text-[#F5F7FF]"
                  >
                    <option value="NSE">NSE (National Stock Exchange)</option>
                    <option value="BSE">BSE (Bombay Stock Exchange)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="default-index"
                    className="block text-xs font-medium text-[#465570] dark:text-[#A5B1C7]"
                  >
                    Default Benchmark Index
                  </label>
                  <select
                    id="default-index"
                    value={preferences.defaultIndexId}
                    onChange={(e) => updatePreferences({ defaultIndexId: e.target.value })}
                    className="mt-1.5 h-9 w-full rounded-lg border border-[rgba(11,16,32,0.12)] bg-[#EDF2FA]/60 px-3 text-xs text-[#0A1020] dark:border-[rgba(155,177,215,0.14)] dark:bg-[#131E33] dark:text-[#F5F7FF]"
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
                <span className="block text-xs font-medium text-[#465570] dark:text-[#A5B1C7]">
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
            <section className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-5 lg:col-span-12 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
              <h2 className="font-display text-base font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                Watchlist Management ({watchlistedStocks.length})
              </h2>
              {watchlistedStocks.length === 0 ? (
                <p className="mt-2 text-xs text-[#6E7D96] dark:text-[#A5B1C7]">
                  Your watchlist is empty. Heart any stock in Explorer or Overview to track it here.
                </p>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {watchlistedStocks.map((stk) => (
                    <div
                      key={stk.symbol}
                      className="flex items-center justify-between rounded-xl border border-[rgba(11,16,32,0.09)] bg-[#EDF2FA]/50 p-3 dark:border-[rgba(155,177,215,0.12)] dark:bg-[#131E33]"
                    >
                      <button
                        type="button"
                        onClick={() => navigate(`/stocks/${stk.symbol}`)}
                        className="cursor-pointer text-left"
                      >
                        <div className="text-xs font-semibold text-[#0A1020] hover:text-[#3478F6] dark:text-[#F5F7FF] dark:hover:text-[#4CA5FF]">
                          {stk.symbol} · {stk.sector}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 font-mono-tabular text-xs text-[#0A1020] dark:text-[#F5F7FF]">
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
          <section className="space-y-5 rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-6 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 text-[#3478F6] dark:text-[#4CA5FF]" />
              <h2 className="font-display text-base font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                About MARKETMIND & Future API Integration
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-6 text-xs leading-relaxed text-[#465570] md:grid-cols-2 dark:text-[#A5B1C7]">
              <div>
                <h3 className="font-display text-sm font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                  Methodology & Honesty Principles
                </h3>
                <ul className="mt-2 space-y-2">
                  <li>
                    · <strong className="text-[#0A1020] dark:text-[#F5F7FF]">Uncertainty First:</strong> All forecasts render central estimates
                    alongside upper and lower confidence bands rather than point guarantees.
                  </li>
                  <li>
                    · <strong className="text-[#0A1020] dark:text-[#F5F7FF]">Explainable Attributions:</strong> Feature weights illustrate model
                    inputs (momentum, volume, volatility, sentiment) without claiming causality.
                  </li>
                  <li>
                    · <strong className="text-[#0A1020] dark:text-[#F5F7FF]">Disagreement Signals:</strong> Model Arena surfaces dispersion across
                    7 architectures whenever models diverge.
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="font-display text-sm font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                  Backend Integration Boundary
                </h3>
                <p className="mt-2">
                  All views consume typed data through centralized service methods in{' '}
                  <code className="font-mono-tabular text-[#3478F6] dark:text-[#4CA5FF]">
                    src/services/marketService.ts
                  </code>{' '}
                  controlled by <code className="font-mono-tabular text-[#3478F6] dark:text-[#4CA5FF]">DEMO_MODE</code>.
                  Connecting a Python FastAPI + PostgreSQL + ML inference backend requires only
                  swapping those service adapters without rewriting UI modules.
                </p>
                <p className="mt-3 text-[#6E7D96] dark:text-[#697790]">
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
