import crypto from 'node:crypto';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  createdAt: number;
}

export class TTLCache<T = unknown> {
  private readonly store = new Map<string, CacheEntry<T>>();
  private readonly maxEntries: number;
  private readonly nowFn: () => number;

  constructor(options?: { maxEntries?: number; nowFn?: () => number }) {
    this.maxEntries = options?.maxEntries ?? 500;
    this.nowFn = options?.nowFn ?? (() => Date.now());
  }

  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (this.nowFn() >= entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: T, ttlMs: number): void {
    if (ttlMs <= 0) return;
    if (this.store.size >= this.maxEntries && !this.store.has(key)) {
      this.prune();
      if (this.store.size >= this.maxEntries) {
        const oldestKey = this.store.keys().next().value;
        if (oldestKey !== undefined) {
          this.store.delete(oldestKey);
        }
      }
    }
    const now = this.nowFn();
    this.store.set(key, {
      value,
      createdAt: now,
      expiresAt: now + ttlMs,
    });
  }

  has(key: string): boolean {
    return this.get(key) !== undefined;
  }

  prune(): number {
    const now = this.nowFn();
    let removed = 0;
    for (const [k, entry] of this.store.entries()) {
      if (now >= entry.expiresAt) {
        this.store.delete(k);
        removed += 1;
      }
    }
    return removed;
  }

  size(): number {
    this.prune();
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }
}

export function hashCacheKey(namespace: string, payload: unknown): string {
  const serialized = JSON.stringify(payload ?? {});
  const digest = crypto.createHash('sha256').update(serialized).digest('hex').slice(0, 24);
  return `${namespace}:${digest}`;
}

export const QUOTE_TTL_MS = 60 * 1000; // 60 seconds
export const HISTORY_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const GEMINI_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const NEWS_TTL_MS = 5 * 60 * 1000; // 5 minutes
