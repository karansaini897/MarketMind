import test from 'node:test';
import assert from 'node:assert/strict';
import { filterValidGroundedNews } from './analystSchemas';

test('filterValidGroundedNews drops items missing or invalid URLs and blocks javascript: links', () => {
  const raw = [
    {
      title: 'RBI holds repo rate steady',
      source: 'Reuters',
      url: 'https://www.reuters.com/world/india/rbi-rate-2026',
      publishedAt: '2026-12-16',
    },
    {
      title: 'Missing url headline',
      source: 'Unknown',
      url: '',
      publishedAt: '2026-12-16',
    },
    {
      title: 'Unsafe scheme headline',
      source: 'Evil',
      url: 'javascript:alert(1)',
      publishedAt: '2026-12-16',
    },
    {
      title: 'Duplicate valid url',
      source: 'Reuters',
      url: 'https://www.reuters.com/world/india/rbi-rate-2026',
      publishedAt: '2026-12-16',
    },
  ];

  const valid = filterValidGroundedNews(raw);
  assert.equal(valid.length, 1);
  assert.equal(valid[0].url, 'https://www.reuters.com/world/india/rbi-rate-2026');
});

test('filterValidGroundedNews drops hallucinated URLs not present in citation allowlist', () => {
  const allowed = new Set(['https://economictimes.indiatimes.com/markets/nifty-update']);
  const raw = [
    {
      title: 'Grounded headline',
      source: 'Economic Times',
      url: 'https://economictimes.indiatimes.com/markets/nifty-update',
      publishedAt: '2026-12-16',
    },
    {
      title: 'Unverified invented link',
      source: 'Example',
      url: 'https://fake-news.example.com/fabricated',
      publishedAt: '2026-12-16',
    },
  ];

  const valid = filterValidGroundedNews(raw, allowed);
  assert.equal(valid.length, 1);
  assert.equal(valid[0].source, 'Economic Times');
});
