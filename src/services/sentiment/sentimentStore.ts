import type { HeadlineInput, ScoredSentiment } from './types';

export const SENTIMENT_STORE_KEY = 'marketmind_sentiment_store_v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function hashHeadline(headline: string): string {
  const norm = headline.trim().toLowerCase().replace(/\s+/g, ' ');
  let hash = 2166136261;
  for (let i = 0; i < norm.length; i++) {
    hash ^= norm.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function normalizeDateKey(raw: string): string {
  const isoMatch = raw.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const parsed = Date.parse(raw);
  if (Number.isFinite(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return raw.trim().slice(0, 10);
}

/**
 * Cache key scoped by symbol + calendar date + headline hash so the same
 * headline for a symbol/date is never re-scored unnecessarily.
 */
export function buildSentimentCacheKey(symbol: string, date: string, headline: string): string {
  return `${symbol.trim().toUpperCase()}::${normalizeDateKey(date)}::${hashHeadline(headline)}`;
}

export type SentimentStoreMap = Record<string, ScoredSentiment>;

export function loadSentimentStore(storage: StorageLike | null = getDefaultStorage()): SentimentStoreMap {
  if (!storage) return {};
  try {
    const raw = storage.getItem(SENTIMENT_STORE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as SentimentStoreMap;
  } catch {
    return {};
  }
}

export function saveSentimentStore(
  map: SentimentStoreMap,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    // Keep cache bounded to 1000 most recently scored entries
    const entries = Object.entries(map);
    const bounded =
      entries.length > 1000
        ? Object.fromEntries(
            entries
              .sort((a, b) => Date.parse(b[1].scoredAt) - Date.parse(a[1].scoredAt))
              .slice(0, 1000)
          )
        : map;
    storage.setItem(SENTIMENT_STORE_KEY, JSON.stringify(bounded));
  } catch {
    // ignore quota errors
  }
}

export function getCachedSentiment(
  symbol: string,
  date: string,
  headline: string,
  storage: StorageLike | null = getDefaultStorage()
): ScoredSentiment | null {
  const store = loadSentimentStore(storage);
  const key = buildSentimentCacheKey(symbol, date, headline);
  return store[key] ?? null;
}

export function upsertSentiments(
  items: ScoredSentiment[],
  storage: StorageLike | null = getDefaultStorage()
): SentimentStoreMap {
  const store = loadSentimentStore(storage);
  for (const item of items) {
    const normalizedDate = normalizeDateKey(item.date);
    const key = buildSentimentCacheKey(item.symbol, normalizedDate, item.headline);
    store[key] = {
      ...item,
      symbol: item.symbol.trim().toUpperCase(),
      date: normalizedDate,
      score: Number(Math.max(-1, Math.min(1, item.score)).toFixed(2)),
    };
  }
  saveSentimentStore(store, storage);
  return store;
}

export function partitionCachedHeadlines(
  headlines: HeadlineInput[],
  storage: StorageLike | null = getDefaultStorage()
): { cached: ScoredSentiment[]; uncached: HeadlineInput[] } {
  const store = loadSentimentStore(storage);
  const cached: ScoredSentiment[] = [];
  const uncached: HeadlineInput[] = [];
  const seenKeys = new Set<string>();

  for (const h of headlines) {
    const key = buildSentimentCacheKey(h.symbol, h.date, h.headline);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    const hit = store[key];
    if (hit) {
      cached.push(hit);
    } else {
      uncached.push({ ...h, date: normalizeDateKey(h.date) });
    }
  }
  return { cached, uncached };
}

export function getSentimentsForSymbol(
  symbol: string,
  storage: StorageLike | null = getDefaultStorage()
): ScoredSentiment[] {
  const normSym = symbol.trim().toUpperCase();
  return Object.values(loadSentimentStore(storage)).filter(
    (item) => item.symbol.toUpperCase() === normSym
  );
}

export function getAllCachedSentiments(
  storage: StorageLike | null = getDefaultStorage()
): ScoredSentiment[] {
  return Object.values(loadSentimentStore(storage));
}

export interface DailySentimentBar {
  date: string;
  avgScore: number;
  count: number;
  items: ScoredSentiment[];
}

/**
 * Aggregates ONLY days that have at least one scored headline.
 */
export function aggregateDailySentiment(items: ScoredSentiment[]): DailySentimentBar[] {
  const byDate = new Map<string, ScoredSentiment[]>();
  for (const item of items) {
    const dateKey = normalizeDateKey(item.date);
    const bucket = byDate.get(dateKey) ?? [];
    bucket.push(item);
    byDate.set(dateKey, bucket);
  }
  return Array.from(byDate.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, bucket]) => {
      const avg = bucket.reduce((sum, x) => sum + x.score, 0) / bucket.length;
      return {
        date,
        avgScore: Number(avg.toFixed(2)),
        count: bucket.length,
        items: bucket,
      };
    });
}

export interface SectorSentimentCell {
  sector: string;
  count: number;
  avgScore: number | null;
  status: 'scored' | 'low-coverage';
  tone: 'positive' | 'neutral' | 'negative' | 'low-coverage';
}

/**
 * Computes sector sentiment heatmap cells strictly from scored headlines.
 * Cells with fewer than `minCoverage` (default 3) scored headlines report
 * `status: 'low-coverage'` with `avgScore: null` so the UI displays "Low coverage"
 * instead of a misleading color.
 */
export function buildSectorSentimentHeatmap(
  sectorNames: string[],
  scoredItems: ScoredSentiment[],
  minCoverage = 3
): SectorSentimentCell[] {
  const bySector = new Map<string, ScoredSentiment[]>();
  for (const name of sectorNames) {
    bySector.set(name, []);
  }
  for (const item of scoredItems) {
    const sec = item.sector?.trim();
    if (!sec) continue;
    const match = sectorNames.find((n) => n.toLowerCase() === sec.toLowerCase()) ?? sec;
    const list = bySector.get(match) ?? [];
    list.push(item);
    bySector.set(match, list);
  }

  return sectorNames.map((sector) => {
    const bucket = bySector.get(sector) ?? [];
    if (bucket.length < minCoverage) {
      return {
        sector,
        count: bucket.length,
        avgScore: null,
        status: 'low-coverage' as const,
        tone: 'low-coverage' as const,
      };
    }
    const avg = Number(
      (bucket.reduce((sum, x) => sum + x.score, 0) / bucket.length).toFixed(2)
    );
    const tone: SectorSentimentCell['tone'] =
      avg > 0.15 ? 'positive' : avg < -0.15 ? 'negative' : 'neutral';
    return {
      sector,
      count: bucket.length,
      avgScore: avg,
      status: 'scored' as const,
      tone,
    };
  });
}
