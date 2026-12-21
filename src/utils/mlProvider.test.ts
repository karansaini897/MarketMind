import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getMlForecast,
  getMlMetrics,
  isArtifactStale,
  loadMlArtifacts,
  resetMlCacheForTests,
  validateMlArtifacts,
} from '../services/providers/mlProvider';
import { buildBaselineConsensus } from '../utils/mlBaseline';
import type { CandlePoint } from '../types/market';

function makeValidCalibration() {
  return Array.from({ length: 10 }, (_, i) => ({
    binIndex: i,
    binLow: Number((i * 0.1).toFixed(1)),
    binHigh: Number(((i + 1) * 0.1).toFixed(1)),
    meanPredicted: Number((i * 0.1 + 0.05).toFixed(2)),
    realizedHitRate: i === 5 ? 0.56 : 0.5,
    count: 100,
  }));
}

function makeValidHorizonMetrics() {
  return {
    accuracy: 0.534,
    balancedAccuracy: 0.521,
    precision: 0.548,
    recall: 0.612,
    rocAuc: 0.542,
    brierScore: 0.246,
    sampleCount: 1200,
    backtest: {
      cagrPct: 11.4,
      sharpe: 0.72,
      maxDrawdownPct: 14.2,
      buyHoldCagrPct: 13.8,
      buyHoldSharpe: 0.81,
      buyHoldMaxDrawdownPct: 19.6,
    },
    calibration: makeValidCalibration(),
  };
}

function makeValidArtifacts(trainedAt: string) {
  const metrics = {
    modelVersion: 'v1.0.0',
    trainedAt,
    dataWindow: {
      start: '2018-12-20',
      end: '2026-12-18',
      symbolsTrained: 50,
      features: ['ret_1d', 'rsi_14', 'beta_60d'],
      txCostRate: 0.001,
    },
    splits: {
      train: { start: '2018-12-20', end: '2024-06-01', rows: 50000, tradingDays: 1300 },
      validation: { start: '2024-06-02', end: '2025-09-01', rows: 10000, tradingDays: 280 },
      test: { start: '2025-09-02', end: '2026-12-18', rows: 10000, tradingDays: 280 },
    },
    shapAvailable: true,
    perModel: {
      xgboost: { '5D': makeValidHorizonMetrics() },
      random_forest: { '5D': makeValidHorizonMetrics() },
    },
    baselines: {
      '5D': {
        always_up: makeValidHorizonMetrics(),
        persistence: makeValidHorizonMetrics(),
      },
    },
    beatsBaseline: {
      xgboost: { '5D': true },
      random_forest: { '5D': false },
    },
  };

  const predictions = {
    modelVersion: 'v1.0.0',
    trainedAt,
    horizons: ['5D'],
    models: ['xgboost', 'random_forest'],
    shapAvailable: true,
    symbols: {
      RELIANCE: {
        '5D': {
          xgboost: {
            probUp: 0.58,
            direction: 'Bullish',
            confidence: 'Moderate',
            asOf: '2026-12-18',
            topFeatures: [
              { feature: 'rsi_14', importance: 0.08, signedContribution: 0.08, signed: true },
            ],
          },
          random_forest: {
            probUp: 0.54,
            direction: 'Bullish',
            confidence: 'Low',
            asOf: '2026-12-18',
            topFeatures: [
              { feature: 'dist_sma_50', importance: 0.12, signedContribution: 0, signed: false },
            ],
          },
        },
      },
    },
  };

  return { metrics, predictions };
}

test('validateMlArtifacts accepts valid fresh artifacts', () => {
  const now = Date.parse('2026-12-20T00:00:00Z');
  const { metrics, predictions } = makeValidArtifacts('2026-12-18T12:00:00Z');
  const res = validateMlArtifacts(metrics, predictions, now);
  assert.equal(res.status, 'ready');
  assert.ok(res.metrics);
  assert.ok(res.predictions);
  assert.equal(res.error, null);
});

test('validateMlArtifacts flags invalid Zod schema on out-of-range probability', () => {
  const now = Date.parse('2026-12-20T00:00:00Z');
  const { metrics, predictions } = makeValidArtifacts('2026-12-18T12:00:00Z');
  predictions.symbols.RELIANCE['5D'].xgboost.probUp = 1.45;
  const res = validateMlArtifacts(metrics, predictions, now);
  assert.equal(res.status, 'invalid');
  assert.equal(res.metrics, null);
  assert.ok(res.error?.includes('predictions.json'));
});

test('validateMlArtifacts rejects malformed metrics.json missing splits', () => {
  const now = Date.parse('2026-12-20T00:00:00Z');
  const { metrics, predictions } = makeValidArtifacts('2026-12-18T12:00:00Z');
  const broken = { ...metrics, splits: undefined };
  const res = validateMlArtifacts(broken, predictions, now);
  assert.equal(res.status, 'invalid');
  assert.ok(res.error?.includes('metrics.json'));
});

test('isArtifactStale detects > 14 day threshold correctly', () => {
  const now = Date.parse('2026-12-20T00:00:00Z');
  const fresh = isArtifactStale('2026-12-10T00:00:00Z', now);
  assert.equal(fresh.stale, false);
  assert.equal(fresh.ageDays, 10);

  const stale = isArtifactStale('2026-12-01T00:00:00Z', now);
  assert.equal(stale.stale, true);
  assert.equal(stale.ageDays, 19);

  const invalid = isArtifactStale('not-a-date', now);
  assert.equal(invalid.stale, true);
});

test('loadMlArtifacts falls back cleanly to missing status on 404', async () => {
  resetMlCacheForTests();
  const mockFetch = (async () => new Response('Not found', { status: 404 })) as typeof fetch;
  const state = await loadMlArtifacts(true, mockFetch);
  assert.equal(state.status, 'missing');
  assert.equal(getMlMetrics().metrics, null);
  const fc = getMlForecast('RELIANCE', '1W');
  assert.equal(fc.available, false);
  assert.equal(fc.source, 'baseline');
});

test('loadMlArtifacts loads stale artifacts while flagging stale status and source', async () => {
  resetMlCacheForTests();
  const now = Date.parse('2026-12-20T00:00:00Z');
  const { metrics, predictions } = makeValidArtifacts('2026-11-30T00:00:00Z');
  const mockFetch = (async (url: RequestInfo | URL) => {
    const s = String(url);
    return new Response(JSON.stringify(s.includes('metrics') ? metrics : predictions), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

  const state = await loadMlArtifacts(true, mockFetch, now);
  assert.equal(state.status, 'stale');
  const fc = getMlForecast('RELIANCE', '1W');
  assert.equal(fc.available, true);
  assert.equal(fc.source, 'ml-stale');
  assert.equal(fc.models.length, 2);
  assert.ok(fc.consensusProbUp !== null && fc.consensusProbUp > 0.5);
});

test('buildBaselineConsensus is strictly deterministic with zero random noise', () => {
  const candles: CandlePoint[] = Array.from({ length: 140 }, (_, i) => {
    const close = 1000 + i * 2.5 + Math.sin(i / 5) * 8;
    return {
      time: `2026-01-${String((i % 28) + 1).padStart(2, '0')}`,
      open: close - 2,
      high: close + 5,
      low: close - 5,
      close,
      volume: 1_000_000 + (i % 10) * 50_000,
    };
  });
  const a = buildBaselineConsensus('RELIANCE', '1W', candles);
  const b = buildBaselineConsensus('RELIANCE', '1W', candles);
  assert.deepEqual(a, b);
  assert.equal(a.source, 'baseline');
  assert.equal(a.models.length, 5);
  for (const m of a.models) {
    assert.ok(m.probUp >= 0 && m.probUp <= 1);
  }
});
