import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateSMA,
  calculateEMA,
  calculateRSI,
  calculateBollingerBands,
} from './indicators';
import {
  analyzePortfolio,
  buildNormalizedSeries,
  buildWhatIfTrajectory,
  detectModelDisagreement,
  runHypotheticalScenario,
} from './analytics';
import type { CandlePoint, ModelForecast, SimulatedPortfolio, StockSummary } from '../types/market';

test('calculateSMA computes rolling mean accurately', () => {
  const sma = calculateSMA([10, 20, 30, 40, 50], 3);
  assert.deepEqual(sma, [null, null, 20, 30, 40]);
});

test('calculateEMA warms up with SMA and tracks trend', () => {
  const ema = calculateEMA([10, 12, 14, 16, 18], 3);
  assert.equal(ema[0], null);
  assert.equal(ema[1], null);
  assert.equal(ema[2], 12);
  assert.ok((ema[4] ?? 0) > (ema[3] ?? 0));
});

test('calculateRSI stays bounded between 0 and 100', () => {
  const rising = Array.from({ length: 20 }, (_, i) => 100 + i * 2);
  const rsi = calculateRSI(rising, 14);
  const last = rsi[rsi.length - 1];
  assert.ok(last !== null && last >= 90 && last <= 100);
});

test('calculateBollingerBands orders upper >= middle >= lower', () => {
  const prices = Array.from({ length: 25 }, (_, i) => 100 + Math.sin(i) * 5);
  const bb = calculateBollingerBands(prices, 20, 2);
  const last = prices.length - 1;
  assert.ok((bb.upper[last] ?? 0) >= (bb.middle[last] ?? 0));
  assert.ok((bb.middle[last] ?? 0) >= (bb.lower[last] ?? 0));
});

test('analyzePortfolio calculates holdings, cash, and diversification', () => {
  const mockStocks: Record<string, StockSummary> = {
    RELIANCE: {
      symbol: 'RELIANCE',
      name: 'Reliance Industries',
      sector: 'Energy',
      industry: 'Oil & Gas',
      marketCapCr: 1950000,
      marketCapTier: 'Large Cap',
      price: 2900,
      previousClose: 2850,
      change: 50,
      changePercent: 1.75,
      volume: 5000000,
      avgVolume: 4000000,
      volatilityAnnualized: 22,
      beta: 1.05,
      peRatio: 26,
      week52High: 3100,
      week52Low: 2400,
      aiSentiment: 'Bullish',
      aiConfidenceScore: 72,
      predictionDirection: 'Bullish',
      sparkline: [2850, 2900],
      description: 'Reliance Industries Ltd.',
      isUnusualVolume: false,
    },
    INFY: {
      symbol: 'INFY',
      name: 'Infosys',
      sector: 'IT',
      industry: 'IT Services',
      marketCapCr: 760000,
      marketCapTier: 'Large Cap',
      price: 1800,
      previousClose: 1800,
      change: 0,
      changePercent: 0,
      volume: 3000000,
      avgVolume: 3000000,
      volatilityAnnualized: 20,
      beta: 0.9,
      peRatio: 28,
      week52High: 1950,
      week52Low: 1400,
      aiSentiment: 'Neutral',
      aiConfidenceScore: 60,
      predictionDirection: 'Neutral',
      sparkline: [1800, 1800],
      description: 'Infosys Ltd.',
      isUnusualVolume: false,
    },
  };

  const portfolio: SimulatedPortfolio = {
    id: 'p1',
    name: 'Test Core',
    cashReserve: 10000,
    holdings: [
      { symbol: 'RELIANCE', quantity: 10, avgBuyPrice: 2700 },
      { symbol: 'INFY', quantity: 10, avgBuyPrice: 1700 },
    ],
    createdAt: '2026-12-01',
  };

  const res = analyzePortfolio(portfolio, mockStocks);
  assert.equal(res.holdingsValue, 47000);
  assert.equal(res.totalValue, 57000);
  assert.equal(res.totalReturnAbs, 3000);
  assert.equal(res.sectorAllocations.length, 2);
  assert.ok(res.diversificationScore > 0);
});

test('detectModelDisagreement flags opposing directional forecasts', () => {
  const models: ModelForecast[] = [
    {
      modelId: 'm1',
      modelName: 'Linear Regression',
      family: 'Statistical',
      symbol: 'RELIANCE',
      horizon: '1M',
      predictedDirection: 'Bearish',
      centralEstimate: 2810,
      rangeLow: 2730,
      rangeHigh: 2890,
      uncertaintyScore: 48,
      historicalMae: 34,
      historicalRmse: 46,
      directionalAccuracy: 57.4,
      projectedPath: [2900, 2810],
      notes: 'Mean reversion signal',
    },
    {
      modelId: 'm2',
      modelName: 'Transformer',
      family: 'Attention',
      symbol: 'RELIANCE',
      horizon: '1M',
      predictedDirection: 'Bullish',
      centralEstimate: 3040,
      rangeLow: 2940,
      rangeHigh: 3140,
      uncertaintyScore: 31,
      historicalMae: 24,
      historicalRmse: 32,
      directionalAccuracy: 67.2,
      projectedPath: [2900, 3040],
      notes: 'Momentum regime capture',
    },
  ];

  const diag = detectModelDisagreement(models);
  assert.equal(diag.hasDisagreement, true);
  assert.equal(diag.bullishCount, 1);
  assert.equal(diag.bearishCount, 1);
});

test('runHypotheticalScenario reflects rate hike pressure on Banking vs IT FX tailwind', () => {
  const mockStocks: StockSummary[] = [
    {
      symbol: 'HDFCBANK',
      name: 'HDFC Bank',
      sector: 'Banking',
      industry: 'Private Banks',
      marketCapCr: 1320000,
      marketCapTier: 'Large Cap',
      price: 1740,
      previousClose: 1730,
      change: 10,
      changePercent: 0.58,
      volume: 8000000,
      avgVolume: 7500000,
      volatilityAnnualized: 18,
      beta: 1.0,
      peRatio: 19,
      week52High: 1820,
      week52Low: 1420,
      aiSentiment: 'Bullish',
      aiConfidenceScore: 68,
      predictionDirection: 'Bullish',
      sparkline: [1730, 1740],
      description: 'HDFC Bank Ltd.',
      isUnusualVolume: false,
    },
    {
      symbol: 'TCS',
      name: 'TCS',
      sector: 'IT',
      industry: 'IT Services',
      marketCapCr: 1450000,
      marketCapTier: 'Large Cap',
      price: 4120,
      previousClose: 4100,
      change: 20,
      changePercent: 0.49,
      volume: 2000000,
      avgVolume: 1800000,
      volatilityAnnualized: 17,
      beta: 0.85,
      peRatio: 30,
      week52High: 4450,
      week52Low: 3600,
      aiSentiment: 'Bullish',
      aiConfidenceScore: 70,
      predictionDirection: 'Bullish',
      sparkline: [4100, 4120],
      description: 'Tata Consultancy Services',
      isUnusualVolume: false,
    },
  ];

  const out = runHypotheticalScenario(
    {
      interestRateBpsDelta: 100,
      inflationDeltaPct: 1.5,
      crudeOilDeltaPct: 15,
      usdInrDeltaPct: 3,
      volatilityShockPct: 20,
      niftyShockPct: -4,
      sectorTilt: 'None',
    },
    mockStocks,
    [{ symbol: 'HDFCBANK', quantity: 10, avgBuyPrice: 1650 }],
    5000
  );

  assert.ok(out.simulatedPortfolioValue < out.baselinePortfolioValue);
  assert.ok(out.stockImpacts[0].deltaPct < 0);
});

test('buildNormalizedSeries indexes starting close to 100 and computes return', () => {
  const candles: CandlePoint[] = [
    { time: '2026-12-01', open: 200, high: 205, low: 198, close: 200, volume: 1000 },
    { time: '2026-12-02', open: 200, high: 222, low: 200, close: 220, volume: 1200 },
  ];
  const res = buildNormalizedSeries([{ id: 'TEST', label: 'TEST', candles }], 10);
  assert.equal(res[0].points[0].value, 100);
  assert.equal(res[0].points[1].value, 110);
  assert.equal(res[0].totalReturnPct, 10);
});

test('buildWhatIfTrajectory keeps bull > base > bear across steps', () => {
  const traj = buildWhatIfTrajectory(100000, 20, -6, 90);
  assert.equal(traj[0].base, 100000);
  assert.equal(traj[0].bull, 100000);
  assert.equal(traj[0].bear, 100000);
  const last = traj[traj.length - 1];
  assert.ok(last.bull > last.base);
  assert.ok(last.base > last.bear);
  assert.equal(last.shocked, 94000);
});
