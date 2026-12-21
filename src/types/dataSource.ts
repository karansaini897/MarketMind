export type DataSourceMode = 'live' | 'delayed' | 'demo';

export interface DataSourceMeta {
  source: DataSourceMode;
  asOf: string;
  isDelayed: boolean;
  reason?: string;
}

export interface DatasetInventoryItem {
  id: string;
  label: string;
  source: DataSourceMode | 'computed' | 'ai-grounded';
  description: string;
  refreshPolicy: string;
}

export interface LiveQuotePayload {
  symbol: string;
  yahooSymbol: string;
  price: number;
  previousClose: number;
  change: number;
  changePercent: number;
  volume: number;
  dayHigh: number;
  dayLow: number;
  week52High: number;
  week52Low: number;
  currency: string;
  exchange: string;
  marketState: string;
  asOf: string;
  isDelayed: boolean;
}
