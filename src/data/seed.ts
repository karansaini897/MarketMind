import type {
  CandlePoint,
  CorrelationMatrixData,
  Direction,
  HistoricalForecastRecord,
  MarketIndex,
  MarketOverviewData,
  ModelForecast,
  NewsArticle,
  PredictionFactorContribution,
  PredictionHorizon,
  RiskMetrics,
  SectorSummary,
  SentimentTimelinePoint,
  SimulatedPortfolio,
  StockPrediction,
  StockSummary,
} from '../types/market';

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function generateTradingDates(count: number, endDateStr = '2026-12-16'): string[] {
  const dates: string[] = [];
  const cursor = new Date(`${endDateStr}T00:00:00Z`);
  while (dates.length < count) {
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) {
      dates.push(cursor.toISOString().slice(0, 10));
    }
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return dates.reverse();
}

const TRADING_DATES_260 = generateTradingDates(260, '2026-12-16');

function generateCandleSeries(
  seed: number,
  startPrice: number,
  annualDrift: number,
  annualVol: number,
  baseVolume: number,
  finalDayBiasPct: number
): CandlePoint[] {
  const rand = mulberry32(seed);
  const dt = 1 / 252;
  const dailyVol = annualVol * Math.sqrt(dt);
  const dailyDrift = annualDrift * dt;
  const candles: CandlePoint[] = [];

  let prevClose = startPrice;
  for (let i = 0; i < TRADING_DATES_260.length; i++) {
    const u1 = Math.max(1e-6, rand());
    const u2 = rand();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    const isLast = i === TRADING_DATES_260.length - 1;
    const ret = isLast
      ? finalDayBiasPct / 100
      : dailyDrift + dailyVol * z + Math.sin(i / 18) * 0.0012;

    const open = Number((prevClose * (1 + (rand() - 0.5) * 0.004)).toFixed(2));
    const close = Number(Math.max(10, prevClose * (1 + ret)).toFixed(2));
    const rangeFactor = Math.max(0.004, Math.abs(ret) + rand() * dailyVol * 0.85);
    const high = Number((Math.max(open, close) * (1 + rangeFactor * 0.55)).toFixed(2));
    const low = Number((Math.min(open, close) * (1 - rangeFactor * 0.5)).toFixed(2));
    const volSpike = isLast && Math.abs(finalDayBiasPct) > 1.4 ? 1.85 : 0.72 + rand() * 0.75;
    const volume = Math.round(baseVolume * volSpike);

    candles.push({
      time: TRADING_DATES_260[i],
      open,
      high,
      low,
      close,
      volume,
    });
    prevClose = close;
  }

  return candles;
}

interface StockBlueprint {
  seed: number;
  symbol: string;
  name: string;
  sector: string;
  industry: string;
  marketCapCr: number;
  startPrice: number;
  drift: number;
  vol: number;
  baseVolume: number;
  finalDayPct: number;
  beta: number;
  peRatio: number;
  aiSentiment: Direction;
  aiConfidence: number;
  predDir: Direction;
  description: string;
}

const STOCK_BLUEPRINTS: StockBlueprint[] = [
  {
    seed: 101,
    symbol: 'RELIANCE',
    name: 'Reliance Industries Ltd.',
    sector: 'Energy',
    industry: 'Integrated Oil, Retail & Telecom',
    marketCapCr: 1964500,
    startPrice: 2540,
    drift: 0.16,
    vol: 0.21,
    baseVolume: 6420000,
    finalDayPct: 1.42,
    beta: 1.06,
    peRatio: 27.4,
    aiSentiment: 'Bullish',
    aiConfidence: 74,
    predDir: 'Bullish',
    description:
      'Diversified conglomerate spanning refining, petrochemicals, digital services (Jio), and organized retail across India.',
  },
  {
    seed: 102,
    symbol: 'HDFCBANK',
    name: 'HDFC Bank Ltd.',
    sector: 'Banking',
    industry: 'Private Sector Banking',
    marketCapCr: 1342000,
    startPrice: 1520,
    drift: 0.14,
    vol: 0.18,
    baseVolume: 14200000,
    finalDayPct: 0.94,
    beta: 1.02,
    peRatio: 19.6,
    aiSentiment: 'Bullish',
    aiConfidence: 71,
    predDir: 'Bullish',
    description:
      'India’s largest private sector bank by assets, offering retail banking, wholesale treasury, and wealth management.',
  },
  {
    seed: 103,
    symbol: 'ICICIBANK',
    name: 'ICICI Bank Ltd.',
    sector: 'Banking',
    industry: 'Private Sector Banking',
    marketCapCr: 912400,
    startPrice: 1090,
    drift: 0.19,
    vol: 0.19,
    baseVolume: 11800000,
    finalDayPct: 1.18,
    beta: 1.08,
    peRatio: 18.8,
    aiSentiment: 'Bullish',
    aiConfidence: 77,
    predDir: 'Bullish',
    description:
      'Leading private universal bank with strong retail CASA franchise, digital lending scale, and corporate credit book.',
  },
  {
    seed: 104,
    symbol: 'INFY',
    name: 'Infosys Ltd.',
    sector: 'IT',
    industry: 'IT Consulting & Digital Services',
    marketCapCr: 778200,
    startPrice: 1540,
    drift: 0.15,
    vol: 0.22,
    baseVolume: 7150000,
    finalDayPct: 1.76,
    beta: 0.91,
    peRatio: 28.9,
    aiSentiment: 'Bullish',
    aiConfidence: 69,
    predDir: 'Bullish',
    description:
      'Global technology consulting and enterprise cloud transformation leader serving North American and European enterprises.',
  },
  {
    seed: 105,
    symbol: 'TCS',
    name: 'Tata Consultancy Services Ltd.',
    sector: 'IT',
    industry: 'IT Services & Enterprise Software',
    marketCapCr: 1498000,
    startPrice: 3780,
    drift: 0.11,
    vol: 0.17,
    baseVolume: 2350000,
    finalDayPct: 0.64,
    beta: 0.84,
    peRatio: 30.2,
    aiSentiment: 'Neutral',
    aiConfidence: 63,
    predDir: 'Bullish',
    description:
      'Flagship Tata Group IT services provider delivering mission-critical banking, retail, and AI modernization programs.',
  },
  {
    seed: 106,
    symbol: 'BHARTIARTL',
    name: 'Bharti Airtel Ltd.',
    sector: 'Telecom',
    industry: 'Telecommunications',
    marketCapCr: 946000,
    startPrice: 1290,
    drift: 0.22,
    vol: 0.20,
    baseVolume: 5600000,
    finalDayPct: 0.82,
    beta: 0.89,
    peRatio: 48.5,
    aiSentiment: 'Bullish',
    aiConfidence: 72,
    predDir: 'Bullish',
    description:
      'Integrated telecom operator with 5G mobile coverage, enterprise fiber connectivity, and African mobile money operations.',
  },
  {
    seed: 107,
    symbol: 'LT',
    name: 'Larsen & Toubro Ltd.',
    sector: 'Infrastructure',
    industry: 'Engineering & EPC',
    marketCapCr: 512000,
    startPrice: 3320,
    drift: 0.13,
    vol: 0.23,
    baseVolume: 2850000,
    finalDayPct: -0.78,
    beta: 1.14,
    peRatio: 34.1,
    aiSentiment: 'Neutral',
    aiConfidence: 58,
    predDir: 'Neutral',
    description:
      'India’s premier EPC engineering, heavy manufacturing, defence, and infrastructure project execution powerhouse.',
  },
  {
    seed: 108,
    symbol: 'TATAMOTORS',
    name: 'Tata Motors Ltd.',
    sector: 'Auto',
    industry: 'Automobiles & EV',
    marketCapCr: 348000,
    startPrice: 910,
    drift: 0.04,
    vol: 0.31,
    baseVolume: 13400000,
    finalDayPct: -2.14,
    beta: 1.38,
    peRatio: 11.4,
    aiSentiment: 'Bearish',
    aiConfidence: 61,
    predDir: 'Bearish',
    description:
      'Global automaker owning Jaguar Land Rover alongside India’s leading passenger EV and commercial vehicle portfolio.',
  },
  {
    seed: 109,
    symbol: 'ITC',
    name: 'ITC Ltd.',
    sector: 'FMCG',
    industry: 'Consumer Staples & Agri',
    marketCapCr: 618000,
    startPrice: 448,
    drift: 0.09,
    vol: 0.15,
    baseVolume: 12100000,
    finalDayPct: 0.38,
    beta: 0.68,
    peRatio: 28.1,
    aiSentiment: 'Neutral',
    aiConfidence: 66,
    predDir: 'Neutral',
    description:
      'Cash-generative consumer staples, paperboard, agri-business, and hospitality group with resilient domestic demand.',
  },
  {
    seed: 110,
    symbol: 'SBIN',
    name: 'State Bank of India',
    sector: 'Banking',
    industry: 'Public Sector Banking',
    marketCapCr: 742000,
    startPrice: 745,
    drift: 0.14,
    vol: 0.25,
    baseVolume: 15800000,
    finalDayPct: -1.12,
    beta: 1.24,
    peRatio: 11.2,
    aiSentiment: 'Neutral',
    aiConfidence: 55,
    predDir: 'Neutral',
    description:
      'India’s largest public sector bank serving corporate credit, infrastructure financing, and nationwide retail deposits.',
  },
  {
    seed: 111,
    symbol: 'HINDUNILVR',
    name: 'Hindustan Unilever Ltd.',
    sector: 'FMCG',
    industry: 'Personal & Home Care',
    marketCapCr: 584000,
    startPrice: 2420,
    drift: 0.03,
    vol: 0.16,
    baseVolume: 1850000,
    finalDayPct: -0.62,
    beta: 0.62,
    peRatio: 54.3,
    aiSentiment: 'Bearish',
    aiConfidence: 62,
    predDir: 'Bearish',
    description:
      'Leading fast-moving consumer goods company with deep rural and urban distribution across home and personal care.',
  },
  {
    seed: 112,
    symbol: 'AXISBANK',
    name: 'Axis Bank Ltd.',
    sector: 'Banking',
    industry: 'Private Sector Banking',
    marketCapCr: 374000,
    startPrice: 1095,
    drift: 0.12,
    vol: 0.22,
    baseVolume: 8950000,
    finalDayPct: 1.94,
    beta: 1.16,
    peRatio: 14.3,
    aiSentiment: 'Bullish',
    aiConfidence: 68,
    predDir: 'Bullish',
    description:
      'Major private bank focused on SME credit, retail cards, wealth advisory, and treasury solutions.',
  },
  {
    seed: 113,
    symbol: 'SUNPHARMA',
    name: 'Sun Pharmaceutical Industries Ltd.',
    sector: 'Pharma',
    industry: 'Specialty Pharmaceuticals',
    marketCapCr: 432000,
    startPrice: 1580,
    drift: 0.18,
    vol: 0.18,
    baseVolume: 2420000,
    finalDayPct: 1.12,
    beta: 0.72,
    peRatio: 37.8,
    aiSentiment: 'Bullish',
    aiConfidence: 73,
    predDir: 'Bullish',
    description:
      'Global specialty and generic pharmaceutical leader with strong dermatology and chronic therapy presence.',
  },
  {
    seed: 114,
    symbol: 'MARUTI',
    name: 'Maruti Suzuki India Ltd.',
    sector: 'Auto',
    industry: 'Passenger Vehicles',
    marketCapCr: 392000,
    startPrice: 11650,
    drift: 0.08,
    vol: 0.20,
    baseVolume: 510000,
    finalDayPct: -1.35,
    beta: 0.94,
    peRatio: 26.7,
    aiSentiment: 'Bearish',
    aiConfidence: 60,
    predDir: 'Bearish',
    description:
      'India’s largest passenger vehicle manufacturer expanding across hybrid SUVs and export markets.',
  },
];

export const STOCK_CANDLES: Record<string, CandlePoint[]> = {};
export const STOCKS_LIST: StockSummary[] = STOCK_BLUEPRINTS.map((bp) => {
  const candles = generateCandleSeries(
    bp.seed,
    bp.startPrice,
    bp.drift,
    bp.vol,
    bp.baseVolume,
    bp.finalDayPct
  );
  STOCK_CANDLES[bp.symbol] = candles;
  const last = candles[candles.length - 1];
  const prev = candles[candles.length - 2];
  const change = Number((last.close - prev.close).toFixed(2));
  const changePercent = Number(((change / prev.close) * 100).toFixed(2));
  const closes = candles.map((c) => c.close);
  const week52High = Number(Math.max(...candles.map((c) => c.high)).toFixed(2));
  const week52Low = Number(Math.min(...candles.map((c) => c.low)).toFixed(2));

  return {
    symbol: bp.symbol,
    name: bp.name,
    sector: bp.sector,
    industry: bp.industry,
    marketCapCr: bp.marketCapCr,
    marketCapTier: bp.marketCapCr >= 450000 ? 'Large Cap' : 'Mid Cap',
    price: last.close,
    previousClose: prev.close,
    change,
    changePercent,
    volume: last.volume,
    avgVolume: bp.baseVolume,
    volatilityAnnualized: Number((bp.vol * 100).toFixed(1)),
    beta: bp.beta,
    peRatio: bp.peRatio,
    week52High,
    week52Low,
    aiSentiment: bp.aiSentiment,
    aiConfidenceScore: bp.aiConfidence,
    predictionDirection: bp.predDir,
    sparkline: closes.slice(-24),
    description: bp.description,
    isUnusualVolume: last.volume > bp.baseVolume * 1.45,
  };
});

export const STOCK_MAP: Record<string, StockSummary> = Object.fromEntries(
  STOCKS_LIST.map((s) => [s.symbol, s])
);

const INDEX_BLUEPRINTS = [
  {
    id: 'nifty50',
    seed: 201,
    symbol: 'NIFTY 50',
    name: 'NSE NIFTY 50 Benchmark',
    startPrice: 22850,
    drift: 0.12,
    vol: 0.14,
    baseVolume: 310000000,
    finalDayPct: 0.68,
    advancing: 32,
    declining: 17,
    unchanged: 1,
    volatilityLabel: 'Moderate (India VIX ~14.2)',
  },
  {
    id: 'sensex',
    seed: 202,
    symbol: 'SENSEX',
    name: 'BSE SENSEX 30',
    startPrice: 75400,
    drift: 0.12,
    vol: 0.135,
    baseVolume: 185000000,
    finalDayPct: 0.62,
    advancing: 19,
    declining: 10,
    unchanged: 1,
    volatilityLabel: 'Moderate',
  },
  {
    id: 'banknifty',
    seed: 203,
    symbol: 'BANK NIFTY',
    name: 'NIFTY Bank Index',
    startPrice: 48600,
    drift: 0.14,
    vol: 0.175,
    baseVolume: 225000000,
    finalDayPct: 0.91,
    advancing: 8,
    declining: 4,
    unchanged: 0,
    volatilityLabel: 'Elevated Intraday',
  },
  {
    id: 'niftyit',
    seed: 204,
    symbol: 'NIFTY IT',
    name: 'NIFTY Information Technology',
    startPrice: 38200,
    drift: 0.15,
    vol: 0.18,
    baseVolume: 64000000,
    finalDayPct: 1.24,
    advancing: 8,
    declining: 2,
    unchanged: 0,
    volatilityLabel: 'Contained',
  },
  {
    id: 'niftyauto',
    seed: 205,
    symbol: 'NIFTY AUTO',
    name: 'NIFTY Automobile Index',
    startPrice: 22400,
    drift: 0.07,
    vol: 0.21,
    baseVolume: 49000000,
    finalDayPct: -1.18,
    advancing: 4,
    declining: 11,
    unchanged: 0,
    volatilityLabel: 'High',
  },
  {
    id: 'niftypharma',
    seed: 206,
    symbol: 'NIFTY PHARMA',
    name: 'NIFTY Pharmaceuticals Index',
    startPrice: 20800,
    drift: 0.16,
    vol: 0.16,
    baseVolume: 38000000,
    finalDayPct: 0.86,
    advancing: 14,
    declining: 6,
    unchanged: 0,
    volatilityLabel: 'Low-Moderate',
  },
];

export const MARKET_INDICES: MarketIndex[] = INDEX_BLUEPRINTS.map((bp) => {
  const candles = generateCandleSeries(
    bp.seed,
    bp.startPrice,
    bp.drift,
    bp.vol,
    bp.baseVolume,
    bp.finalDayPct
  );
  const last = candles[candles.length - 1];
  const prev = candles[candles.length - 2];
  const change = Number((last.close - prev.close).toFixed(2));
  const changePercent = Number(((change / prev.close) * 100).toFixed(2));

  return {
    id: bp.id,
    symbol: bp.symbol,
    name: bp.name,
    value: last.close,
    change,
    changePercent,
    sparkline: candles.slice(-24).map((c) => c.close),
    candles,
    advancing: bp.advancing,
    declining: bp.declining,
    unchanged: bp.unchanged,
    volatilityLabel: bp.volatilityLabel,
  };
});

export const SECTORS_LIST: SectorSummary[] = [
  {
    id: 'it',
    name: 'IT',
    changePercent: 1.24,
    advancing: 8,
    declining: 2,
    leadingStock: { symbol: 'INFY', name: 'Infosys', changePercent: 1.76 },
    weakestStock: { symbol: 'TCS', name: 'TCS', changePercent: 0.64 },
    beta: 0.88,
    regimeNote: 'Supported by US cloud deal pipeline and mild INR depreciation tailwind.',
  },
  {
    id: 'banking',
    name: 'Banking',
    changePercent: 0.91,
    advancing: 8,
    declining: 4,
    leadingStock: { symbol: 'AXISBANK', name: 'Axis Bank', changePercent: 1.94 },
    weakestStock: { symbol: 'SBIN', name: 'State Bank of India', changePercent: -1.12 },
    beta: 1.09,
    regimeNote: 'Private banks lead on steady NIM stability; PSU banks consolidate.',
  },
  {
    id: 'pharma',
    name: 'Pharma',
    changePercent: 0.86,
    advancing: 14,
    declining: 6,
    leadingStock: { symbol: 'SUNPHARMA', name: 'Sun Pharma', changePercent: 1.12 },
    weakestStock: { symbol: 'CIPLA', name: 'Cipla (Demo)', changePercent: -0.24 },
    beta: 0.71,
    regimeNote: 'Defensive accumulation amid US specialty launches.',
  },
  {
    id: 'energy',
    name: 'Energy',
    changePercent: 0.78,
    advancing: 6,
    declining: 4,
    leadingStock: { symbol: 'RELIANCE', name: 'Reliance Industries', changePercent: 1.42 },
    weakestStock: { symbol: 'ONGC', name: 'ONGC (Demo)', changePercent: -0.58 },
    beta: 1.04,
    regimeNote: 'Refining margin stabilization supports large-cap energy.',
  },
  {
    id: 'telecom',
    name: 'Telecom',
    changePercent: 0.64,
    advancing: 4,
    declining: 2,
    leadingStock: { symbol: 'BHARTIARTL', name: 'Bharti Airtel', changePercent: 0.82 },
    weakestStock: { symbol: 'INDUSTOWER', name: 'Indus Towers (Demo)', changePercent: -0.35 },
    beta: 0.89,
    regimeNote: 'ARPU expansion visibility continues to anchor institutional interest.',
  },
  {
    id: 'fmcg',
    name: 'FMCG',
    changePercent: -0.18,
    advancing: 7,
    declining: 8,
    leadingStock: { symbol: 'ITC', name: 'ITC', changePercent: 0.38 },
    weakestStock: { symbol: 'HINDUNILVR', name: 'Hindustan Unilever', changePercent: -0.62 },
    beta: 0.65,
    regimeNote: 'Urban demand softness caps near-term multiple expansion.',
  },
  {
    id: 'infrastructure',
    name: 'Infrastructure',
    changePercent: -0.54,
    advancing: 5,
    declining: 7,
    leadingStock: { symbol: 'SIEMENS', name: 'Siemens India (Demo)', changePercent: 0.21 },
    weakestStock: { symbol: 'LT', name: 'Larsen & Toubro', changePercent: -0.78 },
    beta: 1.14,
    regimeNote: 'Order inflow steady; profit booking after prior quarter rally.',
  },
  {
    id: 'auto',
    name: 'Auto',
    changePercent: -1.18,
    advancing: 4,
    declining: 11,
    leadingStock: { symbol: 'M&M', name: 'M&M (Demo)', changePercent: 0.44 },
    weakestStock: { symbol: 'TATAMOTORS', name: 'Tata Motors', changePercent: -2.14 },
    beta: 1.24,
    regimeNote: 'Global luxury volume caution and inventory normalization weigh on sentiment.',
  },
];

export const SENTIMENT_TIMELINE: SentimentTimelinePoint[] = [
  { date: '2026-12-03', bullish: 46, neutral: 29, bearish: 25 },
  { date: '2026-12-04', bullish: 48, neutral: 28, bearish: 24 },
  { date: '2026-12-05', bullish: 44, neutral: 30, bearish: 26 },
  { date: '2026-12-08', bullish: 51, neutral: 26, bearish: 23 },
  { date: '2026-12-09', bullish: 53, neutral: 25, bearish: 22 },
  { date: '2026-12-10', bullish: 49, neutral: 28, bearish: 23 },
  { date: '2026-12-11', bullish: 55, neutral: 24, bearish: 21 },
  { date: '2026-12-12', bullish: 57, neutral: 24, bearish: 19 },
  { date: '2026-12-15', bullish: 54, neutral: 26, bearish: 20 },
  { date: '2026-12-16', bullish: 58, neutral: 24, bearish: 18 },
];

export const MARKET_OVERVIEW_DATA: MarketOverviewData = {
  asOfDate: '16 Dec 2026',
  lastUpdated: '15:30 IST (Simulated Demo)',
  sessionStatus: 'Closed',
  isSimulated: true,
  indices: MARKET_INDICES,
  sectors: SECTORS_LIST,
  breadth: {
    advancing: 1184,
    declining: 842,
    unchanged: 114,
  },
  sentiment: {
    overall: 'Bullish',
    bullishPct: 58,
    bearishPct: 18,
    neutralPct: 24,
    timeline: SENTIMENT_TIMELINE,
  },
  aiCommentary: {
    headline: 'Constructive breadth led by Private Banking and Enterprise IT',
    body: 'Simulated market conditions indicate moderate bullish momentum, supported by improving advance-decline breadth (1.41x) and stronger institutional participation in private banking and large-cap technology stocks. Auto and consumer staples lag on global volume caution and urban margin sensitivity. Implied volatility remains moderately elevated, suggesting directional conviction should be weighed alongside uncertainty bands.',
    regimeLabel: 'Moderate Bullish · Elevated Dispersion',
    volatilityNote: 'Cross-sector dispersion is above its 60-day median; model confidence is highest in Banking & IT.',
    generatedAt: '16 Dec 2026, 15:32 IST',
  },
};

const HORIZON_STEPS: Record<PredictionHorizon, { days: number; labels: string[] }> = {
  '1D': { days: 1, labels: ['2026-12-17'] },
  '1W': {
    days: 5,
    labels: ['2026-12-17', '2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23'],
  },
  '1M': {
    days: 20,
    labels: Array.from({ length: 10 }, (_, i) => `T+${(i + 1) * 2}d`),
  },
  '3M': {
    days: 60,
    labels: Array.from({ length: 12 }, (_, i) => `W+${i + 1}`),
  },
};

export function buildStockPrediction(symbol: string, horizon: PredictionHorizon): StockPrediction {
  const stock = STOCK_MAP[symbol] ?? STOCKS_LIST[0];
  const candles = STOCK_CANDLES[stock.symbol] ?? STOCK_CANDLES.RELIANCE;
  const recent = candles.slice(-26);
  const currentPrice = stock.price;
  const rand = mulberry32(stock.symbol.charCodeAt(0) * 97 + horizon.charCodeAt(0) * 31);

  const horizonScale =
    horizon === '1D' ? 0.35 : horizon === '1W' ? 1.0 : horizon === '1M' ? 2.1 : 3.8;
  const dirBias =
    stock.predictionDirection === 'Bullish'
      ? 1
      : stock.predictionDirection === 'Bearish'
        ? -0.95
        : 0.12;

  const expectedMovePct = Number(
    (dirBias * (1.1 + (stock.aiConfidenceScore - 55) * 0.08) * horizonScale).toFixed(2)
  );
  const bandHalfWidthPct = Number(
    ((stock.volatilityAnnualized / 100) * Math.sqrt(HORIZON_STEPS[horizon].days / 252) * 1.45 * 100).toFixed(2)
  );

  const centralTarget = Number((currentPrice * (1 + expectedMovePct / 100)).toFixed(2));
  const expectedLow = Number((centralTarget * (1 - bandHalfWidthPct / 100)).toFixed(2));
  const expectedHigh = Number((centralTarget * (1 + bandHalfWidthPct / 100)).toFixed(2));

  const historicalPoints = recent.map((c) => ({
    date: c.time,
    actual: c.close,
  }));

  const stepLabels = HORIZON_STEPS[horizon].labels;
  const futurePoints = stepLabels.map((label, idx) => {
    const progress = (idx + 1) / stepLabels.length;
    const wave = Math.sin(progress * Math.PI) * 0.003 * currentPrice * (rand() - 0.3);
    const central = Number(
      (currentPrice + (centralTarget - currentPrice) * progress + wave).toFixed(2)
    );
    const halfBand = currentPrice * (bandHalfWidthPct / 100) * Math.sqrt(progress);
    return {
      date: label,
      predictedCentral: central,
      upperBound: Number((central + halfBand).toFixed(2)),
      lowerBound: Number((central - halfBand).toFixed(2)),
    };
  });

  // Connect anchor point cleanly
  const series = [
    ...historicalPoints.slice(0, -1),
    {
      ...historicalPoints[historicalPoints.length - 1],
      predictedCentral: currentPrice,
      upperBound: currentPrice,
      lowerBound: currentPrice,
    },
    ...futurePoints,
  ];

  const sign = dirBias >= 0 ? 1 : -1;
  const contributions: PredictionFactorContribution[] = [
    {
      factor: '20-Day Price Momentum & Slope',
      category: 'Price Momentum',
      contribution: Math.round(sign * (22 + rand() * 14)),
      explanation:
        sign > 0
          ? 'Price trades constructively above 20-day and 50-day moving averages.'
          : 'Recent multi-session pullback places price below short-term trend resistance.',
    },
    {
      factor: 'Relative Volume Participation',
      category: 'Volume Behaviour',
      contribution: Math.round((stock.isUnusualVolume ? 24 : 12) * sign),
      explanation: stock.isUnusualVolume
        ? 'Volume exceeds 20-day average by >45%, reinforcing directional conviction.'
        : 'Volume tracks near 20-day baseline without abnormal distribution.',
    },
    {
      factor: 'Realized Volatility Regime (ATR/IV)',
      category: 'Volatility',
      contribution: Math.round(-1 * (stock.volatilityAnnualized > 23 ? 22 : 10)),
      explanation: `Annualized simulated volatility of ${stock.volatilityAnnualized}% widens uncertainty bands.`,
    },
    {
      factor: 'RSI & MACD Crossover Signal',
      category: 'Technical Indicators',
      contribution: Math.round(sign * (16 + rand() * 10)),
      explanation: 'Momentum oscillators align with the prevailing medium-term trend.',
    },
    {
      factor: 'Broad NIFTY 50 Regime Alignment',
      category: 'Market Regime',
      contribution: 14,
      explanation: 'Benchmark market breadth (1.41x advancing/declining) supports constructive beta.',
    },
    {
      factor: `${stock.sector} Sector Relative Strength`,
      category: 'Sector Performance',
      contribution: Math.round(
        (SECTORS_LIST.find((s) => s.name === stock.sector)?.changePercent ?? 0) * 14
      ),
      explanation: `${stock.sector} index relative strength shapes peer-group capital rotation.`,
    },
    {
      factor: 'Simulated News NLP Polarity',
      category: 'News Sentiment',
      contribution: Math.round(sign * (11 + rand() * 9)),
      explanation: 'Recent sector commentary and earnings tone carry mild directional weight.',
    },
  ];

  const confidenceTier =
    stock.aiConfidenceScore >= 72
      ? 'High'
      : stock.aiConfidenceScore >= 60
        ? 'Moderate'
        : 'Low';

  const riskClass =
    stock.volatilityAnnualized >= 28
      ? 'High'
      : stock.volatilityAnnualized >= 22
        ? 'Elevated'
        : stock.volatilityAnnualized >= 17
          ? 'Moderate'
          : 'Low';

  return {
    symbol: stock.symbol,
    horizon,
    currentPrice,
    predictedDirection: stock.predictionDirection,
    centralTarget,
    expectedLow,
    expectedHigh,
    confidenceTier,
    directionalProbability: stock.aiConfidenceScore,
    riskClass,
    lastUpdated: '16 Dec 2026, 15:30 IST (Demo)',
    generationDate: recent[recent.length - 1].time,
    series,
    contributions,
    scenarios: [
      {
        name: 'Bullish',
        targetPrice: expectedHigh,
        changePercent: Number((((expectedHigh - currentPrice) / currentPrice) * 100).toFixed(2)),
        probabilityNote: 'Upper quartile band (simulated)',
        assumptions: [
          `${stock.sector} sector inflows accelerate above 60-day average`,
          'Broad index volatility compresses below 13.5',
          'No adverse macro or commodity shock',
        ],
      },
      {
        name: 'Base',
        targetPrice: centralTarget,
        changePercent: Number((((centralTarget - currentPrice) / currentPrice) * 100).toFixed(2)),
        probabilityNote: 'Central model ensemble estimate',
        assumptions: [
          'Current momentum and volume participation persist',
          'Macro policy expectations remain anchored',
          'Mean volatility stays near trailing 20-day level',
        ],
      },
      {
        name: 'Bearish',
        targetPrice: expectedLow,
        changePercent: Number((((expectedLow - currentPrice) / currentPrice) * 100).toFixed(2)),
        probabilityNote: 'Lower quartile downside stress band',
        assumptions: [
          'Risk-off rotation compresses benchmark multiples',
          'Elevated volume selling tests 50-day support',
          'Sector-specific margin or demand headwind emerges',
        ],
      },
    ],
  };
}

const MODEL_META: {
  id: string;
  name: ModelForecast['modelName'];
  family: ModelForecast['family'];
  biasScale: number;
  maeBase: number;
  accBase: number;
  notes: string;
}[] = [
  {
    id: 'lr',
    name: 'Linear Regression',
    family: 'Statistical',
    biasScale: -0.35,
    maeBase: 36,
    accBase: 55.8,
    notes: 'Captures linear mean-reversion; sensitive to regime shifts.',
  },
  {
    id: 'rf',
    name: 'Random Forest',
    family: 'Tree Ensemble',
    biasScale: 0.55,
    maeBase: 28,
    accBase: 61.4,
    notes: 'Non-linear feature splits across RSI, volume ratios, and sector rank.',
  },
  {
    id: 'xgb',
    name: 'XGBoost',
    family: 'Tree Ensemble',
    biasScale: 0.9,
    maeBase: 24,
    accBase: 64.9,
    notes: 'Gradient-boosted trees weighting momentum and volatility interaction terms.',
  },
  {
    id: 'lstm',
    name: 'LSTM',
    family: 'Recurrent Neural',
    biasScale: 1.15,
    maeBase: 26,
    accBase: 63.2,
    notes: 'Sequential memory over 60-day price and volume lag windows.',
  },
  {
    id: 'gru',
    name: 'GRU',
    family: 'Recurrent Neural',
    biasScale: 0.75,
    maeBase: 27,
    accBase: 62.6,
    notes: 'Gated recurrent architecture with faster adaptation to recent shocks.',
  },
  {
    id: 'transformer',
    name: 'Transformer',
    family: 'Attention',
    biasScale: 1.25,
    maeBase: 22,
    accBase: 67.1,
    notes: 'Multi-head temporal attention linking macro news embeddings and price.',
  },
  {
    id: 'ensemble',
    name: 'Ensemble',
    family: 'Meta-Learner',
    biasScale: 0.95,
    maeBase: 20,
    accBase: 68.4,
    notes: 'Inverse-variance weighted blend across tree, recurrent, and attention models.',
  },
];

export function buildModelComparisons(
  symbol: string,
  horizon: PredictionHorizon
): ModelForecast[] {
  const stock = STOCK_MAP[symbol] ?? STOCKS_LIST[0];
  const basePred = buildStockPrediction(stock.symbol, horizon);
  const rand = mulberry32(stock.symbol.charCodeAt(0) * 53 + horizon.charCodeAt(0) * 19);
  const baseDeltaPct = ((basePred.centralTarget - stock.price) / stock.price) * 100;

  // Introduce realistic disagreement on higher-volatility / neutral stocks
  const disagreementAmplifier =
    stock.volatilityAnnualized > 22 || stock.predictionDirection === 'Neutral' ? 1.85 : 0.85;

  return MODEL_META.map((meta) => {
    const noise = (rand() - 0.5) * 1.4 * disagreementAmplifier;
    const modelPct = baseDeltaPct * meta.biasScale + noise;
    const central = Number((stock.price * (1 + modelPct / 100)).toFixed(2));
    const width = stock.price * (stock.volatilityAnnualized / 100) * 0.14;
    const rangeLow = Number((central - width).toFixed(2));
    const rangeHigh = Number((central + width).toFixed(2));
    const dir: Direction =
      modelPct > 0.45 ? 'Bullish' : modelPct < -0.45 ? 'Bearish' : 'Neutral';

    const projectedPath = Array.from({ length: 6 }, (_, idx) => {
      const t = idx / 5;
      return Number((stock.price + (central - stock.price) * t).toFixed(2));
    });

    const scaleFactor = stock.price / 1500;
    const historicalMae = Number((meta.maeBase * scaleFactor * (0.9 + rand() * 0.2)).toFixed(2));
    const historicalRmse = Number((historicalMae * 1.32).toFixed(2));
    const directionalAccuracy = Number((meta.accBase + (rand() - 0.5) * 3.4).toFixed(1));
    const uncertaintyScore = Math.round(
      Math.min(82, Math.max(18, stock.volatilityAnnualized * 1.5 + (100 - directionalAccuracy) * 0.5))
    );

    return {
      modelId: meta.id,
      modelName: meta.name,
      family: meta.family,
      symbol: stock.symbol,
      horizon,
      predictedDirection: dir,
      centralEstimate: central,
      rangeLow,
      rangeHigh,
      uncertaintyScore,
      historicalMae,
      historicalRmse,
      directionalAccuracy,
      projectedPath,
      notes: meta.notes,
    };
  });
}

export const NEWS_ARTICLES: NewsArticle[] = [
  {
    id: 'n1',
    headline: 'Simulated Macro Brief: RBI liquidity commentary reinforces steady private credit growth outlook',
    source: 'MARKETMIND Simulated Desk',
    timestamp: '16 Dec 2026 · 14:40 IST',
    category: 'RBI & Monetary Policy',
    relatedSymbols: ['HDFCBANK', 'ICICIBANK', 'AXISBANK', 'SBIN'],
    affectedSectors: ['Banking', 'Auto', 'Infrastructure'],
    sentiment: 'Bullish',
    sentimentScore: 0.62,
    impactLevel: 'High',
    summary:
      'Illustrative policy commentary indicates balanced banking system liquidity and stable net interest margin expectations across tier-one private lenders.',
    mainEvent: 'Central bank liquidity operations maintain predictable overnight funding corridors.',
    positiveImplications: [
      'Supports credit growth visibility for private retail lenders',
      'Reduces near-term wholesale deposit cost volatility',
    ],
    negativeImplications: [
      'Rate-cut timing expectations remain data-dependent',
      'Public sector banks face tighter treasury mark-to-market sensitivity',
    ],
    uncertaintyNote:
      'Simulated scenario text for demonstration only; actual monetary policy outcomes depend on CPI prints and global rate paths.',
    possibleMarketImpact: 'Mildly constructive for Banking index; neutral for rate-sensitive cyclicals.',
  },
  {
    id: 'n2',
    headline: 'Sample Sector Note: Enterprise cloud and GenAI modernization budgets lift large-cap IT deal pipeline',
    source: 'MARKETMIND Demo Research',
    timestamp: '16 Dec 2026 · 13:15 IST',
    category: 'Technology',
    relatedSymbols: ['INFY', 'TCS'],
    affectedSectors: ['IT'],
    sentiment: 'Bullish',
    sentimentScore: 0.71,
    impactLevel: 'High',
    summary:
      'Simulated channel checks point to improved discretionary software modernization spend in BFSI and manufacturing verticals.',
    mainEvent: 'Multi-year digital transformation renewals gain pace entering FY27 planning.',
    positiveImplications: [
      'Higher utilization and offshoring mix support operating margins',
      'USD/INR stability adds modest currency cushion',
    ],
    negativeImplications: [
      'Longer client procurement cycles remain a risk in European retail',
      'Wage inflation in specialized AI engineering roles persists',
    ],
    uncertaintyNote:
      'Demo commentary only; deal conversion timelines frequently shift across quarters.',
    possibleMarketImpact: 'Positive breadth contribution for NIFTY IT constituents.',
  },
  {
    id: 'n3',
    headline: 'Simulated Auto Watch: European luxury wholesales softness weighs on passenger and EV sentiment',
    source: 'MARKETMIND Simulated Desk',
    timestamp: '16 Dec 2026 · 11:50 IST',
    category: 'Indian Markets',
    relatedSymbols: ['TATAMOTORS', 'MARUTI'],
    affectedSectors: ['Auto'],
    sentiment: 'Bearish',
    sentimentScore: -0.58,
    impactLevel: 'High',
    summary:
      'Sample industry update highlights elevated dealer inventory levels and cautious export wholesale commentary across passenger vehicles.',
    mainEvent: 'Regional wholesale moderation triggers near-term margin sensitivity.',
    positiveImplications: [
      'Domestic SUV and hybrid mix partially offsets export softness',
      'Commodity input prices remain relatively contained',
    ],
    negativeImplications: [
      'Higher promotional discounting may pressure quarterly EBITDA margins',
      'EV transition capex keeps free-cash-flow dispersion elevated',
    ],
    uncertaintyNote:
      'Simulated market note; monthly retail registration data can reverse wholesale trends.',
    possibleMarketImpact: 'Near-term headwind for NIFTY AUTO index.',
  },
  {
    id: 'n4',
    headline: 'Demo Energy Monitor: Refining crack spreads stabilize while retail and digital verticals anchor cash flows',
    source: 'Demo Macro Wire',
    timestamp: '16 Dec 2026 · 10:25 IST',
    category: 'Commodities',
    relatedSymbols: ['RELIANCE'],
    affectedSectors: ['Energy', 'Telecom'],
    sentiment: 'Bullish',
    sentimentScore: 0.44,
    impactLevel: 'Medium',
    summary:
      'Illustrative commodity brief notes firmer regional diesel cracks alongside resilient telecom ARPU trends.',
    mainEvent: 'Balanced refining margins mitigate crude price fluctuations.',
    positiveImplications: [
      'Diversified consumer cash flows lower overall earnings volatility',
      'Telecom tariff flow-through strengthens consolidated EBITDA',
    ],
    negativeImplications: [
      'Petrochemical oversupply in Asia limits chemical spread upside',
    ],
    uncertaintyNote:
      'Demo data; crude supply shocks can rapidly alter refining economics.',
    possibleMarketImpact: 'Supportive for Energy heavyweight stability.',
  },
  {
    id: 'n5',
    headline: 'Simulated Earnings Preview: Telecom subscriber upgrades point to steady ARPU trajectory',
    source: 'MARKETMIND Demo Research',
    timestamp: '15 Dec 2026 · 17:45 IST',
    category: 'Company Earnings',
    relatedSymbols: ['BHARTIARTL'],
    affectedSectors: ['Telecom'],
    sentiment: 'Bullish',
    sentimentScore: 0.56,
    impactLevel: 'Medium',
    summary:
      'Sample analyst preview estimates continued postpaid migration and lower capex intensity.',
    mainEvent: '5G rollout moderation improves free cash flow conversion.',
    positiveImplications: ['Deleveraging pace accelerates', 'Enterprise data revenue grows'],
    negativeImplications: ['Competitive tariff sensitivity in entry-level segments'],
    uncertaintyNote: 'Illustrative preview only; actual reported figures may diverge.',
    possibleMarketImpact: 'Constructive long-duration cash flow signal for Telecom.',
  },
  {
    id: 'n6',
    headline: 'Demo Consumer Note: Urban staples volume recovery lags rural normalization',
    source: 'MARKETMIND Simulated Desk',
    timestamp: '15 Dec 2026 · 15:10 IST',
    category: 'Economy',
    relatedSymbols: ['HINDUNILVR', 'ITC'],
    affectedSectors: ['FMCG'],
    sentiment: 'Bearish',
    sentimentScore: -0.34,
    impactLevel: 'Medium',
    summary:
      'Simulated channel survey observes selective downtrading in urban personal care categories while rural staples hold steady.',
    mainEvent: 'Uneven urban discretionary demand limits near-term volume growth.',
    positiveImplications: ['Rural monsoon reservoir levels support base demand'],
    negativeImplications: ['Palm oil and packaging cost firming tests gross margins'],
    uncertaintyNote: 'Simulated consumer survey; seasonal demand shifts can alter trajectory.',
    possibleMarketImpact: 'Range-bound to mildly soft bias for FMCG counters.',
  },
  {
    id: 'n7',
    headline: 'Simulated Global Pulse: US Treasury yield stability steadies emerging-market FII flows',
    source: 'Demo Macro Wire',
    timestamp: '15 Dec 2026 · 09:05 IST',
    category: 'Global Markets',
    relatedSymbols: ['HDFCBANK', 'ICICIBANK', 'RELIANCE', 'INFY'],
    affectedSectors: ['Banking', 'IT', 'Energy'],
    sentiment: 'Neutral',
    sentimentScore: 0.18,
    impactLevel: 'High',
    summary:
      'Illustrative global macro digest observes calm US 10-year yields reducing cross-border equity outflow pressure.',
    mainEvent: 'Stabilizing global bond volatility supports institutional risk appetite.',
    positiveImplications: ['Reduces sudden foreign institutional outflow spikes'],
    negativeImplications: ['Any upside inflation surprise could quickly reprice yields'],
    uncertaintyNote: 'Demo macro context; global central bank communications drive intraday swings.',
    possibleMarketImpact: 'Neutral-to-supportive backdrop for NIFTY 50 heavyweights.',
  },
  {
    id: 'n8',
    headline: 'Sample Corporate Update: Specialty pharma launches bolster US dermatology portfolio outlook',
    source: 'MARKETMIND Demo Research',
    timestamp: '14 Dec 2026 · 16:20 IST',
    category: 'Corporate Announcements',
    relatedSymbols: ['SUNPHARMA'],
    affectedSectors: ['Pharma'],
    sentiment: 'Bullish',
    sentimentScore: 0.65,
    impactLevel: 'Medium',
    summary:
      'Simulated corporate update indicates steady specialty prescription traction and clean regulatory inspection momentum.',
    mainEvent: 'Specialty R&D commercialization expands margin profile.',
    positiveImplications: ['Higher-margin specialty mix cushions generic price erosion'],
    negativeImplications: ['Regulatory facility audits remain an ongoing binary risk'],
    uncertaintyNote: 'Illustrative demo event; regulatory outcomes are inherently uncertain.',
    possibleMarketImpact: 'Defensive outperformance signal in Pharma.',
  },
  {
    id: 'n9',
    headline: 'Simulated Infra Brief: Public capex execution remains healthy despite selective profit taking',
    source: 'MARKETMIND Simulated Desk',
    timestamp: '14 Dec 2026 · 12:30 IST',
    category: 'Indian Markets',
    relatedSymbols: ['LT'],
    affectedSectors: ['Infrastructure'],
    sentiment: 'Neutral',
    sentimentScore: 0.08,
    impactLevel: 'Medium',
    summary:
      'Sample infrastructure commentary notes solid domestic power transmission and metro order books balanced by valuation discipline.',
    mainEvent: 'Order book visibility stays robust while near-term valuations consolidate.',
    positiveImplications: ['Multi-year execution runway across grid and transport projects'],
    negativeImplications: ['Working capital cycles require monitoring during election-year transitions'],
    uncertaintyNote: 'Demo commentary; tender award timings vary by quarter.',
    possibleMarketImpact: 'Sideways consolidation bias for capital goods.',
  },
  {
    id: 'n10',
    headline: 'Demo Geopolitics & Trade Brief: Red Sea shipping rerouting keeps freight insurance elevated',
    source: 'Demo Macro Wire',
    timestamp: '13 Dec 2026 · 18:00 IST',
    category: 'Geopolitics',
    relatedSymbols: ['TATAMOTORS', 'RELIANCE', 'LT'],
    affectedSectors: ['Auto', 'Energy', 'Infrastructure'],
    sentiment: 'Bearish',
    sentimentScore: -0.41,
    impactLevel: 'Medium',
    summary:
      'Simulated trade corridor briefing highlights longer container transit times and higher maritime freight surcharges.',
    mainEvent: 'Extended maritime transit raises working capital and logistics costs for exporters.',
    positiveImplications: ['Localized domestic supply chains gain relative resilience'],
    negativeImplications: ['Export-oriented manufacturing faces delivery lag and margin drag'],
    uncertaintyNote: 'Illustrative geopolitical scenario; shipping rates can normalize swiftly.',
    possibleMarketImpact: 'Modest cost headwind for export-heavy cyclicals.',
  },
];

export function buildRiskMetrics(symbol: string): RiskMetrics {
  const stock = STOCK_MAP[symbol] ?? STOCKS_LIST[0];
  const candles = STOCK_CANDLES[stock.symbol] ?? STOCK_CANDLES.RELIANCE;
  const closes = candles.map((c) => c.close);

  const returns: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    returns.push((closes[i] - closes[i - 1]) / closes[i - 1]);
  }

  // Drawdown series
  let peak = closes[0];
  let maxDd = 0;
  const drawdownSeries: { date: string; drawdown: number }[] = [];
  for (let i = 0; i < candles.length; i++) {
    if (closes[i] > peak) peak = closes[i];
    const dd = ((closes[i] - peak) / peak) * 100;
    if (dd < maxDd) maxDd = dd;
    if (i % 5 === 0 || i === candles.length - 1) {
      drawdownSeries.push({
        date: candles[i].time,
        drawdown: Number(dd.toFixed(2)),
      });
    }
  }

  const meanRet = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance =
    returns.reduce((acc, r) => acc + Math.pow(r - meanRet, 2), 0) / returns.length;
  const dailyStd = Math.sqrt(variance);
  const annVol = Number((dailyStd * Math.sqrt(252) * 100).toFixed(2));
  const annRet = meanRet * 252;
  const riskFree = 0.065;
  const sharpeRatio = Number(((annRet - riskFree) / Math.max(0.05, dailyStd * Math.sqrt(252))).toFixed(2));

  const downsideReturns = returns.filter((r) => r < 0);
  const downsideStd = Math.sqrt(
    downsideReturns.reduce((acc, r) => acc + r * r, 0) / Math.max(1, downsideReturns.length)
  );
  const sortinoRatio = Number(
    ((annRet - riskFree) / Math.max(0.05, downsideStd * Math.sqrt(252))).toFixed(2)
  );

  const sortedReturns = [...returns].sort((a, b) => a - b);
  const varIdx = Math.max(0, Math.floor(sortedReturns.length * 0.05));
  const var95Daily = Number((Math.abs(sortedReturns[varIdx]) * 100).toFixed(2));
  const tailSlice = sortedReturns.slice(0, Math.max(1, varIdx));
  const cvar95Daily = Number(
    ((Math.abs(tailSlice.reduce((a, b) => a + b, 0) / tailSlice.length)) * 100).toFixed(2)
  );

  // Return distribution histogram buckets
  const buckets = [
    { label: '<-3%', min: -1, max: -0.03, isTail: true },
    { label: '-3..-2%', min: -0.03, max: -0.02, isTail: true },
    { label: '-2..-1%', min: -0.02, max: -0.01, isTail: false },
    { label: '-1..0%', min: -0.01, max: 0, isTail: false },
    { label: '0..1%', min: 0, max: 0.01, isTail: false },
    { label: '1..2%', min: 0.01, max: 0.02, isTail: false },
    { label: '2..3%', min: 0.02, max: 0.03, isTail: false },
    { label: '>3%', min: 0.03, max: 1, isTail: false },
  ];
  const returnDistribution = buckets.map((b) => ({
    bucket: b.label,
    frequency: returns.filter((r) => r >= b.min && r < b.max).length,
    isTail: b.isTail,
  }));

  const marketShare = Math.min(58, Math.max(24, Math.round(stock.beta * 34)));
  const sectorShare = Math.round((100 - marketShare) * 0.45);
  const idioShare = 100 - marketShare - sectorShare;

  const interpretation =
    annVol > 24
      ? `Volatility (${annVol}%) is elevated relative to large-cap benchmark peers, indicating wider daily price dispersion and higher tail risk.`
      : annVol > 18
        ? `Volatility (${annVol}%) sits in a moderate historical band with balanced upside-to-drawdown profile.`
        : `Volatility (${annVol}%) is relatively contained, reflecting defensive institutional positioning.`;

  return {
    symbol: stock.symbol,
    historicalVolatility: annVol,
    maxDrawdown: Number(maxDd.toFixed(2)),
    beta: stock.beta,
    var95Daily,
    cvar95Daily,
    sharpeRatio,
    sortinoRatio,
    marketSensitivity:
      stock.beta >= 1.15
        ? 'High Market Sensitivity (Pro-cyclical)'
        : stock.beta <= 0.85
          ? 'Defensive Sensitivity'
          : 'Benchmark-Aligned Sensitivity',
    drawdownSeries,
    returnDistribution,
    riskContributions: [
      { factor: 'Broad Market (NIFTY Beta)', sharePercent: marketShare },
      { factor: `${stock.sector} Sector Factor`, sharePercent: sectorShare },
      { factor: 'Idiosyncratic / Company Specific', sharePercent: idioShare },
    ],
    interpretation,
  };
}

export const CORRELATION_DATA: CorrelationMatrixData = (() => {
  const symbols = ['RELIANCE', 'HDFCBANK', 'ICICIBANK', 'INFY', 'TCS', 'TATAMOTORS', 'ITC'];
  const returnVectors = symbols.map((sym) => {
    const c = STOCK_CANDLES[sym];
    const r: number[] = [];
    for (let i = 1; i < c.length; i++) {
      r.push((c[i].close - c[i - 1].close) / c[i - 1].close);
    }
    return r;
  });

  function corr(a: number[], b: number[]): number {
    const n = a.length;
    const meanA = a.reduce((s, v) => s + v, 0) / n;
    const meanB = b.reduce((s, v) => s + v, 0) / n;
    let num = 0;
    let denA = 0;
    let denB = 0;
    for (let i = 0; i < n; i++) {
      const da = a[i] - meanA;
      const db = b[i] - meanB;
      num += da * db;
      denA += da * da;
      denB += db * db;
    }
    return Number((num / Math.sqrt(denA * denB)).toFixed(2));
  }

  const matrix = symbols.map((_, i) =>
    symbols.map((__, j) => (i === j ? 1.0 : corr(returnVectors[i], returnVectors[j])))
  );

  return { symbols, matrix };
})();

export const HISTORICAL_FORECASTS: HistoricalForecastRecord[] = [
  {
    id: 'hf-1',
    symbol: 'RELIANCE',
    stockName: 'Reliance Industries',
    predictionDate: '2026-12-02',
    horizon: '1W',
    predictedDirection: 'Bullish',
    actualDirection: 'Bullish',
    predictedLow: 2810,
    predictedHigh: 2945,
    actualPrice: 2894.5,
    outcome: 'Hit',
    errorPct: 0.72,
    maePoints: 20.8,
  },
  {
    id: 'hf-2',
    symbol: 'HDFCBANK',
    stockName: 'HDFC Bank',
    predictionDate: '2026-12-01',
    horizon: '1W',
    predictedDirection: 'Bullish',
    actualDirection: 'Bullish',
    predictedLow: 1690,
    predictedHigh: 1770,
    actualPrice: 1742.2,
    outcome: 'Hit',
    errorPct: 0.64,
    maePoints: 11.2,
  },
  {
    id: 'hf-3',
    symbol: 'TATAMOTORS',
    stockName: 'Tata Motors',
    predictionDate: '2026-11-28',
    horizon: '1W',
    predictedDirection: 'Bullish',
    actualDirection: 'Bearish',
    predictedLow: 935,
    predictedHigh: 988,
    actualPrice: 902.4,
    outcome: 'Missed',
    errorPct: 5.92,
    maePoints: 53.4,
  },
  {
    id: 'hf-4',
    symbol: 'INFY',
    stockName: 'Infosys',
    predictionDate: '2026-11-25',
    horizon: '1M',
    predictedDirection: 'Bullish',
    actualDirection: 'Bullish',
    predictedLow: 1730,
    predictedHigh: 1860,
    actualPrice: 1812.0,
    outcome: 'Hit',
    errorPct: 0.91,
    maePoints: 16.5,
  },
  {
    id: 'hf-5',
    symbol: 'ICICIBANK',
    stockName: 'ICICI Bank',
    predictionDate: '2026-11-20',
    horizon: '1M',
    predictedDirection: 'Bullish',
    actualDirection: 'Bullish',
    predictedLow: 1240,
    predictedHigh: 1320,
    actualPrice: 1296.8,
    outcome: 'Hit',
    errorPct: 0.85,
    maePoints: 11.0,
  },
  {
    id: 'hf-6',
    symbol: 'SBIN',
    stockName: 'State Bank of India',
    predictionDate: '2026-11-18',
    horizon: '1W',
    predictedDirection: 'Neutral',
    actualDirection: 'Bearish',
    predictedLow: 808,
    predictedHigh: 842,
    actualPrice: 794.6,
    outcome: 'Missed',
    errorPct: 3.68,
    maePoints: 29.2,
  },
  {
    id: 'hf-7',
    symbol: 'BHARTIARTL',
    stockName: 'Bharti Airtel',
    predictionDate: '2026-11-15',
    horizon: '1M',
    predictedDirection: 'Bullish',
    actualDirection: 'Bullish',
    predictedLow: 1520,
    predictedHigh: 1640,
    actualPrice: 1658.4,
    outcome: 'Directional Hit',
    errorPct: 3.18,
    maePoints: 52.7,
  },
  {
    id: 'hf-8',
    symbol: 'HINDUNILVR',
    stockName: 'Hindustan Unilever',
    predictionDate: '2026-11-12',
    horizon: '1M',
    predictedDirection: 'Bearish',
    actualDirection: 'Bearish',
    predictedLow: 2370,
    predictedHigh: 2490,
    actualPrice: 2418.0,
    outcome: 'Hit',
    errorPct: 0.58,
    maePoints: 14.0,
  },
  {
    id: 'hf-9',
    symbol: 'TCS',
    stockName: 'TCS',
    predictionDate: '2026-11-10',
    horizon: '1W',
    predictedDirection: 'Bullish',
    actualDirection: 'Bullish',
    predictedLow: 4040,
    predictedHigh: 4185,
    actualPrice: 4135.5,
    outcome: 'Hit',
    errorPct: 0.54,
    maePoints: 22.3,
  },
  {
    id: 'hf-10',
    symbol: 'LT',
    stockName: 'Larsen & Toubro',
    predictionDate: '2026-11-05',
    horizon: '1M',
    predictedDirection: 'Bullish',
    actualDirection: 'Neutral',
    predictedLow: 3640,
    predictedHigh: 3820,
    actualPrice: 3612.0,
    outcome: 'Missed',
    errorPct: 3.12,
    maePoints: 112.7,
  },
  {
    id: 'hf-11',
    symbol: 'AXISBANK',
    stockName: 'Axis Bank',
    predictionDate: '2026-12-09',
    horizon: '1D',
    predictedDirection: 'Bullish',
    actualDirection: 'Bullish',
    predictedLow: 1175,
    predictedHigh: 1218,
    actualPrice: 1202.4,
    outcome: 'Hit',
    errorPct: 0.45,
    maePoints: 5.4,
  },
  {
    id: 'hf-12',
    symbol: 'SUNPHARMA',
    stockName: 'Sun Pharma',
    predictionDate: '2026-12-08',
    horizon: '1W',
    predictedDirection: 'Bullish',
    actualDirection: 'Bullish',
    predictedLow: 1790,
    predictedHigh: 1870,
    actualPrice: 1842.0,
    outcome: 'Hit',
    errorPct: 0.61,
    maePoints: 11.2,
  },
];

export const DEFAULT_PORTFOLIOS: SimulatedPortfolio[] = [
  {
    id: 'core-india-growth',
    name: 'India Core Compounders (Demo)',
    cashReserve: 145000,
    createdAt: '2026-10-01',
    holdings: [
      { symbol: 'RELIANCE', quantity: 65, avgBuyPrice: 2680 },
      { symbol: 'HDFCBANK', quantity: 110, avgBuyPrice: 1615 },
      { symbol: 'INFY', quantity: 95, avgBuyPrice: 1660 },
      { symbol: 'ICICIBANK', quantity: 120, avgBuyPrice: 1190 },
      { symbol: 'SUNPHARMA', quantity: 60, avgBuyPrice: 1710 },
    ],
  },
  {
    id: 'tactical-cyclicals',
    name: 'Tactical Cyclical Alpha (Demo)',
    cashReserve: 95000,
    createdAt: '2026-11-04',
    holdings: [
      { symbol: 'SBIN', quantity: 180, avgBuyPrice: 805 },
      { symbol: 'LT', quantity: 42, avgBuyPrice: 3560 },
      { symbol: 'TATAMOTORS', quantity: 140, avgBuyPrice: 955 },
      { symbol: 'AXISBANK', quantity: 105, avgBuyPrice: 1150 },
      { symbol: 'BHARTIARTL', quantity: 75, avgBuyPrice: 1480 },
    ],
  },
];
