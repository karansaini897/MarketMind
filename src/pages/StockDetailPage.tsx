import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import {
  fetchStockHistoryWithMeta,
  getModelConsensus,
  getPredictionHistory,
  getPredictions,
  getStockDetails,
  getStockHistory,
  getStockList,
} from '../services/marketService';
import { useMlArtifacts } from '../hooks/useMlArtifacts';
import { MlStatusBadge } from '../components/ui/MlStatusBadge';
import {
  requestExplainMove,
  type ExplainMoveData,
  type GroundedSource,
} from '../services/analystService';
import type { CandlePoint, ChartStyle, TimeRange } from '../types/market';
import type { DataSourceMeta } from '../types/dataSource';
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
import { SentimentOverlayBar } from '../components/charts/SentimentOverlayBar';
import {
  getSentimentsForSymbol,
  normalizeDateKey,
  partitionCachedHeadlines,
  upsertSentiments,
} from '../services/sentiment/sentimentStore';
import { defaultSentimentProvider } from '../services/sentiment/geminiSentimentProvider';
import type { HeadlineInput, ScoredSentiment } from '../services/sentiment/types';
import { ExplainMoveDrawer } from '../components/analyst/ExplainMoveDrawer';
import { DataSourceBadge } from '../components/ui/DataSourceBadge';
import {
  AISignalTag,
  DirectionIndicator,
  InfoTooltip,
  SignedDeltaText,
} from '../components/ui/SignalBadges';
import { useApp } from '../context/AppContext';
import { usePaper } from '../context/PaperContext';

export const StockDetailPage: React.FC = () => {
  const { symbol = 'RELIANCE' } = useParams();
  const navigate = useNavigate();
  const { isWatchlisted, toggleWatchlist, preferences, dataSource } = useApp();
  const { openOrderTicket } = usePaper();

  const [range, setRange] = useState<TimeRange>('6M');
  const [chartStyle, setChartStyle] = useState<ChartStyle>('candlestick');
  const [overlays, setOverlays] = useState<IndicatorToggles>({
    sma20: true,
    ema50: false,
    bollinger: false,
    volume: true,
  });

  const [liveCandles, setLiveCandles] = useState<CandlePoint[] | null>(null);
  const [historyMeta, setHistoryMeta] = useState<DataSourceMeta | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedCandle, setSelectedCandle] = useState<CandlePoint | null>(null);
  const [explainLoading, setExplainLoading] = useState(false);
  const [explainError, setExplainError] = useState<string | null>(null);
  const [explainData, setExplainData] = useState<ExplainMoveData | null>(null);
  const [explainSources, setExplainSources] = useState<GroundedSource[]>([]);
  const [explainCached, setExplainCached] = useState(false);

  const details = useMemo(
    () => getStockDetails(symbol),
    // Re-evaluate when live quotes hydrate or live history updates the map
    [symbol, dataSource.source, dataSource.asOf, liveCandles]
  );
  const { stock, indicators, news, risk } = details;
  const allStocks = useMemo(() => getStockList(), [dataSource.source, dataSource.asOf]);

  const [sentimentScoring, setSentimentScoring] = useState(false);
  const [sentimentError, setSentimentError] = useState<string | null>(null);
  const [cachedSymbolSentiments, setCachedSymbolSentiments] = useState<ScoredSentiment[]>(() =>
    getSentimentsForSymbol(stock.symbol)
  );

  useEffect(() => {
    setCachedSymbolSentiments(getSentimentsForSymbol(stock.symbol));
    setSentimentError(null);
  }, [stock.symbol]);

  const headlineInputs: HeadlineInput[] = useMemo(
    () =>
      news.map((n) => ({
        id: n.id,
        symbol: stock.symbol,
        sector: stock.sector,
        date: normalizeDateKey(n.timestamp),
        headline: n.headline,
        summary: n.summary,
        source: n.source,
      })),
    [news, stock.symbol, stock.sector]
  );

  const sentimentPartition = useMemo(
    () => partitionCachedHeadlines(headlineInputs),
    [headlineInputs, cachedSymbolSentiments]
  );

  const handleScoreStockHeadlines = useCallback(async () => {
    if (sentimentPartition.uncached.length === 0) return;
    setSentimentScoring(true);
    setSentimentError(null);
    const res = await defaultSentimentProvider.scoreBatch(sentimentPartition.uncached);
    setSentimentScoring(false);
    if (res.ok) {
      upsertSentiments(res.items);
      setCachedSymbolSentiments(getSentimentsForSymbol(stock.symbol));
    } else {
      setSentimentError(res.error);
    }
  }, [sentimentPartition.uncached, stock.symbol]);

  useEffect(() => {
    let active = true;
    setLiveCandles(null);
    setHistoryMeta(null);
    fetchStockHistoryWithMeta(stock.symbol, range).then((res) => {
      if (!active) return;
      if (res.candles.length >= 5) {
        setLiveCandles(res.candles);
        setHistoryMeta(res.meta);
      }
    });
    return () => {
      active = false;
    };
  }, [stock.symbol, range]);

  const candles = useMemo(
    () => liveCandles ?? getStockHistory(stock.symbol, range),
    [liveCandles, stock.symbol, range]
  );

  const activeMeta = historyMeta ?? details.meta;
  const isLiveOrDelayed = activeMeta.source !== 'demo';

  const runExplain = useCallback(
    async (candle: CandlePoint) => {
      setSelectedCandle(candle);
      setDrawerOpen(true);
      setExplainLoading(true);
      setExplainError(null);
      setExplainData(null);
      setExplainSources([]);
      setExplainCached(false);

      const idx = candles.findIndex((c) => c.time === candle.time);
      const prevClose = idx > 0 ? candles[idx - 1].close : candle.open;
      const changePct = prevClose > 0 ? Number((((candle.close - prevClose) / prevClose) * 100).toFixed(2)) : 0;

      const res = await requestExplainMove({
        symbol: stock.symbol,
        companyName: stock.name,
        sector: stock.sector,
        date: candle.time,
        rangeLabel: `${candle.time} daily session`,
        candle: {
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close,
          volume: candle.volume,
          prevClose,
          changePct,
        },
        technicals: {
          sma20: indicators.sma20,
          ema50: indicators.ema50,
          rsi14: indicators.rsi14,
          atr14: indicators.atr14,
        },
      });

      setExplainLoading(false);
      if (res.ok) {
        setExplainData(res.data);
        setExplainSources(res.sources ?? []);
        setExplainCached(Boolean(res.cached));
      } else {
        setExplainError(res.error);
      }
    },
    [candles, stock.symbol, stock.name, stock.sector, indicators]
  );

  const mlState = useMlArtifacts();
  const prediction = useMemo(
    () => getPredictions(stock.symbol, preferences.defaultHorizon),
    [stock.symbol, stock.price, preferences.defaultHorizon, liveCandles]
  );
  const consensus = useMemo(
    () => getModelConsensus(stock.symbol, preferences.defaultHorizon),
    [stock.symbol, preferences.defaultHorizon, mlState.status, mlState.trainedAt]
  );
  const stockHistoryLogs = useMemo(
    () => getPredictionHistory().filter((h) => h.symbol === stock.symbol),
    [stock.symbol]
  );
  const sectorPeers = useMemo(
    () => allStocks.filter((s) => s.sector === stock.sector && s.symbol !== stock.symbol),
    [allStocks, stock.sector, stock.symbol]
  );

  const rangePositionPct = Math.min(
    100,
    Math.max(
      0,
      ((stock.price - stock.week52Low) / Math.max(1, stock.week52High - stock.week52Low)) * 100
    )
  );

  const toggleOverlay = (key: keyof IndicatorToggles) => {
    setOverlays((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('/explorer')}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#474139] hover:text-[#1C1915] dark:text-[#C6BEB0] dark:hover:text-[#F4EFE5]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Stock Explorer
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <DataSourceBadge override={historyMeta ?? details.meta} />
            <button
              type="button"
              onClick={() => openOrderTicket({ symbol: stock.symbol, side: 'BUY', quantity: 1 })}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#2563EB]/45 bg-[#2563EB]/12 px-2.5 text-xs font-semibold text-[#1D5AD1] transition-colors hover:bg-[#2563EB]/20 whitespace-nowrap dark:text-[#60A5FA]"
            >
              Paper Buy
            </button>
            <button
              type="button"
              onClick={() => openOrderTicket({ symbol: stock.symbol, side: 'SELL', quantity: 1 })}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-500/20 whitespace-nowrap dark:text-rose-300"
            >
              Paper Sell
            </button>
            <button
              type="button"
              data-tour="ai-analyst"
              onClick={() => {
                const latest = candles[candles.length - 1];
                if (latest) void runExplain(latest);
              }}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#EC72C5]/45 bg-[#EC72C5]/12 px-3 text-xs font-semibold text-[#A91E73] transition-colors hover:bg-[#EC72C5]/20 whitespace-nowrap dark:text-[#EC72C5]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Why did this move?
            </button>
          </div>
        </div>

        {/* Research Terminal Masthead */}
        <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-display text-2xl font-bold tracking-tight text-[#1C1915] dark:text-[#F4EFE5]">
                  {stock.name}
                </h1>
                <span className="font-mono-tabular text-sm font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                  NSE:{stock.symbol}
                </span>
                <LiquidHeart
                  symbol={stock.symbol}
                  active={isWatchlisted(stock.symbol)}
                  onToggle={() => toggleWatchlist(stock.symbol)}
                  size={20}
                />
              </div>
              <p className="mt-1 text-xs text-[#635B50] dark:text-[#C6BEB0]">
                {stock.sector} · {stock.industry} · {stock.marketCapTier} · Market Cap{' '}
                {formatMarketCapCr(stock.marketCapCr)}
              </p>
              <p className="mt-2.5 max-w-3xl text-xs leading-relaxed text-[#474139] dark:text-[#C6BEB0]">
                {stock.description}
              </p>
            </div>

            <div className="flex flex-col items-start lg:items-end">
              <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">
                Last Close ({activeMeta.source.toUpperCase()})
              </div>
              <div className="mt-0.5 font-mono-tabular text-2xl font-bold text-[#1C1915] dark:text-[#F4EFE5]">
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

          <div className="mt-4 grid grid-cols-2 gap-4 border-t border-[rgba(28,25,21,0.08)] pt-4 text-xs sm:grid-cols-3 lg:grid-cols-6 dark:border-[rgba(244,239,229,0.12)]">
            <div className="col-span-2 sm:col-span-1">
              <div className="flex justify-between text-[11px] text-[#635B50] dark:text-[#9D9587]">
                <span>{isLiveOrDelayed ? '52W Range' : '52W Range (Sim)'}</span>
                <span className="font-mono-tabular">{Math.round(rangePositionPct)}%</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#DDD6C6] dark:bg-[#1A1815]">
                <div
                  style={{ width: `${rangePositionPct}%` }}
                  className="h-full rounded-full bg-[#60A5FA]"
                />
              </div>
              <div className="mt-1 flex justify-between font-mono-tabular text-[10px] text-[#474139] dark:text-[#C6BEB0]">
                <span>{formatINR(stock.week52Low, 0)}</span>
                <span>{formatINR(stock.week52High, 0)}</span>
              </div>
            </div>
            <div>
              <span className="text-[11px] text-[#635B50] dark:text-[#9D9587]">Volume</span>
              <div className="mt-0.5 font-mono-tabular font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                {formatCompactVolume(stock.volume)}
              </div>
            </div>
            <div>
              <span className="text-[11px] text-[#635B50] dark:text-[#9D9587]">Beta (vs NIFTY)</span>
              <div className="mt-0.5 font-mono-tabular font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                {stock.beta.toFixed(2)}
              </div>
            </div>
            <div>
              <span className="text-[11px] text-[#635B50] dark:text-[#9D9587]">P/E Ratio (Sim)</span>
              <div className="mt-0.5 font-mono-tabular font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                {stock.peRatio.toFixed(1)}x
              </div>
            </div>
            <div>
              <span className="text-[11px] text-[#635B50] dark:text-[#9D9587]">Annualized Vol</span>
              <div className="mt-0.5 font-mono-tabular font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                {stock.volatilityAnnualized.toFixed(1)}%
              </div>
            </div>
            <div>
              <span className="text-[11px] text-[#635B50] dark:text-[#9D9587]">AI Outlook</span>
              <div className="mt-0.5 flex items-center gap-1.5">
                <DirectionIndicator direction={stock.predictionDirection} compact />
                <AISignalTag label={`${stock.aiConfidenceScore}%`} compact />
              </div>
            </div>
          </div>
        </section>

        {/* Price Chart + Technical Indicator Toggles */}
        <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
          <div className="flex flex-col justify-between gap-3 border-b border-[rgba(28,25,21,0.08)] pb-4 lg:flex-row lg:items-center dark:border-[rgba(244,239,229,0.12)]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-[#635B50] dark:text-[#C6BEB0]">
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
                        ? 'border-[#2563EB]/50 bg-[#2563EB]/12 text-[#2563EB] dark:border-[#60A5FA]/50 dark:bg-[#60A5FA]/15 dark:text-[#60A5FA]'
                        : 'border-[rgba(28,25,21,0.12)] text-[#474139] hover:bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.14)] dark:text-[#C6BEB0] dark:hover:bg-[#282520]'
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

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
            <span>Tip: Click any candle or bar on the chart to explain that session with Gemini Search grounding.</span>
          </div>

          <div className="mt-2">
            <FinancialChart
              candles={candles}
              chartStyle={chartStyle}
              indicators={overlays}
              height={370}
              isCurrency
              label={`${stock.symbol} interactive chart`}
              onCandleClick={(c) => void runExplain(c)}
            />
          </div>

          <SentimentOverlayBar
            symbol={stock.symbol}
            scoredItems={cachedSymbolSentiments}
            totalHeadlineCount={headlineInputs.length}
            unscoredCount={sentimentPartition.uncached.length}
            scoring={sentimentScoring}
            scoreError={sentimentError}
            onScoreHeadlines={() => void handleScoreStockHeadlines()}
          />
        </section>

        {/* Technical Indicators Grid */}
        <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
          <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
            Technical Indicators
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-[rgba(28,25,21,0.08)] bg-[#EBE6DA]/70 p-3.5 dark:border-[rgba(244,239,229,0.1)] dark:bg-[#282520]">
              <div className="flex items-center justify-between text-xs text-[#635B50] dark:text-[#C6BEB0]">
                <span>SMA (20) / EMA (50)</span>
                <InfoTooltip
                  label="SMA and EMA"
                  text="Simple and Exponential Moving Averages smooth short-term noise to track prevailing trend direction."
                />
              </div>
              <div className="mt-1.5 font-mono-tabular text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                {formatINR(indicators.sma20)} / {formatINR(indicators.ema50)}
              </div>
            </div>

            <div className="rounded-lg border border-[rgba(28,25,21,0.08)] bg-[#EBE6DA]/70 p-3.5 dark:border-[rgba(244,239,229,0.1)] dark:bg-[#282520]">
              <div className="flex items-center justify-between text-xs text-[#635B50] dark:text-[#C6BEB0]">
                <span>RSI (14)</span>
                <InfoTooltip
                  label="RSI 14"
                  text="Relative Strength Index measures momentum on a 0–100 scale. Above 70 often indicates stretched buying; below 30 indicates oversold pressure."
                />
              </div>
              <div className="mt-1.5 font-mono-tabular text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                {indicators.rsi14.toFixed(1)}{' '}
                <span className="text-xs font-normal text-[#635B50] dark:text-[#C6BEB0]">
                  ({indicators.rsi14 > 68 ? 'Overbought' : indicators.rsi14 < 34 ? 'Oversold' : 'Balanced'})
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-[rgba(28,25,21,0.08)] bg-[#EBE6DA]/70 p-3.5 dark:border-[rgba(244,239,229,0.1)] dark:bg-[#282520]">
              <div className="flex items-center justify-between text-xs text-[#635B50] dark:text-[#C6BEB0]">
                <span>MACD (12, 26, 9)</span>
                <InfoTooltip
                  label="MACD"
                  text="Moving Average Convergence Divergence tracks momentum shifts between 12-day and 26-day EMAs relative to a 9-day signal."
                />
              </div>
              <div className="mt-1.5 font-mono-tabular text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                {indicators.macdLine.toFixed(2)} (Sig {indicators.macdSignal.toFixed(2)})
              </div>
            </div>

            <div className="rounded-lg border border-[rgba(28,25,21,0.08)] bg-[#EBE6DA]/70 p-3.5 dark:border-[rgba(244,239,229,0.1)] dark:bg-[#282520]">
              <div className="flex items-center justify-between text-xs text-[#635B50] dark:text-[#C6BEB0]">
                <span>ATR (14) & Bollinger</span>
                <InfoTooltip
                  label="ATR and Bollinger Bands"
                  text="Average True Range quantifies daily price swing width; Bollinger Bands frame ±2 standard deviation envelopes around the 20-day mean."
                />
              </div>
              <div className="mt-1.5 font-mono-tabular text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                ATR {formatINR(indicators.atr14)} · [{formatINR(indicators.bollingerLower, 0)}–
                {formatINR(indicators.bollingerUpper, 0)}]
              </div>
            </div>
          </div>
        </section>

        {/* AI Prediction + Model Consensus */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 lg:col-span-7 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                    AI Prediction ({preferences.defaultHorizon} Horizon)
                  </h2>
                  <AISignalTag label="Volatility Range" compact />
                </div>
                <p className="text-xs text-[#635B50] dark:text-[#C6BEB0]">
                  Realized volatility band (not a price target): {formatINR(prediction.expectedLow)} to{' '}
                  {formatINR(prediction.expectedHigh)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate(`/predictions?symbol=${stock.symbol}`)}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline dark:text-[#60A5FA]"
              >
                Full Analysis
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-3">
              <PredictionFanChart
                series={prediction.series}
                technicalReference={indicators.sma20}
                height={250}
              />
            </div>
          </section>

          <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 lg:col-span-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                  {consensus.available ? 'ML Model Consensus' : 'Rule Baseline Consensus'}
                </h2>
                <MlStatusBadge status={mlState.status} trainedAt={mlState.trainedAt} compact />
              </div>
              <button
                type="button"
                onClick={() => navigate(`/models?symbol=${stock.symbol}`)}
                className="cursor-pointer text-xs font-medium text-[#2563EB] hover:underline dark:text-[#60A5FA]"
              >
                Open Model Arena
              </button>
            </div>
            <p className="mt-1 text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
              Directional probability for {consensus.mlHorizon} forward return, not a price target.
            </p>
            <div className="mt-3 divide-y divide-[rgba(28,25,21,0.06)] text-xs dark:divide-[rgba(244,239,229,0.08)]">
              {consensus.models.slice(0, 5).map((m) => (
                <div key={m.modelKey} className="flex items-center justify-between py-2.5">
                  <div>
                    <div className="font-medium text-[#1C1915] dark:text-[#F4EFE5]">
                      {m.modelLabel}
                    </div>
                    <div className="text-[11px] text-[#635B50] dark:text-[#9D9587]">
                      {m.testAccuracy !== null
                        ? `${m.source === 'baseline' ? 'Hit rate' : 'Test acc'} ${(m.testAccuracy * 100).toFixed(1)}%`
                        : m.family}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <DirectionIndicator direction={m.direction} compact />
                    <span className="font-mono-tabular font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                      {(m.probUp * 100).toFixed(1)}% Up
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Sector Peer Comparison */}
        {sectorPeers.length > 0 && (
          <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
              {stock.sector} Sector Peer Comparison
            </h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[rgba(28,25,21,0.08)] text-[#635B50] dark:border-[rgba(244,239,229,0.12)] dark:text-[#9D9587]">
                  <tr>
                    <th className="pb-2.5 font-medium">Peer</th>
                    <th className="pb-2.5 text-right font-medium">Price</th>
                    <th className="pb-2.5 text-right font-medium">1D Change</th>
                    <th className="pb-2.5 text-right font-medium">P/E</th>
                    <th className="pb-2.5 text-right font-medium">Beta</th>
                    <th className="pb-2.5 text-right font-medium">AI Signal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgba(28,25,21,0.06)] dark:divide-[rgba(244,239,229,0.08)]">
                  {sectorPeers.map((peer) => (
                    <tr
                      key={peer.symbol}
                      onClick={() => navigate(`/stocks/${peer.symbol}`)}
                      className="cursor-pointer transition-colors hover:bg-[#EBE6DA]/70 dark:hover:bg-[#282520]"
                    >
                      <td className="py-2.5 font-medium text-[#2563EB] dark:text-[#60A5FA]">
                        {peer.symbol}{' '}
                        <span className="font-normal text-[#635B50] dark:text-[#C6BEB0]">
                          · {peer.name}
                        </span>
                      </td>
                      <td className="py-2.5 text-right font-mono-tabular">{formatINR(peer.price)}</td>
                      <td className="py-2.5 text-right">
                        <SignedDeltaText
                          value={peer.changePercent}
                          formatted={formatSignedPercent(peer.changePercent)}
                        />
                      </td>
                      <td className="py-2.5 text-right font-mono-tabular">{peer.peRatio.toFixed(1)}x</td>
                      <td className="py-2.5 text-right font-mono-tabular">{peer.beta.toFixed(2)}</td>
                      <td className="py-2.5 text-right">
                        <DirectionIndicator direction={peer.predictionDirection} compact />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Risk Analysis + News + Historical Accuracy */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 lg:col-span-4 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                Risk Profile
              </h2>
              <button
                type="button"
                onClick={() => navigate(`/risk?symbol=${stock.symbol}`)}
                className="cursor-pointer text-xs font-medium text-[#2563EB] hover:underline dark:text-[#60A5FA]"
              >
                Deep Dive
              </button>
            </div>
            <dl className="mt-3 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-[#635B50] dark:text-[#C6BEB0]">1Y Volatility</dt>
                <dd className="font-mono-tabular font-semibold">{risk.historicalVolatility}%</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#635B50] dark:text-[#C6BEB0]">Max Drawdown</dt>
                <dd className="font-mono-tabular font-semibold text-rose-600 dark:text-rose-400">
                  {risk.maxDrawdown}%
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#635B50] dark:text-[#C6BEB0]">Daily VaR (95%)</dt>
                <dd className="font-mono-tabular font-semibold">-{risk.var95Daily}%</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#635B50] dark:text-[#C6BEB0]">Sharpe / Sortino</dt>
                <dd className="font-mono-tabular font-semibold">
                  {risk.sharpeRatio} / {risk.sortinoRatio}
                </dd>
              </div>
            </dl>
            <p className="mt-3 border-t border-[rgba(28,25,21,0.08)] pt-3 text-xs leading-relaxed text-[#474139] dark:border-[rgba(244,239,229,0.1)] dark:text-[#C6BEB0]">
              {risk.interpretation}
            </p>
          </section>

          <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 lg:col-span-4 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
              Related Simulated News
            </h2>
            {news.length === 0 ? (
              <p className="mt-3 text-xs text-[#635B50] dark:text-[#C6BEB0]">
                No recent sample articles linked directly to {stock.symbol}.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[rgba(28,25,21,0.06)] dark:divide-[rgba(244,239,229,0.08)]">
                {news.slice(0, 3).map((n) => (
                  <li key={n.id} className="py-2.5">
                    <button
                      type="button"
                      onClick={() => navigate(`/news?article=${n.id}`)}
                      className="cursor-pointer text-left"
                    >
                      <div className="text-xs font-medium text-[#1C1915] hover:text-[#2563EB] dark:text-[#F4EFE5] dark:hover:text-[#60A5FA]">
                        {n.headline}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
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

          <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 lg:col-span-4 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                Historical Accuracy
              </h2>
              <button
                type="button"
                onClick={() => navigate('/history')}
                className="cursor-pointer text-xs font-medium text-[#2563EB] hover:underline dark:text-[#60A5FA]"
              >
                Full Log
              </button>
            </div>
            {stockHistoryLogs.length === 0 ? (
              <p className="mt-3 text-xs text-[#635B50] dark:text-[#C6BEB0]">
                No archived demo forecasts logged for {stock.symbol} in this sample window.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5 text-xs">
                {stockHistoryLogs.map((log) => (
                  <li
                    key={log.id}
                    className="rounded-lg border border-[rgba(28,25,21,0.08)] bg-[#EBE6DA]/70 p-3 dark:border-[rgba(244,239,229,0.1)] dark:bg-[#282520]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tabular text-[#635B50] dark:text-[#C6BEB0]">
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
                    <div className="mt-1 font-mono-tabular text-[#1C1915] dark:text-[#F4EFE5]">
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

      <ExplainMoveDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        symbol={stock.symbol}
        companyName={stock.name}
        candle={selectedCandle}
        changePct={(() => {
          if (!selectedCandle) return undefined;
          const i = candles.findIndex((c) => c.time === selectedCandle.time);
          const prev = i > 0 ? candles[i - 1].close : selectedCandle.open;
          return prev > 0 ? Number((((selectedCandle.close - prev) / prev) * 100).toFixed(2)) : 0;
        })()}
        loading={explainLoading}
        error={explainError}
        data={explainData}
        sources={explainSources}
        cached={explainCached}
        onRetry={() => {
          if (selectedCandle) void runExplain(selectedCandle);
        }}
      />
    </PageTransition>
  );
};
