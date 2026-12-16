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
import { runHypotheticalScenario } from '../utils/analytics';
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

export function getPredictions(symbol: string, horizon: PredictionHorizon): StockPrediction {
  return buildStockPrediction(symbol.toUpperCase(), horizon);
}

export function getModelComparison(symbol: string, horizon: PredictionHorizon): ModelForecast[] {
  return buildModelComparisons(symbol.toUpperCase(), horizon);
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
