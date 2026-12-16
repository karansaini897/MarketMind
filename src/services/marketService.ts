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
  STOCK_MAP,
  STOCKS_LIST,
} from '../data/seed';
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

/**
 * Global Demo Mode Flag.
 * When DEMO_MODE = true, all service methods return coherent deterministic
 * simulated market datasets.
 *
 * Future Backend Integration Boundary:
 * Replace internal implementations below with `fetch(`${API_BASE}/...`)`
 * calls pointing to a Python FastAPI + PostgreSQL + ML inference backend
 * without changing React page or component contracts.
 */
export const DEMO_MODE = true;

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

export function getMarketOverview(): MarketOverviewData {
  if (!DEMO_MODE) {
    throw new Error('Live API mode requires backend configuration.');
  }
  return MARKET_OVERVIEW_DATA;
}

export function getMarketIndices(): MarketIndex[] {
  return MARKET_INDICES;
}

export function getIndexHistory(indexId: string, range: TimeRange): CandlePoint[] {
  const idx = MARKET_INDICES.find((i) => i.id === indexId) ?? MARKET_INDICES[0];
  return sliceCandlesByRange(idx.candles, range);
}

export function getStockList(): StockSummary[] {
  return STOCKS_LIST;
}

export function getStockDetails(symbol: string): {
  stock: StockSummary;
  candles: CandlePoint[];
  indicators: TechnicalIndicatorSnapshot;
  news: NewsArticle[];
  risk: RiskMetrics;
} {
  const normalized = symbol.toUpperCase();
  const stock = STOCK_MAP[normalized] ?? STOCKS_LIST[0];
  const candles = STOCK_CANDLES[stock.symbol] ?? STOCK_CANDLES.RELIANCE;
  const indicators = computeTechnicalSnapshot(candles);
  const news = NEWS_ARTICLES.filter(
    (n) => n.relatedSymbols.includes(stock.symbol) || n.affectedSectors.includes(stock.sector)
  );
  const risk = buildRiskMetrics(stock.symbol);

  return {
    stock,
    candles,
    indicators,
    news,
    risk,
  };
}

export function getStockHistory(symbol: string, range: TimeRange): CandlePoint[] {
  const normalized = symbol.toUpperCase();
  const candles = STOCK_CANDLES[normalized] ?? STOCK_CANDLES.RELIANCE;
  return sliceCandlesByRange(candles, range);
}

export function getTechnicalSnapshot(symbol: string): TechnicalIndicatorSnapshot {
  const normalized = symbol.toUpperCase();
  const candles = STOCK_CANDLES[normalized] ?? STOCK_CANDLES.RELIANCE;
  return computeTechnicalSnapshot(candles);
}

/**
 * Supports both stock tickers (e.g. RELIANCE) and benchmark indices (e.g. NIFTY 50 / nifty50).
 */
export function getPredictions(symbolOrIndex: string, horizon: PredictionHorizon): StockPrediction {
  const key = symbolOrIndex.trim();
  const idx = MARKET_INDICES.find(
    (i) => i.id.toLowerCase() === key.toLowerCase() || i.symbol.toLowerCase() === key.toLowerCase()
  );
  if (!idx) {
    return buildStockPrediction(key.toUpperCase(), horizon);
  }

  // Synthesize coherent index forecast anchored on index candles
  const recent = idx.candles.slice(-26);
  const current = idx.value;
  const dir: Direction =
    idx.changePercent > 0.25 ? 'Bullish' : idx.changePercent < -0.25 ? 'Bearish' : 'Neutral';
  const mult = horizon === '1D' ? 0.45 : horizon === '1W' ? 1.15 : horizon === '1M' ? 2.4 : 4.2;
  const sign = dir === 'Bearish' ? -1 : 1;
  const centralTarget = Number((current * (1 + (sign * 0.85 * mult) / 100)).toFixed(2));
  const halfBand = Number((current * (0.012 * mult)).toFixed(2));
  const steps = horizon === '1D' ? 1 : horizon === '1W' ? 5 : horizon === '1M' ? 8 : 10;

  const series = [
    ...recent.slice(0, -1).map((c) => ({ date: c.time, actual: c.close })),
    {
      date: recent[recent.length - 1].time,
      actual: current,
      predictedCentral: current,
      upperBound: current,
      lowerBound: current,
    },
    ...Array.from({ length: steps }, (_, i) => {
      const p = (i + 1) / steps;
      const c = Number((current + (centralTarget - current) * p).toFixed(2));
      const b = halfBand * Math.sqrt(p);
      return {
        date: `T+${Math.round(p * (horizon === '1D' ? 1 : horizon === '1W' ? 5 : horizon === '1M' ? 20 : 60))}d`,
        predictedCentral: c,
        upperBound: Number((c + b).toFixed(2)),
        lowerBound: Number((c - b).toFixed(2)),
      };
    }),
  ];

  return {
    symbol: idx.symbol,
    horizon,
    currentPrice: current,
    predictedDirection: dir,
    centralTarget,
    expectedLow: Number((centralTarget - halfBand).toFixed(2)),
    expectedHigh: Number((centralTarget + halfBand).toFixed(2)),
    confidenceTier: 'Moderate',
    directionalProbability: 64,
    riskClass: 'Moderate',
    lastUpdated: '16 Dec 2026, 15:30 IST (Demo)',
    generationDate: recent[recent.length - 1].time,
    series,
    contributions: [
      {
        factor: 'Index Breadth & Advance/Decline Slope',
        category: 'Market Regime',
        contribution: Math.round(sign * 24),
        explanation: `${idx.advancing} advancing vs ${idx.declining} declining constituents.`,
      },
      {
        factor: '20-Session Momentum Persistence',
        category: 'Price Momentum',
        contribution: Math.round(sign * 19),
        explanation: 'Index structure holds above short-term trend averages.',
      },
      {
        factor: 'Implied Volatility Dispersion',
        category: 'Volatility',
        contribution: -12,
        explanation: `${idx.volatilityLabel} broadens modeled confidence interval.`,
      },
      {
        factor: 'Constituent Volume Participation',
        category: 'Volume Behaviour',
        contribution: Math.round(sign * 14),
        explanation: 'Aggregate index turnover tracks near 20-day median.',
      },
      {
        factor: 'Sector Rotation Alignment',
        category: 'Sector Performance',
        contribution: Math.round(sign * 16),
        explanation: 'Private Banking and Large-Cap IT anchor index weight.',
      },
      {
        factor: 'Simulated Macro News Tone',
        category: 'News Sentiment',
        contribution: 11,
        explanation: 'Liquidity commentary and global yield calm cushion downside.',
      },
    ],
    scenarios: [
      {
        name: 'Bullish',
        targetPrice: Number((centralTarget + halfBand).toFixed(2)),
        changePercent: Number(
          (((centralTarget + halfBand - current) / current) * 100).toFixed(2)
        ),
        probabilityNote: 'Upper quartile index expansion band',
        assumptions: ['Broad sector rotation accelerates', 'Volatility compresses'],
      },
      {
        name: 'Base',
        targetPrice: centralTarget,
        changePercent: Number((((centralTarget - current) / current) * 100).toFixed(2)),
        probabilityNote: 'Central simulated index trajectory',
        assumptions: ['Current constituent breadth holds', 'Stable global yield backdrop'],
      },
      {
        name: 'Bearish',
        targetPrice: Number((centralTarget - halfBand).toFixed(2)),
        changePercent: Number(
          (((centralTarget - halfBand - current) / current) * 100).toFixed(2)
        ),
        probabilityNote: 'Lower quartile macro stress band',
        assumptions: ['FII outflow spike or commodity shock', 'Breadth deteriorates below 0.8x'],
      },
    ],
  };
}

export function getModelComparison(symbolOrIndex: string, horizon: PredictionHorizon): ModelForecast[] {
  const key = symbolOrIndex.trim();
  const idx = MARKET_INDICES.find(
    (i) => i.id.toLowerCase() === key.toLowerCase() || i.symbol.toLowerCase() === key.toLowerCase()
  );
  if (!idx) {
    return buildModelComparisons(key.toUpperCase(), horizon);
  }
  const baseModels = buildModelComparisons('HDFCBANK', horizon);
  const scale = idx.value / (STOCK_MAP.HDFCBANK?.price ?? 1740);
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
  return {
    risk: buildRiskMetrics(symbol.toUpperCase()),
    correlation: CORRELATION_DATA,
  };
}

export function getPortfolioRiskAnalysis(portfolio: SimulatedPortfolio): {
  risk: RiskMetrics;
  alerts: ContextualRiskAlert[];
  correlation: CorrelationMatrixData;
} {
  const { metrics, alerts } = computePortfolioRiskProfile(portfolio, STOCK_MAP, STOCK_CANDLES);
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
  return runHypotheticalScenario(inputs, STOCKS_LIST, portfolio.holdings, portfolio.cashReserve);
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
      const stk = STOCK_MAP[sym.toUpperCase()];
      const candles = STOCK_CANDLES[sym.toUpperCase()];
      if (!stk || !candles) return null;
      return { id: stk.symbol, label: stk.symbol, candles };
    })
    .filter((x): x is { id: string; label: string; candles: CandlePoint[] } => Boolean(x));
  return buildNormalizedSeries(entries, days);
}

export function getSignalsWorthWatching(): MarketSignalObservation[] {
  return deriveSignalsWorthWatching(MARKET_OVERVIEW_DATA, STOCKS_LIST);
}
