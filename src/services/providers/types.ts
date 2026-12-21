import type { CandlePoint, TimeRange } from '../../types/market';
import type { DataSourceMeta, LiveQuotePayload } from '../../types/dataSource';

export interface ProviderQuotesResult {
  meta: DataSourceMeta;
  quotes: Record<string, LiveQuotePayload>;
  failed: string[];
}

export interface ProviderHistoryResult {
  meta: DataSourceMeta;
  candles: CandlePoint[];
}

export interface MarketDataProvider {
  readonly name: string;
  fetchQuotes(symbols: string[]): Promise<ProviderQuotesResult>;
  fetchHistory(symbol: string, range: TimeRange): Promise<ProviderHistoryResult>;
}
