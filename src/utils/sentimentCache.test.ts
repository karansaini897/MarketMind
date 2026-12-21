import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateDailySentiment,
  buildSectorSentimentHeatmap,
  buildSentimentCacheKey,
  getCachedSentiment,
  getSentimentsForSymbol,
  partitionCachedHeadlines,
  upsertSentiments,
  type StorageLike,
} from '../services/sentiment/sentimentStore';
import type { HeadlineInput, ScoredSentiment } from '../services/sentiment/types';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

function makeScored(overrides: Partial<ScoredSentiment> = {}): ScoredSentiment {
  return {
    id: 'n1',
    symbol: 'RELIANCE',
    sector: 'Energy',
    date: '2026-12-16',
    headline: 'Refining margins expand on seasonal demand',
    score: 0.6,
    label: 'Bullish',
    rationale: 'Higher margin tone is constructive.',
    entities: ['RELIANCE'],
    provider: 'gemini',
    scoredAt: '2026-12-16T10:00:00Z',
    ...overrides,
  };
}

test('sentiment store persists by symbol + date and avoids re-scoring cached headlines', () => {
  const storage = createMemoryStorage();
  const keyA = buildSentimentCacheKey('reliance', '2026-12-16T14:40:00Z', 'Refining margins expand');
  const keyB = buildSentimentCacheKey('RELIANCE', '2026-12-16', 'refining   margins expand');
  assert.equal(keyA, keyB);

  upsertSentiments([makeScored()], storage);
  const hit = getCachedSentiment('RELIANCE', '2026-12-16', 'Refining margins expand on seasonal demand', storage);
  assert.ok(hit);
  assert.equal(hit.score, 0.6);

  const incoming: HeadlineInput[] = [
    {
      id: 'n1',
      symbol: 'RELIANCE',
      sector: 'Energy',
      date: '2026-12-16',
      headline: 'Refining margins expand on seasonal demand',
    },
    {
      id: 'n2',
      symbol: 'RELIANCE',
      sector: 'Energy',
      date: '2026-12-17',
      headline: 'New telecom spectrum auction scheduled',
    },
  ];

  const { cached, uncached } = partitionCachedHeadlines(incoming, storage);
  assert.equal(cached.length, 1);
  assert.equal(uncached.length, 1);
  assert.equal(uncached[0].id, 'n2');

  const symList = getSentimentsForSymbol('RELIANCE', storage);
  assert.equal(symList.length, 1);
});

test('aggregateDailySentiment emits only days that have scored headlines', () => {
  const items: ScoredSentiment[] = [
    makeScored({ id: '1', date: '2026-12-14', score: 0.4 }),
    makeScored({ id: '2', date: '2026-12-14', score: -0.2 }),
    makeScored({ id: '3', date: '2026-12-16', score: 0.8 }),
  ];
  const bars = aggregateDailySentiment(items);
  assert.equal(bars.length, 2);
  assert.equal(bars[0].date, '2026-12-14');
  assert.equal(bars[0].avgScore, 0.1);
  assert.equal(bars[0].count, 2);
  assert.equal(bars[1].date, '2026-12-16');
  assert.equal(bars[1].avgScore, 0.8);
});

test('buildSectorSentimentHeatmap gates cells with < 3 scored headlines to Low coverage', () => {
  const items: ScoredSentiment[] = [
    makeScored({ id: 'e1', sector: 'Energy', score: 0.5 }),
    makeScored({ id: 'e2', sector: 'Energy', score: 0.3 }),
    makeScored({ id: 'e3', sector: 'Energy', score: 0.4 }),
    makeScored({ id: 'b1', sector: 'Banking', score: -0.6 }),
    makeScored({ id: 'b2', sector: 'Banking', score: -0.4 }),
  ];
  const heatmap = buildSectorSentimentHeatmap(['Energy', 'Banking', 'IT'], items, 3);
  const energy = heatmap.find((c) => c.sector === 'Energy')!;
  const banking = heatmap.find((c) => c.sector === 'Banking')!;
  const it = heatmap.find((c) => c.sector === 'IT')!;

  assert.equal(energy.status, 'scored');
  assert.equal(energy.tone, 'positive');
  assert.equal(energy.avgScore, 0.4);

  assert.equal(banking.status, 'low-coverage');
  assert.equal(banking.avgScore, null);
  assert.equal(banking.count, 2);

  assert.equal(it.status, 'low-coverage');
  assert.equal(it.avgScore, null);
  assert.equal(it.count, 0);
});
