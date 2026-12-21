import {
  buildModelComparisons,
  buildRiskMetrics,
  buildStockPrediction,
  CORRELATION_DATA,
  DEFAULT_PORTFOLIOS,
  HISTORICAL_FORECASTS,
  MARKET_INDICES,
  MARKET_OVERVIEW_DATA,
  NEWS_ARTICLES,
  STOCK_CANDLES,
  STOCK_MAP as SEED_STOCK_MAP,
  STOCKS_LIST as SEED_STOCKS_LIST,
} from '../data/seed';
import { buildExtraStockSummaries, getOrGenerateExtraCandles } from '../data/nifty50';
import type {
  CandlePoint,
  CorrelationMatrixData,
  Direction,
  HistoricalForecastRecord,
  MarketIndex,
  MarketOverviewData,
  ModelForecast,
  NewsArticle,
  PredictionHorizon,
  RiskMetrics,
  ScenarioInputs,
  ScenarioOutput,
  SimulatedPortfolio,
  StockPrediction,
  StockSummary,
  TechnicalIndicatorSnapshot,
  TimeRange,
} from '../types/market';
import type {
  DataSourceMeta,
  DataSourceMode,
  DatasetInventoryItem,
  LiveQuotePayload,
} from '../types/dataSource';
import {
  buildNormalizedSeries,
  computePortfolioRiskProfile,
  deriveSignalsWorthWatching,
  runHypotheticalScenario,
  type ContextualRiskAlert,
  type MarketSignalObservation,
  type NormalizedSeriesItem,
} from '../utils/analytics';
import { computeTechnicalSnapshot } from '../utils/indicators';
import { LiveMarketProvider } from './providers/liveProvider';
import { SeedMarketProvider, fetchWithProviderFallback } from './providers/seedProvider';

/**
 * Runtime data-source state replacing hardcoded DEMO_MODE = true.
 * Hydrates from server-side Yahoo Finance proxy endpoints and falls back silently
 * to the deterministic seed dataset whenever the upstream feed is unreachable.
 */
const liveProvider = new LiveMarketProvider();
const seedProvider = new SeedMarketProvider();

const EXTRA_NIFTY50 = buildExtraStockSummaries();
const COMBINED_STOCKS: StockSummary[] = [...SEED_STOCKS_LIST];
const COMBINED_STOCK_MAP: Record<string, StockSummary> = { ...SEED_STOCK_MAP };
for (const extra of EXTRA_NIFTY50) {
  if (!COMBINED_STOCK_MAP[extra.symbol]) {
    COMBINED_STOCKS.push(extra);
    COMBINED_STOCK_MAP[extra.symbol] = extra;
  }
}

const LIVE_CANDLE_OVERRIDES = new Map<string, { candles: CandlePoint[]; meta: DataSourceMeta }>();
const LIVE_INDEX_OVERRIDES = new Map<string, LiveQuotePayload>();

let runtimeStatus: DataSourceMeta = {
  source: 'demo',
  asOf: '2026-12-16T10:00:00.000Z',
  isDelayed: true,
  reason: 'Initializing market data connection. Showing deterministic fallback until live quotes arrive.',
};

type Listener = (status: DataSourceMeta) => void;
const statusListeners = new Set<Listener>();
let hydratePromise: Promise<DataSourceMeta> | null = null;

function setRuntimeStatus(next: DataSourceMeta): void {
  runtimeStatus = next;
  for (const fn of statusListeners) fn(next);
}

export function getDataSourceStatus(): DataSourceMeta {
  return runtimeStatus;
}

export function subscribeDataSource(listener: Listener): () => void {
  statusListeners.add(listener);
  listener(runtimeStatus);
  return () => {
    statusListeners.delete(listener);
  };
}

/**
 * Kept as a live getter-style helper for Settings & docs without throwing when false.
 */
export function isDemoFallbackActive(): boolean {
  return runtimeStatus.source === 'demo';
}

export const DEMO_MODE = false;

export async function hydrateLiveMarketData(force = false): Promise<DataSourceMeta> {
  if (hydratePromise && !force) return hydratePromise;

  hydratePromise = (async () => {
    const indexIds = MARKET_INDICES.map((i) => i.symbol);
    const stockSymbols = COMBINED_STOCKS.slice(0, 20).map((s) => s.symbol);
    const allTargets = [...indexIds, ...stockSymbols];

    const { result, fellBack, reason } = await fetchWithProviderFallback(
      () => liveProvider.fetchQuotes(allTargets),
      async (errMsg) => {
        const seedRes = await seedProvider.fetchQuotes(allTargets);
        return {
          ...seedRes,
          meta: {
            source: 'demo' as DataSourceMode,
            asOf: seedRes.meta.asOf,
            isDelayed: true,
            reason: `Live feed unreachable (${errMsg}). Displaying deterministic fallback seed data.`,
          },
        };
      }
    );

    if (!fellBack && Object.keys(result.quotes).length > 0) {
      for (const idx of MARKET_INDICES) {
        const q = result.quotes[idx.symbol.toUpperCase()];
        if (q) {
          LIVE_INDEX_OVERRIDES.set(idx.id, q);
        }
      }
      for (const stk of COMBINED_STOCKS) {
        const q = result.quotes[stk.symbol.toUpperCase()];
        if (q) {
          const updated: StockSummary = {
            ...stk,
            price: q.price,
            previousClose: q.previousClose,
            change: q.change,
            changePercent: q.changePercent,
            volume: q.volume > 0 ? q.volume : stk.volume,
            week52High: Math.max(q.week52High, q.price),
            week52Low: q.week52Low > 0 ? Math.min(q.week52Low, q.price) : stk.week52Low,
          };
          COMBINED_STOCK_MAP[stk.symbol] = updated;
          const pos = COMBINED_STOCKS.findIndex((s) => s.symbol === stk.symbol);
          if (pos >= 0) COMBINED_STOCKS[pos] = updated;
        }
      }
      setRuntimeStatus({
        source: result.meta.isDelayed ? 'delayed' : 'live',
        asOf: result.meta.asOf,
        isDelayed: result.meta.isDelayed,
        reason: result.meta.isDelayed
          ? 'Connected to Yahoo Finance NSE/BSE feed (delayed exchange quotes).'
          : 'Connected to Yahoo Finance NSE/BSE feed.',
      });
    } else {
      setRuntimeStatus({
        source: 'demo',
        asOf: result.meta.asOf,
        isDelayed: true,
        reason: reason
          ? `Live feed unavailable (${reason}). Showing deterministic fallback.`
          : result.meta.reason,
      });
    }

    return runtimeStatus;
  })();

  return hydratePromise;
}

export async function fetchStockHistoryWithMeta(
  symbol: string,
  range: TimeRange
): Promise<{ candles: CandlePoint[]; meta: DataSourceMeta }> {
  const upper = symbol.toUpperCase();
  const { result, fellBack, reason } = await fetchWithProviderFallback(
    () => liveProvider.fetchHistory(upper, range),
    () => seedProvider.fetchHistory(upper, range)
  );
  if (!fellBack && result.candles.length >= 5) {
    LIVE_CANDLE_OVERRIDES.set(upper, { candles: result.candles, meta: result.meta });
    const existing = COMBINED_STOCK_MAP[upper];
    if (existing) {
      const last = result.candles[result.candles.length - 1];
      const prev = result.candles[result.candles.length - 2] ?? last;
      const shouldSyncPrice =
        runtimeStatus.source === 'demo' ||
        Math.abs(existing.price - last.close) / Math.max(1, last.close) > 0.05;
      if (shouldSyncPrice && last.close > 0) {
        const closes = result.candles.map((c) => c.close).filter((v) => v > 0);
        const hi = Math.max(...closes, last.high);
        const lo = Math.min(...closes, last.low);
        const change = Number((last.close - prev.close).toFixed(2));
        const changePercent =
          prev.close > 0 ? Number(((change / prev.close) * 100).toFixed(2)) : existing.changePercent;
        const updated: StockSummary = {
          ...existing,
          price: last.close,
          previousClose: prev.close,
          change,
          changePercent,
          volume: last.volume > 0 ? last.volume : existing.volume,
          week52High: Math.max(hi, last.close),
          week52Low: lo > 0 ? Math.min(lo, last.close) : existing.week52Low,
        };
        COMBINED_STOCK_MAP[upper] = updated;
        const pos = COMBINED_STOCKS.findIndex((s) => s.symbol === upper);
        if (pos >= 0) COMBINED_STOCKS[pos] = updated;
      }
    }
    return { candles: result.candles, meta: result.meta };
  }
  return {
    candles: result.candles,
    meta: {
      source: 'demo',
      asOf: result.meta.asOf,
      isDelayed: true,
      reason: reason ? `Fallback used: ${reason}` : result.meta.reason,
    },
  };
}

function getCandlesForSymbol(symbol: string): CandlePoint[] {
  const upper = symbol.toUpperCase();
  const live = LIVE_CANDLE_OVERRIDES.get(upper);
  if (live && live.candles.length >= 5) return live.candles;
  if (STOCK_CANDLES[upper]) return STOCK_CANDLES[upper];
  const seedAlias = upper === 'ULTRACEMCO' ? 'ULTRATECHCO' : upper;
  const lazy = getOrGenerateExtraCandles(seedAlias);
  if (lazy.length > 0) return lazy;
  return STOCK_CANDLES.RELIANCE;
}

function sliceCandlesByRange(candles: CandlePoint[], range: TimeRange): CandlePoint[] {
  const counts: Record<TimeRange, number> = {
    '1D': 22,
    '1W': 30,
    '1M': 42,
    '3M': 66,
    '6M': 130,
    '1Y': 252,
    ALL: candles.length,
  };
  const limit = counts[range] ?? candles.length;
  return candles.slice(-limit);
}

export function getDatasetInventory(): DatasetInventoryItem[] {
  const src = runtimeStatus.source;
  return [
    {
      id: 'quotes',
      label: 'NSE Equity & Index Quotes (NIFTY 50 + 6 Indices)',
      source: src,
      description:
        src === 'demo'
          ? 'Currently falling back to local deterministic seed snapshots.'
          : 'Fetched server-side from Yahoo Finance chart endpoints for .NS / ^NSEI tickers.',
      refreshPolicy: '60s server TTL cache',
    },
    {
      id: 'history',
      label: 'Daily OHLCV Price History',
      source: LIVE_CANDLE_OVERRIDES.size > 0 ? src : 'demo',
      description:
        LIVE_CANDLE_OVERRIDES.size > 0
          ? `${LIVE_CANDLE_OVERRIDES.size} instrument series hydrated from live feed; remaining tickers use lazy seed fallback.`
          : 'Lazy-loaded daily sessions from fallback seed until individual live history is fetched.',
      refreshPolicy: '15m server TTL cache',
    },
    {
      id: 'news',
      label: 'News Intelligence & Sentiment',
      source: 'ai-grounded',
      description:
        'Baseline editorial items are curated samples. Clicking "Score with Gemini" runs live server-side sentiment scoring; candle explanations and briefs use Google Search grounding.',
      refreshPolicy: 'On-demand, 10m hash cache',
    },
    {
      id: 'forecasts',
      label: 'Volatility Range Cone & Model Arena',
      source: 'computed',
      description:
        'Forecast cones are derived mathematically from realized rolling volatility and ATR scaled by sqrt(horizon). Model Arena backtests real Momentum, Mean Reversion, Volatility Regime, Naive, and Buy & Hold strategies.',
      refreshPolicy: 'Computed client-side (no lookahead)',
    },
    {
      id: 'ledger',
      label: 'Prediction Ledger & Calibration',
      source: 'computed',
      description:
        'User-generated forecasts are stored immutably in localStorage (and optionally /api/ledger) and automatically scored once matured.',
      refreshPolicy: 'Auto-scored on app load',
    },
    {
      id: 'risk',
      label: 'Risk Metrics, VaR, Drawdowns & Portfolio X-Ray',
      source: 'computed',
      description:
        'Computed directly from loaded candle history (variance decomposition, correlation clusters, and clearly labelled approximate historical shock replays).',
      refreshPolicy: 'Recomputed on holdings change',
    },
  ];
}

export function getMarketOverview(): MarketOverviewData {
  const indices = getMarketIndices();
  const isSim = runtimeStatus.source === 'demo';
  return {
    ...MARKET_OVERVIEW_DATA,
    asOfDate: isSim ? MARKET_OVERVIEW_DATA.asOfDate : runtimeStatus.asOf.slice(0, 10),
    lastUpdated: isSim
      ? MARKET_OVERVIEW_DATA.lastUpdated
      : `${new Date(runtimeStatus.asOf).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} IST (${runtimeStatus.source.toUpperCase()})`,
    isSimulated: true,
    indices,
  };
}

export function getMarketIndices(): MarketIndex[] {
  return MARKET_INDICES.map((idx) => {
    const override = LIVE_INDEX_OVERRIDES.get(idx.id);
    if (!override) return idx;
    return {
      ...idx,
      value: override.price,
      change: override.change,
      changePercent: override.changePercent,
    };
  });
}

export function getIndexHistory(indexId: string, range: TimeRange): CandlePoint[] {
  const idx = MARKET_INDICES.find((i) => i.id === indexId) ?? MARKET_INDICES[0];
  return sliceCandlesByRange(idx.candles, range);
}

export function getStockList(): StockSummary[] {
  return COMBINED_STOCKS;
}

export function getStockMap(): Record<string, StockSummary> {
  return COMBINED_STOCK_MAP;
}

export function getStockDetails(symbol: string): {
  stock: StockSummary;
  candles: CandlePoint[];
  indicators: TechnicalIndicatorSnapshot;
  news: NewsArticle[];
  risk: RiskMetrics;
  meta: DataSourceMeta;
} {
  const normalized = symbol.toUpperCase();
  const stock = COMBINED_STOCK_MAP[normalized] ?? COMBINED_STOCKS[0];
  const liveEntry = LIVE_CANDLE_OVERRIDES.get(stock.symbol);
  const candles = liveEntry?.candles ?? getCandlesForSymbol(stock.symbol);
  const indicators = computeTechnicalSnapshot(candles);
  const news = NEWS_ARTICLES.filter(
    (n) => n.relatedSymbols.includes(stock.symbol) || n.affectedSectors.includes(stock.sector)
  );
  const risk = STOCK_MAP_HAS(stock.symbol)
    ? buildRiskMetrics(stock.symbol)
    : computeRiskFromCandles(stock.symbol, candles, MARKET_INDICES[0].candles);

  return {
    stock,
    candles,
    indicators,
    news,
    risk,
    meta: liveEntry?.meta ?? runtimeStatus,
  };
}

function STOCK_MAP_HAS(sym: string): boolean {
  return Boolean(SEED_STOCK_MAP[sym]);
}

function computeRiskFromCandles(
  symbol: string,
  candles: CandlePoint[],
  benchmarkCandles: CandlePoint[]
): RiskMetrics {
  const closes = candles.map((c) => c.close).filter((v) => v > 0);
  const returns: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    returns.push((closes[i] - closes[i - 1]) / closes[i - 1]);
  }
  const n = returns.length;
  if (n < 5) {
    return buildRiskMetrics('RELIANCE');
  }
  const mean = returns.reduce((a, b) => a + b, 0) / n;
  const variance = returns.reduce((acc, r) => acc + (r - mean) ** 2, 0) / Math.max(1, n - 1);
  const dailyVol = Math.sqrt(variance);
  const annualizedVol = Number((dailyVol * Math.sqrt(252) * 100).toFixed(2));
  const sorted = [...returns].sort((a, b) => a - b);
  const varIdx = Math.max(0, Math.floor(0.05 * sorted.length));
  const var95 = Number((Math.abs(sorted[varIdx] ?? 0) * 100).toFixed(2));

  // Beta against NIFTY 50
  const benchCloses = benchmarkCandles.map((c) => c.close).filter((v) => v > 0);
  const benchRet: number[] = [];
  for (let i = 1; i < benchCloses.length; i++) {
    benchRet.push((benchCloses[i] - benchCloses[i - 1]) / benchCloses[i - 1]);
  }
  const overlap = Math.min(returns.length, benchRet.length);
  const rSlice = returns.slice(-overlap);
  const bSlice = benchRet.slice(-overlap);
  const bMean = bSlice.reduce((a, b) => a + b, 0) / Math.max(1, overlap);
  const rMean = rSlice.reduce((a, b) => a + b, 0) / Math.max(1, overlap);
  let cov = 0;
  let bVar = 0;
  for (let i = 0; i < overlap; i++) {
    cov += (rSlice[i] - rMean) * (bSlice[i] - bMean);
    bVar += (bSlice[i] - bMean) ** 2;
  }
  const beta = bVar > 0 ? Number(Math.max(0.2, Math.min(2.5, cov / bVar)).toFixed(2)) : 1.0;

  // Drawdown series & max drawdown
  let peak = closes[0];
  let maxDd = 0;
  const drawdownSeries: Array<{ date: string; drawdown: number }> = [];
  const step = Math.max(1, Math.floor(candles.length / 40));
  for (let i = 0; i < candles.length; i++) {
    const px = candles[i].close;
    if (px > peak) peak = px;
    const dd = peak > 0 ? ((px - peak) / peak) * 100 : 0;
    if (dd < maxDd) maxDd = dd;
    if (i % step === 0 || i === candles.length - 1) {
      drawdownSeries.push({ date: candles[i].time, drawdown: Number(dd.toFixed(2)) });
    }
  }
  const maxDrawdown = Number(Math.abs(maxDd).toFixed(2));
  const downside = returns.filter((r) => r < 0);
  const downVar =
    downside.reduce((acc, r) => acc + r * r, 0) / Math.max(1, downside.length);
  const downDev = Math.sqrt(downVar) * Math.sqrt(252);
  const annRet = mean * 252;
  const rf = 0.065;
  const sharpe = dailyVol > 0 ? Number(((annRet - rf) / (dailyVol * Math.sqrt(252))).toFixed(2)) : 0;
  const sortino = downDev > 0 ? Number(((annRet - rf) / downDev).toFixed(2)) : 0;

  const tailSlice = sorted.slice(0, Math.max(1, varIdx + 1));
  const cvar95 = Number(
    (Math.abs(tailSlice.reduce((a, b) => a + b, 0) / tailSlice.length) * 100).toFixed(2)
  );
  const sector = COMBINED_STOCK_MAP[symbol]?.sector ?? 'Equities';
  const buckets = [
    { label: '<-3%', min: -Infinity, max: -0.03, isTail: true },
    { label: '-3%..-1.5%', min: -0.03, max: -0.015, isTail: true },
    { label: '-1.5%..0%', min: -0.015, max: 0, isTail: false },
    { label: '0%..1.5%', min: 0, max: 0.015, isTail: false },
    { label: '1.5%..3%', min: 0.015, max: 0.03, isTail: false },
    { label: '>3%', min: 0.03, max: Infinity, isTail: false },
  ];
  const returnDistribution = buckets.map((b) => ({
    bucket: b.label,
    frequency: returns.filter((r) => r >= b.min && r < b.max).length,
    isTail: b.isTail,
  }));

  const marketSensitivity =
    beta >= 1.25
      ? 'High-beta cyclical sensitivity'
      : beta >= 0.85
        ? 'Broad-market aligned sensitivity'
        : 'Defensive lower-beta profile';

  const marketShare = Math.min(72, Math.max(25, Math.round(beta * 45)));
  const volShare = Math.min(35, Math.max(10, Math.round(annualizedVol * 0.9)));
  const idioShare = Math.max(8, 100 - marketShare - volShare);

  return {
    symbol,
    historicalVolatility: annualizedVol,
    maxDrawdown,
    beta,
    var95Daily: var95,
    cvar95Daily: cvar95,
    sharpeRatio: sharpe,
    sortinoRatio: sortino,
    marketSensitivity,
    drawdownSeries,
    returnDistribution,
    riskContributions: [
      { factor: 'Broad Market (NIFTY Beta)', sharePercent: marketShare },
      { factor: `${sector} Volatility Regime`, sharePercent: volShare },
      { factor: 'Stock-Specific Dispersion', sharePercent: idioShare },
    ],
    interpretation: `Computed from ${n} daily return sessions for ${symbol} (${sector}). Annualized volatility is ${annualizedVol}% with max drawdown of ${maxDrawdown}% and 95% daily VaR of ${var95}%.`,
  };
}

export function getStockHistory(symbol: string, range: TimeRange): CandlePoint[] {
  return sliceCandlesByRange(getCandlesForSymbol(symbol), range);
}

export function getTechnicalSnapshot(symbol: string): TechnicalIndicatorSnapshot {
  return computeTechnicalSnapshot(getCandlesForSymbol(symbol));
}

export function getCandlesBySymbol(symbol: string): CandlePoint[] {
  return getCandlesForSymbol(symbol);
}

export function getCandleMapForSymbols(symbols: string[]): Record<string, CandlePoint[]> {
  const map: Record<string, CandlePoint[]> = {};
  for (const sym of symbols) {
    map[sym.toUpperCase()] = getCandlesForSymbol(sym);
  }
  return map;
}

/**
 * Compute realized-volatility-based range cone directly from historical candles.
 * Never uses arbitrary price multipliers.
 */
export function buildVolatilityRangeForecast(
  symbolOrIndex: string,
  horizon: PredictionHorizon
): StockPrediction {
  const key = symbolOrIndex.trim();
  const idx = MARKET_INDICES.find(
    (i) => i.id.toLowerCase() === key.toLowerCase() || i.symbol.toLowerCase() === key.toLowerCase()
  );
  const candles = idx ? idx.candles : getCandlesForSymbol(key.toUpperCase());
  const current = idx
    ? getMarketIndices().find((i) => i.id === idx.id)?.value ?? idx.value
    : COMBINED_STOCK_MAP[key.toUpperCase()]?.price ?? candles[candles.length - 1]?.close ?? 1000;

  const closes = candles.map((c) => c.close);
  const returns: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    if (closes[i - 1] > 0) returns.push((closes[i] - closes[i - 1]) / closes[i - 1]);
  }
  const trailing = returns.slice(-60);
  const meanRet = trailing.reduce((a, b) => a + b, 0) / Math.max(1, trailing.length);
  const dailyVar =
    trailing.reduce((acc, r) => acc + Math.pow(r - meanRet, 2), 0) / Math.max(1, trailing.length);
  const dailyVol = Math.max(0.004, Math.sqrt(dailyVar));

  const horizonDays = horizon === '1D' ? 1 : horizon === '1W' ? 5 : horizon === '1M' ? 21 : 63;
  const horizonSigma = dailyVol * Math.sqrt(horizonDays);
  const halfBand = current * horizonSigma; // 1-sigma volatility band (approx 68% historical interval under normality)

  // Realized trailing 20-day drift is kept modest (not an aggressive price target)
  const drift20 = returns.slice(-20).reduce((a, b) => a + b, 0) / Math.max(1, Math.min(20, returns.length));
  const clampedDrift = Math.max(-0.0012, Math.min(0.0012, drift20));
  const central = Number((current * (1 + clampedDrift * horizonDays * 0.25)).toFixed(2));
  const expectedLow = Number(Math.max(1, central - halfBand).toFixed(2));
  const expectedHigh = Number((central + halfBand).toFixed(2));

  const dir: Direction =
    clampedDrift > 0.00035 ? 'Bullish' : clampedDrift < -0.00035 ? 'Bearish' : 'Neutral';

  const steps = horizon === '1D' ? 1 : horizon === '1W' ? 5 : horizon === '1M' ? 7 : 9;
  const recent = candles.slice(-26);
  const lastDate = recent[recent.length - 1]?.time ?? '2026-12-16';

  const series = [
    ...recent.slice(0, -1).map((c) => ({ date: c.time, actual: c.close })),
    {
      date: lastDate,
      actual: current,
      predictedCentral: current,
      upperBound: current,
      lowerBound: current,
    },
    ...Array.from({ length: steps }, (_, i) => {
      const p = (i + 1) / steps;
      const mid = Number((current + (central - current) * p).toFixed(2));
      const b = halfBand * Math.sqrt(p);
      return {
        date: `T+${Math.max(1, Math.round(p * horizonDays))}d`,
        predictedCentral: mid,
        upperBound: Number((mid + b).toFixed(2)),
        lowerBound: Number(Math.max(1, mid - b).toFixed(2)),
      };
    }),
  ];

  const annVolPct = Number((dailyVol * Math.sqrt(252) * 100).toFixed(1));
  const snap = computeTechnicalSnapshot(candles);
  const atrPct = current > 0 ? Number(((snap.atr14 / current) * 100).toFixed(2)) : 0;

  // Honest volatility-driven uncertainty tier
  const confidenceTier = annVolPct <= 19 ? 'High' : annVolPct <= 27 ? 'Moderate' : 'Low';
  const dirProb = Math.round(Math.max(46, Math.min(64, 52 + Math.abs(clampedDrift) * 4500)));

  const sign = dir === 'Bearish' ? -1 : dir === 'Bullish' ? 1 : 0;
  const rsiBias = Math.round((50 - snap.rsi14) * -0.4);
  const smaSlope = current > snap.sma20 ? 1 : -1;

  return {
    symbol: idx ? idx.symbol : key.toUpperCase(),
    horizon,
    currentPrice: current,
    predictedDirection: dir,
    centralTarget: central,
    expectedLow,
    expectedHigh,
    confidenceTier,
    directionalProbability: dirProb,
    riskClass: annVolPct >= 28 ? 'High' : annVolPct >= 22 ? 'Elevated' : annVolPct >= 16 ? 'Moderate' : 'Low',
    lastUpdated: `${new Date(runtimeStatus.asOf).toLocaleString('en-IN')} (${runtimeStatus.source.toUpperCase()})`,
    generationDate: lastDate,
    series,
    contributions: [
      {
        factor: '60-Session Realized Volatility',
        category: 'Volatility',
        contribution: -Math.round(Math.min(45, annVolPct * 1.4)),
        explanation: `Annualized rolling stdev is ${annVolPct}%, setting a ±${(horizonSigma * 100).toFixed(2)}% 1-sigma envelope over ${horizonDays} trading sessions.`,
      },
      {
        factor: 'ATR(14) Intraday Dispersion',
        category: 'Volatility',
        contribution: -Math.round(Math.min(35, atrPct * 10)),
        explanation: `Average True Range is ${atrPct}% of spot, measuring typical session swing width.`,
      },
      {
        factor: '20-Session SMA Positioning',
        category: 'Technical Indicators',
        contribution: smaSlope * 18,
        explanation: `Price sits ${current >= snap.sma20 ? 'above' : 'below'} SMA(20) at ${snap.sma20}.`,
      },
      {
        factor: 'RSI(14) Mean-Reversion Balance',
        category: 'Technical Indicators',
        contribution: Math.max(-28, Math.min(28, rsiBias)),
        explanation: `RSI(14) reads ${snap.rsi14}. Readings far from 50 tend to widen directional uncertainty.`,
      },
      {
        factor: 'Trailing 20-Day Drift (Damped)',
        category: 'Price Momentum',
        contribution: sign * 14,
        explanation: `Short-term mean daily drift is damped by 75% to avoid extrapolating noise into targets.`,
      },
    ],
    scenarios: [
      {
        name: 'Bullish',
        targetPrice: expectedHigh,
        changePercent: Number((((expectedHigh - current) / current) * 100).toFixed(2)),
        probabilityNote: '+1 sigma realized volatility boundary',
        assumptions: [`Vol stays near ${annVolPct}% annualized`, 'No downside macro regime shock'],
      },
      {
        name: 'Base',
        targetPrice: central,
        changePercent: Number((((central - current) / current) * 100).toFixed(2)),
        probabilityNote: 'Damped trailing-drift midpoint (not a price target)',
        assumptions: ['Mean return reverts toward historical norm', 'Normal liquidity conditions'],
      },
      {
        name: 'Bearish',
        targetPrice: expectedLow,
        changePercent: Number((((expectedLow - current) / current) * 100).toFixed(2)),
        probabilityNote: '-1 sigma realized volatility boundary',
        assumptions: [`Vol stays near ${annVolPct}% annualized`, 'Range widens further if VIX spikes'],
      },
    ],
  };
}

export function getPredictions(symbolOrIndex: string, horizon: PredictionHorizon): StockPrediction {
  // Always use the honest volatility-derived range cone rather than hardcoded multipliers
  const key = symbolOrIndex.trim();
  const isKnownIndex = MARKET_INDICES.some(
    (i) => i.id.toLowerCase() === key.toLowerCase() || i.symbol.toLowerCase() === key.toLowerCase()
  );
  if (isKnownIndex || COMBINED_STOCK_MAP[key.toUpperCase()]) {
    return buildVolatilityRangeForecast(key, horizon);
  }
  return buildStockPrediction(key.toUpperCase(), horizon);
}

export function getModelComparison(symbolOrIndex: string, horizon: PredictionHorizon): ModelForecast[] {
  const key = symbolOrIndex.trim();
  const idx = MARKET_INDICES.find(
    (i) => i.id.toLowerCase() === key.toLowerCase() || i.symbol.toLowerCase() === key.toLowerCase()
  );
  if (!idx) {
    const upper = key.toUpperCase();
    const seedKey = SEED_STOCK_MAP[upper] ? upper : 'RELIANCE';
    const baseModels = buildModelComparisons(seedKey, horizon);
    const seedPrice = SEED_STOCK_MAP[seedKey]?.price ?? 1000;
    const livePrice = COMBINED_STOCK_MAP[upper]?.price ?? seedPrice;
    const scale = seedPrice > 0 ? livePrice / seedPrice : 1;
    if (Math.abs(scale - 1) < 0.001) return baseModels;
    return baseModels.map((m) => ({
      ...m,
      symbol: upper,
      centralEstimate: Number((m.centralEstimate * scale).toFixed(2)),
      rangeLow: Number((m.rangeLow * scale).toFixed(2)),
      rangeHigh: Number((m.rangeHigh * scale).toFixed(2)),
      historicalMae: Number((m.historicalMae * scale).toFixed(1)),
      historicalRmse: Number((m.historicalRmse * scale).toFixed(1)),
      projectedPath: m.projectedPath.map((v) => Number((v * scale).toFixed(2))),
    }));
  }
  const baseModels = buildModelComparisons('HDFCBANK', horizon);
  const liveIdx = getMarketIndices().find((i) => i.id === idx.id);
  const scale = (liveIdx?.value ?? idx.value) / (SEED_STOCK_MAP.HDFCBANK?.price ?? 1740);
  return baseModels.map((m) => ({
    ...m,
    symbol: idx.symbol,
    centralEstimate: Number((m.centralEstimate * scale).toFixed(2)),
    rangeLow: Number((m.rangeLow * scale).toFixed(2)),
    rangeHigh: Number((m.rangeHigh * scale).toFixed(2)),
    historicalMae: Number((m.historicalMae * scale).toFixed(1)),
    historicalRmse: Number((m.historicalRmse * scale).toFixed(1)),
    projectedPath: m.projectedPath.map((v) => Number((v * scale).toFixed(2))),
  }));
}

export function getNewsFeed(): NewsArticle[] {
  return NEWS_ARTICLES;
}

export function getRiskAnalysis(symbol: string): {
  risk: RiskMetrics;
  correlation: CorrelationMatrixData;
} {
  const upper = symbol.toUpperCase();
  return {
    risk: buildRiskMetrics(SEED_STOCK_MAP[upper] ? upper : 'RELIANCE'),
    correlation: CORRELATION_DATA,
  };
}

export function getPortfolioRiskAnalysis(portfolio: SimulatedPortfolio): {
  risk: RiskMetrics;
  alerts: ContextualRiskAlert[];
  correlation: CorrelationMatrixData;
} {
  const candleMap = getCandleMapForSymbols(portfolio.holdings.map((h) => h.symbol));
  const { metrics, alerts } = computePortfolioRiskProfile(portfolio, COMBINED_STOCK_MAP, candleMap);
  return {
    risk: metrics,
    alerts,
    correlation: CORRELATION_DATA,
  };
}

export function getPortfolio(): SimulatedPortfolio[] {
  return DEFAULT_PORTFOLIOS;
}

export function getPredictionHistory(): HistoricalForecastRecord[] {
  return HISTORICAL_FORECASTS;
}

export function runScenarioSimulation(
  inputs: ScenarioInputs,
  portfolio: SimulatedPortfolio
): ScenarioOutput {
  return runHypotheticalScenario(inputs, COMBINED_STOCKS, portfolio.holdings, portfolio.cashReserve);
}

export function getNormalizedIndexComparison(
  indexIds: string[],
  days = 65
): NormalizedSeriesItem[] {
  const entries = indexIds
    .map((id) => MARKET_INDICES.find((i) => i.id === id))
    .filter((i): i is MarketIndex => Boolean(i))
    .map((idx) => ({ id: idx.id, label: idx.symbol, candles: idx.candles }));
  return buildNormalizedSeries(entries, days);
}

export function getNormalizedStockComparison(
  symbols: string[],
  days = 65
): NormalizedSeriesItem[] {
  const entries = symbols
    .map((sym) => {
      const upper = sym.toUpperCase();
      const stk = COMBINED_STOCK_MAP[upper];
      if (!stk) return null;
      return { id: stk.symbol, label: stk.symbol, candles: getCandlesForSymbol(upper) };
    })
    .filter((x): x is { id: string; label: string; candles: CandlePoint[] } => Boolean(x));
  return buildNormalizedSeries(entries, days);
}

export function getSignalsWorthWatching(): MarketSignalObservation[] {
  return deriveSignalsWorthWatching(getMarketOverview(), COMBINED_STOCKS);
}

export interface FundamentalsRecord {
  symbol: string;
  trailingReturn1M: number | null;
  trailingReturn3M: number | null;
  trailingReturn6M: number | null;
  trailingReturn1Y: number | null;
  realizedVol60d: number | null;
  beta: number | null;
  maxDrawdown1Y: number | null;
  avgVolume20d: number | null;
  lastClose: number | null;
  trailingDividendYield: number | null;
  source: 'live' | 'delayed' | 'seed';
  asOf: string;
}

function pctFromCandles(candles: CandlePoint[], bars: number): number | null {
  if (candles.length < 2) return null;
  const idx = candles.length - 1 - bars;
  if (idx < 0) return null;
  const base = candles[idx]?.close ?? 0;
  const last = candles[candles.length - 1]?.close ?? 0;
  if (base <= 0 || last <= 0) return null;
  return Number((((last - base) / base) * 100).toFixed(2));
}

export function buildSeedFundamentals(symbol: string): FundamentalsRecord {
  const upper = symbol.toUpperCase();
  const stock = COMBINED_STOCK_MAP[upper];
  const candles = getCandlesForSymbol(upper);
  const returns: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const prev = candles[i - 1].close;
    const curr = candles[i].close;
    if (prev > 0 && curr > 0) returns.push((curr - prev) / prev);
  }
  const trailing60 = returns.slice(-60);
  let realizedVol60d: number | null = stock?.volatilityAnnualized ?? null;
  if (trailing60.length >= 15) {
    const mean = trailing60.reduce((a, b) => a + b, 0) / trailing60.length;
    const variance =
      trailing60.reduce((acc, r) => acc + (r - mean) ** 2, 0) / Math.max(1, trailing60.length - 1);
    realizedVol60d = Number((Math.sqrt(variance) * Math.sqrt(252) * 100).toFixed(2));
  }
  let maxDrawdown1Y: number | null = null;
  if (candles.length >= 5) {
    let peak = candles[0].close;
    let maxDd = 0;
    for (const c of candles) {
      if (c.close > peak) peak = c.close;
      if (peak > 0) {
        const dd = ((c.close - peak) / peak) * 100;
        if (dd < maxDd) maxDd = dd;
      }
    }
    maxDrawdown1Y = Number(Math.abs(maxDd).toFixed(2));
  }
  const volSlice = candles.slice(-20).map((c) => c.volume).filter((v) => v > 0);
  const avgVolume20d =
    volSlice.length > 0
      ? Math.round(volSlice.reduce((a, b) => a + b, 0) / volSlice.length)
      : stock?.avgVolume ?? null;

  return {
    symbol: upper,
    trailingReturn1M: pctFromCandles(candles, 21),
    trailingReturn3M: pctFromCandles(candles, 63),
    trailingReturn6M: pctFromCandles(candles, 126),
    trailingReturn1Y:
      pctFromCandles(candles, 252) ??
      (candles.length >= 60 ? pctFromCandles(candles, candles.length - 1) : null),
    realizedVol60d,
    beta: stock?.beta ?? null,
    maxDrawdown1Y,
    avgVolume20d,
    lastClose: stock?.price ?? (candles[candles.length - 1]?.close ?? null),
    // Seed data never fabricates dividend yield
    trailingDividendYield: null,
    source: 'seed',
    asOf: runtimeStatus.asOf,
  };
}

export async function fetchStockFundamentals(symbols: string[]): Promise<{
  records: Record<string, FundamentalsRecord>;
  source: 'live' | 'delayed' | 'seed';
  asOf: string;
  failedCount: number;
}> {
  const unique = Array.from(new Set(symbols.map((s) => s.toUpperCase()).filter(Boolean)));
  const fallbackRecords: Record<string, FundamentalsRecord> = {};
  for (const sym of unique) {
    fallbackRecords[sym] = buildSeedFundamentals(sym);
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14_000);
    const res = await fetch(`/api/market/fundamentals?symbols=${encodeURIComponent(unique.join(','))}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) {
      return {
        records: fallbackRecords,
        source: 'seed',
        asOf: new Date().toISOString(),
        failedCount: unique.length,
      };
    }
    const payload = (await res.json()) as {
      source?: 'live' | 'delayed';
      asOf?: string;
      fundamentals?: Record<string, FundamentalsRecord>;
      failed?: string[];
    };
    const merged: Record<string, FundamentalsRecord> = { ...fallbackRecords };
    if (payload.fundamentals) {
      for (const [sym, rec] of Object.entries(payload.fundamentals)) {
        if (rec && typeof rec.symbol === 'string') {
          merged[sym.toUpperCase()] = rec;
          // Keep COMBINED_STOCK_MAP spot price consistent with latest close when live
          const existing = COMBINED_STOCK_MAP[sym.toUpperCase()];
          if (existing && rec.lastClose && rec.lastClose > 0 && rec.source !== 'seed') {
            if (Math.abs(existing.price - rec.lastClose) / rec.lastClose > 0.05) {
              const updated = { ...existing, price: rec.lastClose };
              COMBINED_STOCK_MAP[sym.toUpperCase()] = updated;
              const pos = COMBINED_STOCKS.findIndex((s) => s.symbol === sym.toUpperCase());
              if (pos >= 0) COMBINED_STOCKS[pos] = updated;
            }
          }
        }
      }
    }
    return {
      records: merged,
      source: payload.source === 'live' ? 'live' : payload.source === 'delayed' ? 'delayed' : 'seed',
      asOf: payload.asOf ?? new Date().toISOString(),
      failedCount: Array.isArray(payload.failed) ? payload.failed.length : 0,
    };
  } catch {
    return {
      records: fallbackRecords,
      source: 'seed',
      asOf: new Date().toISOString(),
      failedCount: unique.length,
    };
  }
}
