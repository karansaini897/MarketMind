import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_STOCKMATCH_PREFERENCES,
  DEFAULT_STOCKMATCH_WEIGHTS,
  diagnoseBlockingFilter,
  findMatchAlternatives,
  normalizeWeights,
  rankStockMatches,
  scoreStockMatch,
  type StockMatchFeatures,
  type StockMatchPreferences,
} from './stockmatch';

const SAMPLE_STOCKS: StockMatchFeatures[] = [
  {
    symbol: 'INFY',
    name: 'Infosys Ltd.',
    sector: 'IT',
    capTier: 'Large Cap',
    price: 1500,
    avgVolume20d: 4_500_000,
    trailingReturn1M: 3.1,
    trailingReturn3M: 8.4,
    trailingReturn6M: 14.2,
    trailingReturn1Y: 22.5,
    realizedVol60d: 18.2,
    beta: 0.88,
    maxDrawdown1Y: 11.4,
    trailingDividendYield: 2.3,
    source: 'live',
  },
  {
    symbol: 'TCS',
    name: 'Tata Consultancy Services',
    sector: 'IT',
    capTier: 'Large Cap',
    price: 3900,
    avgVolume20d: 2_100_000,
    trailingReturn1M: 1.5,
    trailingReturn3M: 4.8,
    trailingReturn6M: 9.0,
    trailingReturn1Y: 13.5,
    realizedVol60d: 15.1,
    beta: 0.72,
    maxDrawdown1Y: 9.2,
    trailingDividendYield: 1.8,
    source: 'live',
  },
  {
    symbol: 'TATAMOTORS',
    name: 'Tata Motors Ltd.',
    sector: 'Auto',
    capTier: 'Large Cap',
    price: 880,
    avgVolume20d: 8_200_000,
    trailingReturn1M: -2.4,
    trailingReturn3M: 12.1,
    trailingReturn6M: 19.6,
    trailingReturn1Y: 31.0,
    realizedVol60d: 34.5,
    beta: 1.48,
    maxDrawdown1Y: 28.0,
    trailingDividendYield: null, // unavailable dividend data
    source: 'seed',
  },
  {
    symbol: 'MIDCAPX',
    name: 'Midcap Growth Co.',
    sector: 'Pharma',
    capTier: 'Mid Cap',
    price: 620,
    avgVolume20d: 900_000,
    trailingReturn1M: 4.0,
    trailingReturn3M: 11.0,
    trailingReturn6M: 17.5,
    trailingReturn1Y: 26.2,
    realizedVol60d: 22.8,
    beta: 1.02,
    maxDrawdown1Y: 14.5,
    trailingDividendYield: null,
    source: 'seed',
  },
];

describe('stockmatch pure engine', () => {
  it('normalizes arbitrary weights to sum to 1 and handles all-zero safely', () => {
    const norm = normalizeWeights({ sector: 2, risk: 3, horizon: 1, style: 4, capTier: 0 });
    const sum = Object.values(norm).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9);
    assert.equal(norm.capTier, 0);
    assert.ok(Math.abs(norm.style - 0.4) < 1e-9);

    const excluded = normalizeWeights(DEFAULT_STOCKMATCH_WEIGHTS, ['style']);
    const exSum = Object.values(excluded).reduce((a, b) => a + b, 0);
    assert.equal(excluded.style, 0);
    assert.ok(Math.abs(exSum - 1) < 1e-9);

    const zeroNorm = normalizeWeights({ sector: 0, risk: 0, horizon: 0, style: 0, capTier: 0 });
    const zSum = Object.values(zeroNorm).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(zSum - 1) < 1e-9);
  });

  it('handles null dividend yield without scoring zero and excludes style when Dividend-only', () => {
    const divOnlyPrefs: StockMatchPreferences = {
      ...DEFAULT_STOCKMATCH_PREFERENCES,
      styles: ['Dividend'],
      sectors: [],
      capTiers: [],
    };
    const resNullDiv = scoreStockMatch(SAMPLE_STOCKS[2], divOnlyPrefs);
    assert.equal(resNullDiv.dividendFit, null);
    assert.equal(resNullDiv.components.find((c) => c.key === 'style'), undefined);
    const wSum = resNullDiv.components.reduce((acc, c) => acc + c.weight, 0);
    assert.ok(Math.abs(wSum - 1) < 1e-3);

    const mixedPrefs: StockMatchPreferences = {
      ...DEFAULT_STOCKMATCH_PREFERENCES,
      styles: ['Growth', 'Dividend'],
      sectors: [],
      capTiers: [],
    };
    const resMixed = scoreStockMatch(SAMPLE_STOCKS[2], mixedPrefs);
    assert.equal(resMixed.dividendFit, null);
    const styleComp = resMixed.components.find((c) => c.key === 'style');
    assert.ok(styleComp);
    assert.equal(styleComp.score, resMixed.growthProxy);
  });

  it('records clear exclusion reasons and diagnoses blocking filters', () => {
    const prefs: StockMatchPreferences = {
      ...DEFAULT_STOCKMATCH_PREFERENCES,
      sectors: ['Banking'],
      capTiers: ['Small Cap'],
    };
    const { matches, excluded } = rankStockMatches(SAMPLE_STOCKS, prefs);
    assert.equal(matches.length, 0);
    assert.equal(excluded.length, SAMPLE_STOCKS.length);
    assert.ok(excluded[0].exclusions.some((r) => r.includes('Sector')));
    assert.ok(excluded[0].exclusions.some((r) => r.includes('Cap tier')));

    const diag = diagnoseBlockingFilter(SAMPLE_STOCKS, prefs);
    assert.ok(diag);
    assert.equal(diag.filterName, 'Cap Tier');
    assert.match(diag.message, /relax/i);
  });

  it('maintains deterministic ranking order stability on identical scores', () => {
    const a: StockMatchFeatures = { ...SAMPLE_STOCKS[0], symbol: 'ZETA' };
    const b: StockMatchFeatures = { ...SAMPLE_STOCKS[0], symbol: 'ALPHA' };
    const ranked1 = rankStockMatches([a, b], {
      ...DEFAULT_STOCKMATCH_PREFERENCES,
      sectors: [],
      capTiers: [],
    });
    const ranked2 = rankStockMatches([b, a], {
      ...DEFAULT_STOCKMATCH_PREFERENCES,
      sectors: [],
      capTiers: [],
    });
    assert.deepEqual(
      ranked1.matches.map((m) => m.symbol),
      ['ALPHA', 'ZETA']
    );
    assert.deepEqual(
      ranked2.matches.map((m) => m.symbol),
      ['ALPHA', 'ZETA']
    );
  });

  it('returns distinct alternatives covering risk, sector, and dividend/vol variants', () => {
    const { all } = rankStockMatches(SAMPLE_STOCKS, {
      ...DEFAULT_STOCKMATCH_PREFERENCES,
      sectors: [],
      capTiers: [],
    });
    const tcs = all.find((r) => r.symbol === 'TCS')!;
    const alts = findMatchAlternatives(tcs, all);
    assert.ok(alts.length >= 2);
    assert.ok(alts.every((a) => a.symbol !== tcs.symbol));
    assert.ok(alts.some((a) => a.kind === 'dividend_or_low_vol'));
  });
});
