import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeVolatilityCone, runAllBacktests, runWalkForwardBacktest } from './backtest';
import {
  computeCalibrationBins,
  computeLedgerHash,
  createLedgerEntry,
  scoreLedgerEntries,
  toServerLedgerPayload,
} from './ledger';
import { LedgerEntrySchema } from '../../server/ledgerStore';
import { computePortfolioXray, generateSamplePortfolioCsv, parseHoldingsCsv } from './portfolioXray';
import { fetchWithProviderFallback } from '../services/providers/seedProvider';
import type { CandlePoint, StockSummary } from '../types/market';

function makeTrendingCandles(days: number, start = 100, stepPct = 0.004): CandlePoint[] {
  const out: CandlePoint[] = [];
  let px = start;
  const base = Date.parse('2025-01-01T00:00:00.000Z');
  for (let i = 0; i < days; i++) {
    const wave = i % 7 === 0 ? -0.006 : stepPct;
    const prev = px;
    px = Number((px * (1 + wave)).toFixed(2));
    out.push({
      time: new Date(base + i * 86_400_000).toISOString().slice(0, 10),
      open: prev,
      high: Math.max(prev, px) * 1.005,
      low: Math.min(prev, px) * 0.995,
      close: px,
      volume: 1_000_000 + i * 5_000,
    });
  }
  return out;
}

describe('Walk-forward backtest engine', () => {
  it('runs all 5 real strategies including Buy & Hold without NaN', () => {
    const candles = makeTrendingCandles(160);
    const results = runAllBacktests(candles, { txCostBps: 10 });
    assert.equal(results.length, 5);
    const ids = results.map((r) => r.id);
    assert.ok(ids.includes('momentum'));
    assert.ok(ids.includes('mean_reversion'));
    assert.ok(ids.includes('vol_regime'));
    assert.ok(ids.includes('naive'));
    assert.ok(ids.includes('buy_hold'));
    for (const r of results) {
      assert.ok(Number.isFinite(r.totalReturnPct));
      assert.ok(Number.isFinite(r.sharpeRatio));
      assert.ok(Number.isFinite(r.maxDrawdownPct));
      assert.ok(r.maxDrawdownPct >= 0);
    }
  });

  it('enforces no-lookahead: altering the last candle close does not change prior equity point', () => {
    const candlesA = makeTrendingCandles(120);
    const candlesB = candlesA.map((c, i) =>
      i === candlesA.length - 1 ? { ...c, close: c.close * 1.5 } : c
    );
    const resA = runWalkForwardBacktest(candlesA, 'momentum', { txCostBps: 10 });
    const resB = runWalkForwardBacktest(candlesB, 'momentum', { txCostBps: 10 });
    const idxPrev = resA.equityCurve.length - 2;
    assert.equal(resA.equityCurve[idxPrev].equity, resB.equityCurve[idxPrev].equity);
  });

  it('applies higher transaction costs monotonically on active turnover strategies', () => {
    const candles = makeTrendingCandles(120);
    const lowCost = runWalkForwardBacktest(candles, 'naive', { txCostBps: 0 });
    const highCost = runWalkForwardBacktest(candles, 'naive', { txCostBps: 50 });
    assert.ok(highCost.totalReturnPct <= lowCost.totalReturnPct);
  });
});

describe('Volatility cone math', () => {
  it('scales range width proportionally to sqrt(horizonDays)', () => {
    const closes = makeTrendingCandles(100, 1000, 0.002).map((c) => c.close);
    const c1 = computeVolatilityCone(closes, 1, 60);
    const c4 = computeVolatilityCone(closes, 4, 60);
    const ratio = c4.halfWidthPct / c1.halfWidthPct;
    assert.ok(Math.abs(ratio - 2.0) < 0.05);
    assert.ok(c4.expectedLow < c4.spot && c4.expectedHigh > c4.spot);
  });
});

describe('Provider fallback behavior', () => {
  it('falls back cleanly when primary live provider rejects', async () => {
    const { result, fellBack, reason } = await fetchWithProviderFallback(
      async () => {
        throw new Error('Upstream 503');
      },
      async () => ({ source: 'demo', values: [1, 2, 3] })
    );
    assert.equal(fellBack, true);
    assert.equal(result.source, 'demo');
    assert.ok(reason?.includes('Upstream 503'));
  });
});

describe('Prediction ledger immutability, scoring, and calibration', () => {
  it('creates deterministic hashes and freezes entry metadata', () => {
    const e1 = createLedgerEntry({
      symbol: 'RELIANCE',
      horizon: '1W',
      priceAtCreation: 2900,
      direction: 'Bullish',
      rangeLow: 2820,
      rangeHigh: 2990,
      statedConfidencePct: 58,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    const e2 = createLedgerEntry({
      symbol: 'RELIANCE',
      horizon: '1W',
      priceAtCreation: 2900,
      direction: 'Bullish',
      rangeLow: 2820,
      rangeHigh: 2990,
      statedConfidencePct: 58,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    assert.equal(e1.hash, e2.hash);
    assert.equal(e1.hash, computeLedgerHash(e1));
    assert.equal(Object.isFrozen(e1), true);
  });

  it('auto-scores matured entries and reports "too few samples to judge" when n < 10', () => {
    const entry = createLedgerEntry({
      symbol: 'INFY',
      horizon: '1W',
      priceAtCreation: 1500,
      direction: 'Bullish',
      rangeLow: 1450,
      rangeHigh: 1580,
      statedConfidencePct: 60,
      createdAt: '2025-01-01T00:00:00.000Z',
    });
    const candles: CandlePoint[] = [
      { time: '2025-01-10', open: 1530, high: 1550, low: 1520, close: 1545, volume: 100000 },
    ];
    const scored = scoreLedgerEntries([entry], () => candles, '2025-02-01T00:00:00.000Z');
    assert.equal(scored.newlyScoredCount, 1);
    assert.equal(scored.entries[0].status, 'matured');
    assert.equal(scored.entries[0].directionHit, true);
    assert.equal(scored.entries[0].insideRange, true);

    const cal = computeCalibrationBins(scored.entries);
    assert.equal(cal.maturedCount, 1);
    assert.equal(cal.verdict, 'too few samples to judge');
  });

  it('produces server-compatible ledger payloads with statedConfidence and source', () => {
    const entry = createLedgerEntry({
      symbol: 'TCS',
      horizon: '1M',
      priceAtCreation: 4000,
      direction: 'Bullish',
      rangeLow: 3850,
      rangeHigh: 4200,
      statedConfidencePct: 63,
      source: 'live',
      createdAt: '2026-12-22T10:00:00.000Z',
    });
    const payload = toServerLedgerPayload(entry);
    const parsed = LedgerEntrySchema.parse(payload);
    assert.equal(parsed.statedConfidence, 63);
    assert.equal(parsed.source, 'live');
    assert.equal(parsed.symbol, 'TCS');
  });
});

describe('Portfolio CSV parsing and X-Ray decomposition', () => {
  it('parses valid sample CSV and skips malformed rows with errors', () => {
    const sample = generateSamplePortfolioCsv();
    const ok = parseHoldingsCsv(sample, new Set(['RELIANCE', 'HDFCBANK', 'INFY', 'TCS', 'ICICIBANK']));
    assert.equal(ok.holdings.length, 5);
    assert.equal(ok.skipped, 0);

    const bad = parseHoldingsCsv(
      'symbol,qty,price\nINFY,10,1500\nBAD,-5,100\nUNKNOWN,3,200',
      new Set(['INFY'])
    );
    assert.equal(bad.holdings.length, 1);
    assert.equal(bad.skipped, 2);
    assert.equal(bad.errors.length, 2);
  });

  it('computes variance shares summing close to 100% and 3 historical shock replays', () => {
    const makeStock = (symbol: string, sector: string, price: number): StockSummary => ({
      symbol,
      name: symbol,
      sector,
      industry: sector,
      marketCapCr: 100000,
      marketCapTier: 'Large Cap',
      price,
      previousClose: price,
      change: 0,
      changePercent: 0,
      volume: 1000000,
      avgVolume: 1000000,
      volatilityAnnualized: 20,
      beta: 1,
      peRatio: 20,
      week52High: price * 1.1,
      week52Low: price * 0.8,
      aiSentiment: 'Neutral',
      aiConfidenceScore: 55,
      predictionDirection: 'Neutral',
      sparkline: [price],
      description: '',
      isUnusualVolume: false,
    });
    const report = computePortfolioXray(
      [
        { symbol: 'AAA', quantity: 10, avgBuyPrice: 100 },
        { symbol: 'BBB', quantity: 10, avgBuyPrice: 100 },
      ],
      { AAA: makeStock('AAA', 'IT', 100), BBB: makeStock('BBB', 'Banking', 100) },
      { AAA: makeTrendingCandles(60, 90, 0.003), BBB: makeTrendingCandles(60, 95, 0.002) }
    );
    const totalShare = report.varianceContributions.reduce((s, v) => s + v.varianceSharePct, 0);
    assert.ok(totalShare > 98 && totalShare < 102);
    assert.equal(report.shockReplays.length, 3);
  });
});
