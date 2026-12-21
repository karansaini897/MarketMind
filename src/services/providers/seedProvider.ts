import { MARKET_INDICES, STOCK_CANDLES, STOCK_MAP } from '../../data/seed';
import { getOrGenerateExtraCandles } from '../../data/nifty50';
import type { CandlePoint, TimeRange } from '../../types/market';
import type { LiveQuotePayload } from '../../types/dataSource';
import type { MarketDataProvider, ProviderHistoryResult, ProviderQuotesResult } from './types';

function sliceCandles(candles: CandlePoint[], range: TimeRange): CandlePoint[] {
  const counts: Record<TimeRange, number> = {
    '1D': 22,
    '1W': 30,
    '1M': 42,
    '3M': 66,
    '6M': 130,
    '1Y': 252,
    ALL: candles.length,
  };
  return candles.slice(-(counts[range] ?? candles.length));
}

export class SeedMarketProvider implements MarketDataProvider {
  readonly name = 'Local Deterministic Seed (Fallback)';

  async fetchQuotes(symbols: string[]): Promise<ProviderQuotesResult> {
    const quotes: Record<string, LiveQuotePayload> = {};
    const failed: string[] = [];
    const asOf = '2026-12-16T10:00:00.000Z';

    for (const raw of symbols) {
      const upper = raw.toUpperCase();
      const idx = MARKET_INDICES.find(
        (i) => i.id.toLowerCase() === raw.toLowerCase() || i.symbol.toUpperCase() === upper
      );
      if (idx) {
        quotes[upper] = {
          symbol: idx.symbol,
          yahooSymbol: idx.symbol,
          price: idx.value,
          previousClose: Number((idx.value - idx.change).toFixed(2)),
          change: idx.change,
          changePercent: idx.changePercent,
          volume: 0,
          dayHigh: idx.value,
          dayLow: idx.value,
          week52High: idx.value,
          week52Low: idx.value,
          currency: 'INR',
          exchange: 'NSE',
          marketState: 'SIMULATED',
          asOf,
          isDelayed: true,
        };
        continue;
      }

      const stk = STOCK_MAP[upper];
      if (stk) {
        quotes[upper] = {
          symbol: stk.symbol,
          yahooSymbol: `${stk.symbol}.NS`,
          price: stk.price,
          previousClose: stk.previousClose,
          change: stk.change,
          changePercent: stk.changePercent,
          volume: stk.volume,
          dayHigh: stk.price,
          dayLow: stk.previousClose,
          week52High: stk.week52High,
          week52Low: stk.week52Low,
          currency: 'INR',
          exchange: 'NSE',
          marketState: 'SIMULATED',
          asOf,
          isDelayed: true,
        };
      } else {
        failed.push(raw);
      }
    }

    return {
      meta: {
        source: 'demo',
        asOf,
        isDelayed: true,
        reason: 'Using deterministic fallback seed dataset.',
      },
      quotes,
      failed,
    };
  }

  async fetchHistory(symbol: string, range: TimeRange): Promise<ProviderHistoryResult> {
    const upper = symbol.toUpperCase();
    const idx = MARKET_INDICES.find(
      (i) => i.id.toLowerCase() === symbol.toLowerCase() || i.symbol.toUpperCase() === upper
    );
    const candles =
      idx?.candles ??
      STOCK_CANDLES[upper] ??
      getOrGenerateExtraCandles(upper === 'ULTRACEMCO' ? 'ULTRATECHCO' : upper);

    return {
      meta: {
        source: 'demo',
        asOf: '2026-12-16T10:00:00.000Z',
        isDelayed: true,
        reason: 'Using deterministic fallback seed history.',
      },
      candles: sliceCandles(candles, range),
    };
  }
}

export async function fetchWithProviderFallback<T>(
  primary: () => Promise<T>,
  fallback: (reason: string) => Promise<T>
): Promise<{ result: T; fellBack: boolean; reason?: string }> {
  try {
    const result = await primary();
    return { result, fellBack: false };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Primary provider unavailable';
    const result = await fallback(reason);
    return { result, fellBack: true, reason };
  }
}
