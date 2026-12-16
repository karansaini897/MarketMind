import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import {
  getModelComparison,
  getPredictionHistory,
  getPredictions,
  getStockDetails,
  getStockHistory,
} from '../services/marketService';
import type { ChartStyle, TimeRange } from '../types/market';
import {
  formatCompactVolume,
  formatINR,
  formatMarketCapCr,
  formatSignedNumber,
  formatSignedPercent,
} from '../utils/formatters';
import {
  LiquidHeart,
  PageTransition,
  TabPillGuide,
} from '../components/motion/MotionPrimitives';
import { FinancialChart, type IndicatorToggles } from '../components/charts/FinancialChart';
import { PredictionFanChart } from '../components/charts/DataVisuals';
import {
  DemoDisclosure,
  DirectionIndicator,
  InfoTooltip,
  SignedDeltaText,
} from '../components/ui/SignalBadges';
import { useApp } from '../context/AppContext';

export const StockDetailPage: React.FC = () => {
  const { symbol = 'RELIANCE' } = useParams();
  const navigate = useNavigate();
  const { isWatchlisted, toggleWatchlist, preferences } = useApp();

  const details = useMemo(() => getStockDetails(symbol), [symbol]);
  const { stock, indicators, news, risk } = details;

  const [range, setRange] = useState<TimeRange>('6M');
  const [chartStyle, setChartStyle] = useState<ChartStyle>('candlestick');
  const [overlays, setOverlays] = useState<IndicatorToggles>({
    sma20: true,
    ema50: false,
    bollinger: false,
    volume: true,
  });

  const candles = useMemo(
    () => getStockHistory(stock.symbol, range),
    [stock.symbol, range]
  );
  const prediction = useMemo(
    () => getPredictions(stock.symbol, preferences.defaultHorizon),
    [stock.symbol, preferences.defaultHorizon]
  );
  const models = useMemo(
    () => getModelComparison(stock.symbol, preferences.defaultHorizon),
    [stock.symbol, preferences.defaultHorizon]
  );
  const stockHistoryLogs = useMemo(
    () => getPredictionHistory().filter((h) => h.symbol === stock.symbol),
    [stock.symbol]
  );

  const toggleOverlay = (key: keyof IndicatorToggles) => {
    setOverlays((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        {/* Back + Breadcrumb */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('/explorer')}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Stock Explorer
          </button>
          <DemoDisclosure compact />
        </div>

        {/* Company Header */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#12151B]">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {stock.name}
                </h1>
                <span className="font-mono-tabular text-sm font-semibold text-indigo-600 dark:text-indigo-400">
                  {stock.symbol}
                </span>
                <LiquidHeart
                  symbol={stock.symbol}
                  active={isWatchlisted(stock.symbol)}
                  onToggle={() => toggleWatchlist(stock.symbol)}
                  size={20}
                />
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {stock.sector} · {stock.industry} · {stock.marketCapTier} · Market Cap{' '}
                {formatMarketCapCr(stock.marketCapCr)}
              </p>
              <p className="mt-2.5 max-w-3xl text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {stock.description}
              </p>
            </div>

            <div className="flex flex-col items-start lg:items-end">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Simulated Last Close
              </div>
              <div className="mt-0.5 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
                {formatINR(stock.price)}
              </div>
              <div className="mt-1 flex items-center gap-2 text-xs">
                <SignedDeltaText
                  value={stock.changePercent}
                  formatted={`${formatSignedNumber(stock.change)} (${formatSignedPercent(
                    stock.changePercent
                  )})`}
                />
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 text-xs sm:grid-cols-4 lg:grid-cols-6 dark:border-white/8">
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">52W Range (Sim)</span>
              <div className="mt-0.5 font-mono-tabular font-medium text-slate-900 dark:text-slate-100">
                {formatINR(stock.week52Low, 0)} – {formatINR(stock.week52High, 0)}
              </div>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Volume</span>
              <div className="mt-0.5 font-mono-tabular font-medium text-slate-900 dark:text-slate-100">
                {formatCompactVolume(stock.volume)}
              </div>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Beta (vs NIFTY)</span>
              <div className="mt-0.5 font-mono-tabular font-medium text-slate-900 dark:text-slate-100">
                {stock.beta.toFixed(2)}
              </div>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">P/E Ratio (Sim)</span>
              <div className="mt-0.5 font-mono-tabular font-medium text-slate-900 dark:text-slate-100">
                {stock.peRatio.toFixed(1)}x
              </div>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Annualized Vol</span>
              <div className="mt-0.5 font-mono-tabular font-medium text-slate-900 dark:text-slate-100">
                {stock.volatilityAnnualized.toFixed(1)}%
              </div>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">AI Outlook</span>
              <div className="mt-0.5">
                <DirectionIndicator direction={stock.predictionDirection} />
              </div>
            </div>
          </div>
        </section>

        {/* Price Chart + Technical Indicator Toggles */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#12151B]">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center dark:border-white/8">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Overlays:
              </span>
              {(
                [
                  { key: 'sma20', label: 'SMA 20' },
                  { key: 'ema50', label: 'EMA 50' },
                  { key: 'bollinger', label: 'Bollinger' },
                  { key: 'volume', label: 'Volume' },
                ] as { key: keyof IndicatorToggles; label: string }[]
              ).map((item) => {
                const active = Boolean(overlays[item.key]);
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleOverlay(item.key)}
                    className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/5'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <TabPillGuide
                ariaLabel="Stock chart style"
                value={chartStyle}
                onChange={(v) => setChartStyle(v as ChartStyle)}
                options={[
                  { value: 'candlestick', label: 'Candles' },
                  { value: 'area', label: 'Area' },
                  { value: 'line', label: 'Line' },
                ]}
              />
              <TabPillGuide
                ariaLabel="Stock chart range"
                value={range}
                onChange={(v) => setRange(v as TimeRange)}
                options={[
                  { value: '1D', label: '1D' },
                  { value: '1W', label: '1W' },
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
              indicators={overlays}
              height={360}
              isCurrency
              label={`${stock.symbol} interactive chart`}
            />
          </div>
        </section>

        {/* Technical Indicators Grid */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-white/8 dark:bg-[#12151B]">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Technical Indicators
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-white/8 dark:bg-[#161A22]">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>SMA (20) / EMA (50)</span>
                <InfoTooltip
                  label="SMA and EMA"
                  text="Simple and Exponential Moving Averages smooth short-term noise to track prevailing trend direction."
                />
              </div>
              <div className="mt-1.5 font-mono-tabular text-sm font-semibold text-slate-900 dark:text-white">
                {formatINR(indicators.sma20)} / {formatINR(indicators.ema50)}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-white/8 dark:bg-[#161A22]">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>RSI (14)</span>
                <InfoTooltip
                  label="RSI 14"
                  text="Relative Strength Index measures momentum on a 0–100 scale. Above 70 often indicates stretched buying; below 30 indicates oversold pressure."
                />
              </div>
              <div className="mt-1.5 font-mono-tabular text-sm font-semibold text-slate-900 dark:text-white">
                {indicators.rsi14.toFixed(1)}{' '}
                <span className="text-xs font-normal text-slate-500">
                  ({indicators.rsi14 > 68 ? 'Overbought Zone' : indicators.rsi14 < 34 ? 'Oversold Zone' : 'Balanced'})
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-white/8 dark:bg-[#161A22]">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>MACD (12, 26, 9)</span>
                <InfoTooltip
                  label="MACD"
                  text="Moving Average Convergence Divergence tracks momentum shifts between 12-day and 26-day EMAs relative to a 9-day signal."
                />
              </div>
              <div className="mt-1.5 font-mono-tabular text-sm font-semibold text-slate-900 dark:text-white">
                {indicators.macdLine.toFixed(2)} (Sig {indicators.macdSignal.toFixed(2)})
              </div>
            </div>

            <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-white/8 dark:bg-[#161A22]">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>ATR (14) & Bollinger</span>
                <InfoTooltip
                  label="ATR and Bollinger Bands"
                  text="Average True Range quantifies daily price swing width; Bollinger Bands frame ±2 standard deviation envelopes around the 20-day mean."
                />
              </div>
              <div className="mt-1.5 font-mono-tabular text-sm font-semibold text-slate-900 dark:text-white">
                ATR {formatINR(indicators.atr14)} · BB [{formatINR(indicators.bollingerLower, 0)}–
                {formatINR(indicators.bollingerUpper, 0)}]
              </div>
            </div>
          </div>
        </section>

        {/* AI Prediction + Model Comparison */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-white/8 dark:bg-[#12151B]">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  AI Prediction ({preferences.defaultHorizon} Horizon)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Central estimate {formatINR(prediction.centralTarget)} · Uncertainty range{' '}
                  {formatINR(prediction.expectedLow)} – {formatINR(prediction.expectedHigh)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate(`/predictions?symbol=${stock.symbol}`)}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Full Analysis
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-3">
              <PredictionFanChart series={prediction.series} height={240} />
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-white/8 dark:bg-[#12151B]">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Model Consensus
              </h2>
              <button
                type="button"
                onClick={() => navigate(`/models?symbol=${stock.symbol}`)}
                className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Open Model Arena
              </button>
            </div>
            <div className="mt-3 divide-y divide-slate-100 text-xs dark:divide-white/6">
              {models.slice(0, 5).map((m) => (
                <div key={m.modelId} className="flex items-center justify-between py-2.5">
                  <div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {m.modelName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Demo Acc {m.directionalAccuracy}%
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <DirectionIndicator direction={m.predictedDirection} compact />
                    <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                      {formatINR(m.centralEstimate)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Risk Analysis + News + Historical Accuracy */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4 dark:border-white/8 dark:bg-[#12151B]">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Risk Profile
              </h2>
              <button
                type="button"
                onClick={() => navigate(`/risk?symbol=${stock.symbol}`)}
                className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Deep Dive
              </button>
            </div>
            <dl className="mt-3 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400">1Y Volatility</dt>
                <dd className="font-mono-tabular font-semibold">{risk.historicalVolatility}%</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Max Drawdown</dt>
                <dd className="font-mono-tabular font-semibold text-rose-600 dark:text-rose-400">
                  {risk.maxDrawdown}%
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Daily VaR (95%)</dt>
                <dd className="font-mono-tabular font-semibold">-{risk.var95Daily}%</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Sharpe / Sortino</dt>
                <dd className="font-mono-tabular font-semibold">
                  {risk.sharpeRatio} / {risk.sortinoRatio}
                </dd>
              </div>
            </dl>
            <p className="mt-3 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-600 dark:border-white/8 dark:text-slate-400">
              {risk.interpretation}
            </p>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4 dark:border-white/8 dark:bg-[#12151B]">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Related Simulated News
            </h2>
            {news.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                No recent sample articles linked directly to {stock.symbol}.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 dark:divide-white/6">
                {news.slice(0, 3).map((n) => (
                  <li key={n.id} className="py-2.5">
                    <button
                      type="button"
                      onClick={() => navigate(`/news?article=${n.id}`)}
                      className="cursor-pointer text-left"
                    >
                      <div className="text-xs font-medium text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400">
                        {n.headline}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <DirectionIndicator direction={n.sentiment} compact />
                        <span>·</span>
                        <span>{n.timestamp}</span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4 dark:border-white/8 dark:bg-[#12151B]">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Historical Accuracy
              </h2>
              <button
                type="button"
                onClick={() => navigate('/history')}
                className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Full Log
              </button>
            </div>
            {stockHistoryLogs.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                No archived demo forecasts logged for {stock.symbol} in this sample window.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5 text-xs">
                {stockHistoryLogs.map((log) => (
                  <li
                    key={log.id}
                    className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-white/8 dark:bg-[#161A22]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                        {log.predictionDate} · {log.horizon}
                      </span>
                      <span
                        className={`font-semibold ${
                          log.outcome === 'Missed'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {log.outcome}
                      </span>
                    </div>
                    <div className="mt-1 font-mono-tabular text-slate-800 dark:text-slate-200">
                      Range {formatINR(log.predictedLow, 0)}–{formatINR(log.predictedHigh, 0)} · Actual{' '}
                      {formatINR(log.actualPrice)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </PageTransition>
  );
};
