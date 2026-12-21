import type { CandlePoint, TimeRange } from '../../types/market';
import type { LiveQuotePayload } from '../../types/dataSource';
import type { MarketDataProvider, ProviderHistoryResult, ProviderQuotesResult } from './types';

export class LiveMarketProvider implements MarketDataProvider {
  readonly name = 'Yahoo Finance (via Server Proxy)';

  async fetchQuotes(symbols: string[]): Promise<ProviderQuotesResult> {
    const query = encodeURIComponent(symbols.join(','));
    const res = await fetch(`/api/market/quotes?symbols=${query}`, {
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(payload.error || `Market quote proxy returned HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      source: 'live' | 'delayed';
      asOf: string;
      isDelayed: boolean;
      quotes: Record<string, LiveQuotePayload>;
      failed: string[];
    };
    return {
      meta: {
        source: data.source ?? (data.isDelayed ? 'delayed' : 'live'),
        asOf: data.asOf ?? new Date().toISOString(),
        isDelayed: Boolean(data.isDelayed),
      },
      quotes: data.quotes ?? {},
      failed: data.failed ?? [],
    };
  }

  async fetchHistory(symbol: string, range: TimeRange): Promise<ProviderHistoryResult> {
    const res = await fetch(
      `/api/market/history/${encodeURIComponent(symbol)}?range=${encodeURIComponent(range)}`,
      { signal: AbortSignal.timeout(10_000) }
    );
    if (!res.ok) {
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(payload.error || `History proxy returned HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      source: 'live' | 'delayed';
      asOf: string;
      isDelayed: boolean;
      candles: CandlePoint[];
    };
    if (!Array.isArray(data.candles) || data.candles.length < 5) {
      throw new Error(`Insufficient candle history for ${symbol}`);
    }
    return {
      meta: {
        source: data.source ?? (data.isDelayed ? 'delayed' : 'live'),
        asOf: data.asOf ?? new Date().toISOString(),
        isDelayed: Boolean(data.isDelayed),
      },
      candles: data.candles,
    };
  }
}
