import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLocalUncertaintySummary,
  buildTopFeatureDrivers,
  computeConfidenceBreakdown,
  computeDataStaleness,
  computeModelDisagreement,
  computeVolatilityRegime,
  lookupCalibrationBin,
  translateFeatureDriver,
} from './explainability';
import type { CandlePoint } from '../types/market';

function makeCandles(count: number, dailyStepPct = 0.008): CandlePoint[] {
  const out: CandlePoint[] = [];
  let price = 1000;
  for (let i = 0; i < count; i++) {
    const swing = i % 2 === 0 ? dailyStepPct : -dailyStepPct * 0.92;
    const prev = price;
    price = price * (1 + swing);
    out.push({
      time: `2026-01-${String((i % 28) + 1).padStart(2, '0')}`,
      open: prev,
      high: Math.max(prev, price) * 1.005,
      low: Math.min(prev, price) * 0.995,
      close: price,
      volume: 100_000,
    });
  }
  return out;
}

test('translateFeatureDriver maps aliases like rsi14 and dist_sma200 into plain language', () => {
  const rsi = translateFeatureDriver({
    feature: 'rsi14',
    importance: 0.25,
    signedContribution: 0.25,
    signed: true,
  });
  assert.equal(rsi.metricLabel, 'Contribution');
  assert.equal(rsi.isSigned, true);
  assert.match(rsi.plainText, /buying pressure/i);

  const sma200 = translateFeatureDriver({
    feature: 'dist_sma200',
    importance: 0.18,
    signedContribution: -0.18,
    signed: true,
  });
  assert.equal(sma200.direction, 'negative');
  assert.match(sma200.plainText, /below its long term average/i);
});

test('translateFeatureDriver marks unsigned importances with label "Importance"', () => {
  const feat = translateFeatureDriver({
    feature: 'vol_ratio_20d',
    importance: 0.31,
    signedContribution: 0,
    signed: false,
  });
  assert.equal(feat.isSigned, false);
  assert.equal(feat.metricLabel, 'Importance');
  assert.equal(feat.direction, 'unsigned');
});

test('buildTopFeatureDrivers sorts by magnitude and caps at 6 features', () => {
  const input = Array.from({ length: 10 }, (_, idx) => ({
    feature: `f_${idx}`,
    importance: idx * 0.05,
    signedContribution: idx % 2 === 0 ? idx * 0.05 : -idx * 0.05,
    signed: true,
  }));
  const top = buildTopFeatureDrivers(input, 6);
  assert.equal(top.length, 6);
  assert.equal(top[0].key, 'f_9');
  assert.equal(top[5].key, 'f_4');
});

test('computeModelDisagreement calculates spread and categorizes levels', () => {
  const low = computeModelDisagreement([0.52, 0.54, 0.55]);
  assert.equal(low.level, 'Low');
  assert.equal(low.spreadPct, 3);

  const mod = computeModelDisagreement([0.48, 0.53, 0.58]);
  assert.equal(mod.level, 'Moderate');
  assert.equal(mod.spreadPct, 10);

  const high = computeModelDisagreement([0.35, 0.55, 0.65]);
  assert.equal(high.level, 'High');
  assert.equal(high.spreadPct, 30);

  const single = computeModelDisagreement([0.55]);
  assert.equal(single.level, 'Single Model');
});

test('computeVolatilityRegime compares 20d realized vol against 1Y median', () => {
  const calm = makeCandles(120, 0.01);
  // Make the last 20 bars twice as volatile
  for (let i = 100; i < calm.length; i++) {
    const prev = calm[i - 1].close;
    const next = prev * (i % 2 === 0 ? 1.035 : 0.966);
    calm[i] = { ...calm[i], open: prev, close: next, high: next * 1.01, low: prev * 0.99 };
  }
  const regime = computeVolatilityRegime(calm);
  assert.equal(regime.level, 'Elevated');
  assert.ok(regime.ratio !== null && regime.ratio > 1.25);
});

test('computeDataStaleness flags fresh, aging, and stale dates', () => {
  const now = Date.parse('2026-12-20T00:00:00Z');
  assert.equal(computeDataStaleness('2026-12-19T00:00:00Z', now).level, 'Fresh');
  assert.equal(computeDataStaleness('2026-12-12T00:00:00Z', now).level, 'Aging');
  assert.equal(computeDataStaleness('2026-11-20T00:00:00Z', now).level, 'Stale');
  assert.equal(computeDataStaleness(null, now).level, 'Unavailable');
});

test('lookupCalibrationBin returns matching bin hit rate or Unavailable', () => {
  const bins = [
    { binIndex: 5, binLow: 0.5, binHigh: 0.6, meanPredicted: 0.55, realizedHitRate: 0.56, count: 120 },
    { binIndex: 6, binLow: 0.6, binHigh: 0.7, meanPredicted: 0.64, realizedHitRate: 0.51, count: 80 },
  ];
  const aligned = lookupCalibrationBin(0.54, bins);
  assert.equal(aligned.level, 'Aligned');
  assert.equal(aligned.realizedHitRatePct, 56);
  assert.equal(aligned.binLabel, '50-60%');

  const divergent = lookupCalibrationBin(0.62, bins);
  assert.equal(divergent.level, 'Divergent');

  const missing = lookupCalibrationBin(0.54, null);
  assert.equal(missing.level, 'Unavailable');
  assert.equal(missing.realizedHitRatePct, null);
});

test('buildLocalUncertaintySummary uses supplied inputs and has no em dashes', () => {
  const now = Date.parse('2026-12-20T00:00:00Z');
  const breakdown = computeConfidenceBreakdown({
    probsUp: [0.48, 0.58],
    consensusProbUp: 0.53,
    candles: makeCandles(80, 0.01),
    calibrationBins: [
      { binIndex: 5, binLow: 0.5, binHigh: 0.6, meanPredicted: 0.55, realizedHitRate: 0.54, count: 95 },
    ],
    asOf: '2026-12-19T00:00:00Z',
    nowMs: now,
  });
  const sentence = buildLocalUncertaintySummary(breakdown, 'ML');
  assert.match(sentence, /10\.0 pp spread/);
  assert.match(sentence, /50-60%/);
  assert.equal(sentence.includes('\u2014'), false);
});
