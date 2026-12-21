export type MarketSessionState = 'Open' | 'Closed' | 'Pre-Market' | 'Post-Market';

export type TimeRange = '1D' | '1W' | '1M' | '3M' | '6M' | '1Y' | 'ALL';
export type ChartStyle = 'line' | 'area' | 'candlestick';
export type PredictionHorizon = '1D' | '1W' | '1M' | '3M';
export type Direction = 'Bullish' | 'Bearish' | 'Neutral';
export type ConfidenceTier = 'Low' | 'Moderate' | 'High';
export type RiskClass = 'Low' | 'Moderate' | 'Elevated' | 'High';
export type ImpactLevel = 'High' | 'Medium' | 'Low';
export type MarketCapTier = 'Large Cap' | 'Mid Cap' | 'Small Cap';

export interface CandlePoint {
  time: string; // YYYY-MM-DD or YYYY-MM-DD HH:mm
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MarketIndex {
  id: string;
  symbol: string;
  name: string;
  value: number;
  change: number;
  changePercent: number;
  sparkline: number[];
  candles: CandlePoint[];
  advancing: number;
  declining: number;
  unchanged: number;
  volatilityLabel: string;
}

export interface SectorSummary {
  id: string;
  name: string;
  changePercent: number;
  advancing: number;
  declining: number;
  leadingStock: { symbol: string; name: string; changePercent: number };
  weakestStock: { symbol: string; name: string; changePercent: number };
  beta: number;
  regimeNote: string;
}

export interface StockSummary {
  symbol: string;
  name: string;
  sector: string;
  industry: string;
  marketCapCr: number;
  marketCapTier: MarketCapTier;
  price: number;
  previousClose: number;
  change: number;
  changePercent: number;
  volume: number;
  avgVolume: number;
  volatilityAnnualized: number;
  beta: number;
  peRatio: number;
  week52High: number;
  week52Low: number;
  aiSentiment: Direction;
  aiConfidenceScore: number; // 0-100 illustrative score
  predictionDirection: Direction;
  sparkline: number[];
  description: string;
  isUnusualVolume: boolean;
}

export interface TechnicalIndicatorSnapshot {
  sma20: number;
  ema50: number;
  rsi14: number;
  macdLine: number;
  macdSignal: number;
  macdHistogram: number;
  bollingerUpper: number;
  bollingerMiddle: number;
  bollingerLower: number;
  atr14: number;
  volumeMa20: number;
}

export interface PredictionFactorContribution {
  factor: string;
  category:
    | 'Price Momentum'
    | 'Volume Behaviour'
    | 'Volatility'
    | 'Technical Indicators'
    | 'Market Regime'
    | 'Sector Performance'
    | 'News Sentiment';
  contribution: number; // -100 to +100 signed model-attributed contribution
  explanation: string;
}

export interface ScenarioBand {
  name: 'Bullish' | 'Base' | 'Bearish';
  targetPrice: number;
  changePercent: number;
  probabilityNote: string;
  assumptions: string[];
}

export interface PredictionSeriesPoint {
  date: string;
  actual?: number;
  predictedCentral?: number;
  upperBound?: number;
  lowerBound?: number;
}

export interface StockPrediction {
  symbol: string;
  horizon: PredictionHorizon;
  currentPrice: number;
  predictedDirection: Direction;
  centralTarget: number;
  expectedLow: number;
  expectedHigh: number;
  confidenceTier: ConfidenceTier;
  directionalProbability: number; // e.g., 64%
  riskClass: RiskClass;
  lastUpdated: string;
  generationDate: string;
  series: PredictionSeriesPoint[];
  contributions: PredictionFactorContribution[];
  scenarios: ScenarioBand[];
}

export interface ModelForecast {
  modelId: string;
  modelName:
    | 'Linear Regression'
    | 'Random Forest'
    | 'XGBoost'
    | 'LSTM'
    | 'GRU'
    | 'Transformer'
    | 'Ensemble';
  family: 'Statistical' | 'Tree Ensemble' | 'Recurrent Neural' | 'Attention' | 'Meta-Learner';
  symbol: string;
  horizon: PredictionHorizon;
  predictedDirection: Direction;
  centralEstimate: number;
  rangeLow: number;
  rangeHigh: number;
  uncertaintyScore: number; // 0-100
  historicalMae: number;
  historicalRmse: number;
  directionalAccuracy: number; // percentage
  projectedPath: number[];
  notes: string;
}

export interface NewsArticle {
  id: string;
  headline: string;
  source: string;
  timestamp: string;
  category:
    | 'Indian Markets'
    | 'Global Markets'
    | 'Company Earnings'
    | 'Corporate Announcements'
    | 'RBI & Monetary Policy'
    | 'Economy'
    | 'Technology'
    | 'Commodities'
    | 'Geopolitics';
  relatedSymbols: string[];
  affectedSectors: string[];
  sentiment: Direction;
  sentimentScore: number; // -1 to +1
  impactLevel: ImpactLevel;
  summary: string;
  mainEvent: string;
  positiveImplications: string[];
  negativeImplications: string[];
  uncertaintyNote: string;
  possibleMarketImpact: string;
}

export interface SentimentTimelinePoint {
  date: string;
  bullish: number;
  neutral: number;
  bearish: number;
}

export interface RiskMetrics {
  symbol: string;
  historicalVolatility: number;
  maxDrawdown: number;
  beta: number;
  var95Daily: number;
  cvar95Daily: number;
  sharpeRatio: number;
  sortinoRatio: number;
  marketSensitivity: string;
  drawdownSeries: { date: string; drawdown: number }[];
  returnDistribution: { bucket: string; frequency: number; isTail: boolean }[];
  riskContributions: { factor: string; sharePercent: number }[];
  interpretation: string;
}

export interface CorrelationMatrixData {
  symbols: string[];
  matrix: number[][];
}

export interface ScenarioInputs {
  interestRateBpsDelta: number; // -150 to +150
  inflationDeltaPct: number; // -2.0 to +3.0
  crudeOilDeltaPct: number; // -30 to +40
  usdInrDeltaPct: number; // -5 to +8
  volatilityShockPct: number; // -20 to +60
  niftyShockPct: number; // -15 to +15
  sectorTilt: string;
}

export interface ScenarioOutput {
  baselinePortfolioValue: number;
  simulatedPortfolioValue: number;
  portfolioDeltaPct: number;
  benchmarkDeltaPct: number;
  stockImpacts: {
    symbol: string;
    name: string;
    sector: string;
    baselinePrice: number;
    simulatedPrice: number;
    deltaPct: number;
  }[];
  sectorImpacts: {
    sector: string;
    deltaPct: number;
  }[];
  narrative: string;
}

export interface PortfolioHolding {
  symbol: string;
  quantity: number;
  avgBuyPrice: number;
}

export interface SimulatedPortfolio {
  id: string;
  name: string;
  cashReserve: number;
  holdings: PortfolioHolding[];
  createdAt: string;
}

export interface HistoricalForecastRecord {
  id: string;
  symbol: string;
  stockName: string;
  predictionDate: string;
  horizon: PredictionHorizon;
  predictedDirection: Direction;
  actualDirection: Direction;
  predictedLow: number;
  predictedHigh: number;
  actualPrice: number;
  outcome: 'Hit' | 'Directional Hit' | 'Missed';
  errorPct: number;
  maePoints: number;
}

export interface MarketOverviewData {
  asOfDate: string;
  lastUpdated: string;
  sessionStatus: MarketSessionState;
  isSimulated: true;
  indices: MarketIndex[];
  sectors: SectorSummary[];
  breadth: {
    advancing: number;
    declining: number;
    unchanged: number;
  };
  sentiment: {
    overall: Direction;
    bullishPct: number;
    bearishPct: number;
    neutralPct: number;
    timeline: SentimentTimelinePoint[];
  };
  aiCommentary: {
    headline: string;
    body: string;
    regimeLabel: string;
    volatilityNote: string;
    generatedAt: string;
  };
}

export interface UserPreferences {
  theme: 'dark' | 'light';
  reducedMotion: boolean;
  reduceAmbientMotion?: boolean;
  defaultMarket: 'NSE' | 'BSE';
  defaultIndexId: string;
  defaultHorizon: PredictionHorizon;
  notificationsEnabled: boolean;
  alertThresholdPct: number;
}
