import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_STARTING_BALANCE,
  computeFillMetrics,
  computeMaxDrawdown,
  computeModelScorecard,
  computePaperAnalytics,
  createInitialPaperState,
  derivePositions,
  executePaperOrder,
  parsePaperCommand,
  parsePaperStateJson,
  serializePaperState,
  validatePaperOrder,
} from './paper';
import { createLedgerEntry, scoreLedgerEntries } from './ledger';
import type { CandlePoint } from '../types/market';

function makeCandles(closes: number[], startDate = '2026-11-01'): CandlePoint[] {
  const startMs = Date.parse(`${startDate}T00:00:00.000Z`);
  return closes.map((close, i) => {
    const time = new Date(startMs + i * 86_400_000).toISOString().slice(0, 10);
    return {
      time,
      open: close,
      high: close * 1.01,
      low: close * 0.99,
      close,
      volume: 1_000_000,
    };
  });
}

test('computeFillMetrics applies adverse slippage and brokerage fee accurately', () => {
  const buy = computeFillMetrics({
    side: 'BUY',
    spotPrice: 1000,
    quantity: 10,
    brokeragePct: 0.03,
    slippagePct: 0.05,
  });
  assert.equal(buy.fillPrice, 1000.5);
  assert.equal(buy.grossValue, 10005);
  assert.equal(buy.slippageCost, 5);
  assert.equal(buy.brokerageFee, 3); // 10005 * 0.0003 = 3.0015 -> 3.00
  assert.equal(buy.totalFees, 8);
  assert.equal(buy.cashDelta, -10008);

  const sell = computeFillMetrics({
    side: 'SELL',
    spotPrice: 1000,
    quantity: 10,
    brokeragePct: 0.03,
    slippagePct: 0.05,
  });
  assert.equal(sell.fillPrice, 999.5);
  assert.equal(sell.grossValue, 9995);
  assert.equal(sell.slippageCost, 5);
  assert.equal(sell.brokerageFee, 3);
  assert.equal(sell.cashDelta, 9992);
});

test('validatePaperOrder enforces quantity, cash, holdings, and max position limits', () => {
  const base = createInitialPaperState(100_000, '2026-11-01T09:30:00.000Z');

  // Zero quantity
  const zeroQty = validatePaperOrder({
    state: base,
    symbol: 'INFY',
    side: 'BUY',
    quantity: 0,
    spotPrice: 1500,
    latestPrices: { INFY: 1500 },
  });
  assert.equal(zeroQty.valid, false);
  assert.match(zeroQty.errors[0] ?? '', /positive whole number/i);

  // Oversize position (> 25% of 100,000 = 25,000)
  const oversize = validatePaperOrder({
    state: base,
    symbol: 'INFY',
    side: 'BUY',
    quantity: 20, // 30,000 = 30%
    spotPrice: 1500,
    latestPrices: { INFY: 1500 },
  });
  assert.equal(oversize.valid, false);
  assert.match(oversize.errors.join(' '), /oversize position/i);

  // Insufficient cash (with higher maxPositionPct)
  const allowFull = { ...base, settings: { ...base.settings, maxPositionPct: 100 } };
  const noCash = validatePaperOrder({
    state: allowFull,
    symbol: 'INFY',
    side: 'BUY',
    quantity: 100,
    spotPrice: 1500,
    latestPrices: { INFY: 1500 },
  });
  assert.equal(noCash.valid, false);
  assert.match(noCash.errors.join(' '), /insufficient cash/i);

  // Shorting disallowed
  const noShort = validatePaperOrder({
    state: base,
    symbol: 'INFY',
    side: 'SELL',
    quantity: 1,
    spotPrice: 1500,
    latestPrices: { INFY: 1500 },
  });
  assert.equal(noShort.valid, false);
  assert.match(noShort.errors.join(' '), /insufficient holdings/i);
});

test('executePaperOrder + derivePositions compute realized and unrealized P&L accurately', () => {
  const start = createInitialPaperState(DEFAULT_STARTING_BALANCE, '2026-11-01T09:30:00.000Z');
  const buyRes = executePaperOrder(start, {
    symbol: 'INFY',
    side: 'BUY',
    quantity: 100,
    spotPrice: 1500,
    source: 'seed',
    latestPrices: { INFY: 1500 },
    timestamp: '2026-11-02T10:00:00.000Z',
  });
  assert.equal(buyRes.ok, true);
  if (!buyRes.ok) return;

  const sellRes = executePaperOrder(buyRes.state, {
    symbol: 'INFY',
    side: 'SELL',
    quantity: 40,
    spotPrice: 1650,
    source: 'live',
    latestPrices: { INFY: 1650 },
    timestamp: '2026-11-05T10:00:00.000Z',
  });
  assert.equal(sellRes.ok, true);
  if (!sellRes.ok) return;

  const derived = derivePositions(sellRes.state.orders, { INFY: 1700 });
  assert.equal(derived.positions.length, 1);
  assert.equal(derived.positions[0].quantity, 60);
  assert.ok(derived.realizedPnl > 5000, 'realized profit on 40 sh from ~1500 to ~1650');
  assert.ok(derived.positions[0].unrealizedPnl > 11000, 'unrealized profit on 60 sh to 1700');
  assert.equal(derived.closedTrades.length, 1);
  assert.equal(derived.closedTrades[0].sideClosed, 'LONG');
});

test('computeMaxDrawdown and equity curve vs NIFTY 50 work accurately', () => {
  const dd = computeMaxDrawdown([
    { date: '2026-11-01', equity: 1000 },
    { date: '2026-11-02', equity: 1200 },
    { date: '2026-11-03', equity: 900 },
    { date: '2026-11-04', equity: 1100 },
  ]);
  assert.equal(dd.maxDrawdownPct, 25);
  assert.equal(dd.peakDate, '2026-11-02');
  assert.equal(dd.troughDate, '2026-11-03');

  const start = createInitialPaperState(1_000_000, '2026-11-01T09:00:00.000Z');
  const buy = executePaperOrder(start, {
    symbol: 'TCS',
    side: 'BUY',
    quantity: 50,
    spotPrice: 4000, // 200k = 20%
    source: 'live',
    latestPrices: { TCS: 4000 },
    timestamp: '2026-11-01T10:00:00.000Z',
  });
  assert.equal(buy.ok, true);
  if (!buy.ok) return;

  const tcsCandles = makeCandles([4000, 4100, 3900, 4200], '2026-11-01');
  const niftyCandles = makeCandles([24000, 24240, 23760, 24480], '2026-11-01');

  const analytics = computePaperAnalytics({
    state: buy.state,
    latestPrices: { TCS: 4200 },
    getSector: () => 'IT Services',
    getCandles: () => tcsCandles,
    niftyCandles,
    nowIso: '2026-11-04T15:30:00.000Z',
  });

  assert.equal(analytics.equityCurve.length, 4);
  // NIFTY up 2% (24000 -> 24480) => benchmark 1,020,000
  assert.equal(analytics.equityCurve[3].benchmark, 1_020_000);
  // Equity > 1,000,000 because 50 sh TCS gained +200 each (+10,000 gross)
  assert.ok(analytics.equity > 1_009_000);
  assert.equal(analytics.sectorExposure[0].sector, 'IT Services');
  assert.ok(analytics.maxDrawdownPct > 0);
});

test('computeModelScorecard links ledger entries and warns when sample < 20', () => {
  const entry = createLedgerEntry({
    symbol: 'INFY',
    horizon: '1W',
    priceAtCreation: 1500,
    direction: 'Bullish',
    rangeLow: 1460,
    rangeHigh: 1560,
    statedConfidencePct: 62,
    modelId: 'xgboost',
    createdAt: '2026-11-01T10:00:00.000Z',
  });

  const scored = scoreLedgerEntries(
    [entry],
    () => makeCandles([1500, 1520, 1530, 1540, 1550, 1560, 1570, 1580, 1590], '2026-11-01'),
    '2026-11-15T10:00:00.000Z'
  );
  assert.equal(scored.entries[0].status, 'matured');
  assert.equal(scored.entries[0].directionHit, true);

  const start = createInitialPaperState(1_000_000, '2026-11-01T09:00:00.000Z');
  const buy = executePaperOrder(start, {
    symbol: 'INFY',
    side: 'BUY',
    quantity: 10,
    spotPrice: 1500,
    source: 'live',
    latestPrices: { INFY: 1500 },
    timestamp: '2026-11-01T10:00:00.000Z',
    linkedForecast: {
      direction: 'Bullish',
      probUp: 0.62,
      confidence: 'Moderate',
      statedConfidencePct: 62,
      horizon: '1W',
      rangeLow: 1460,
      rangeHigh: 1560,
      modelId: 'xgboost',
      modelLabel: 'XGBoost',
      source: 'ml',
      ledgerEntryId: entry.id,
      ledgerHash: entry.hash,
    },
  });
  assert.equal(buy.ok, true);
  if (!buy.ok) return;

  const scorecard = computeModelScorecard(buy.state.orders, scored.entries);
  assert.equal(scorecard.totalLinked, 1);
  assert.equal(scorecard.maturedCount, 1);
  assert.equal(scorecard.hitCount, 1);
  assert.equal(scorecard.hitRatePct, 100);
  assert.equal(scorecard.hasEnoughSamples, false);
  assert.equal(scorecard.sampleNote, 'too few trades to judge');
  assert.equal(scorecard.byModel[0].label, 'XGBoost');
  assert.equal(scorecard.byConfidence.find((c) => c.label === 'Moderate')?.hitRatePct, 100);
});

test('versioned JSON export/import round-trips and rejects invalid payloads', () => {
  const initial = createInitialPaperState(500_000, '2026-11-01T09:00:00.000Z');
  const raw = serializePaperState(initial);
  const loaded = parsePaperStateJson(raw);
  assert.equal(loaded.ok, true);
  if (loaded.ok) {
    assert.equal(loaded.state.settings.startingBalance, 500_000);
  }

  const badVersion = parsePaperStateJson(JSON.stringify({ ...initial, schemaVersion: 99 }));
  assert.equal(badVersion.ok, false);

  const badJson = parsePaperStateJson('{not valid');
  assert.equal(badJson.ok, false);
});

test('parsePaperCommand parses buy/sell commands cleanly', () => {
  assert.deepEqual(parsePaperCommand('paper buy 10 INFY'), {
    side: 'BUY',
    quantity: 10,
    symbol: 'INFY',
  });
  assert.deepEqual(parsePaperCommand('PAPER SELL 5 reliance'), {
    side: 'SELL',
    quantity: 5,
    symbol: 'RELIANCE',
  });
  assert.deepEqual(parsePaperCommand('paper buy TCS 3'), {
    side: 'BUY',
    quantity: 3,
    symbol: 'TCS',
  });
  assert.equal(parsePaperCommand('paper buy 0 INFY'), null);
  assert.equal(parsePaperCommand('INFY'), null);
});
