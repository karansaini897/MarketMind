import { TTLCache } from './cache';
import { STOCKS_LIST } from '../src/data/seed';
import { buildExtraStockSummaries } from '../src/data/nifty50';

export interface ServerResolvedPrice {
  symbol: string;
  price: number;
  source: 'live' | 'delayed' | 'demo';
  asOf: string;
}

const priceCache = new TTLCache<ServerResolvedPrice>({ maxEntries: 200 });

const INDEX_MAP: Record<string, string> = {
  NIFTY50: '^NSEI',
  'NIFTY 50': '^NSEI',
  SENSEX: '^BSESN',
  BANKNIFTY: '^NSEBANK',
  'BANK NIFTY': '^NSEBANK',
  NIFTYIT: '^CNXIT',
};

const SEED_PRICE_MAP = new Map<string, number>();
for (const s of [...STOCKS_LIST, ...buildExtraStockSummaries()]) {
  if (typeof s.price === 'number' && s.price > 0) {
    SEED_PRICE_MAP.set(s.symbol.toUpperCase(), s.price);
  }
}

function toYahooTicker(symbol: string): string {
  const upper = symbol.toUpperCase();
  if (INDEX_MAP[upper]) return INDEX_MAP[upper];
  if (upper.startsWith('^') || upper.endsWith('.NS') || upper.endsWith('.BO')) return upper;
  return `${upper}.NS`;
}

/**
 * Resolves a stock's entry price strictly on the server.
 * Never trusts a client-submitted price.
 */
export async function resolveServerPrice(rawSymbol: string): Promise<ServerResolvedPrice | null> {
  const symbol = rawSymbol.trim().toUpperCase();
  if (!/^[A-Z0-9^._&-]{1,22}$/.test(symbol)) return null;

  const cached = priceCache.get(symbol);
  if (cached) return cached;

  const yahooTicker = toYahooTicker(symbol);
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooTicker)}?interval=1d&range=1d`;
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MarketPulseAI/1.0)' },
      signal: AbortSignal.timeout(5_000),
    });
    if (resp.ok) {
      const json = (await resp.json()) as {
        chart?: { result?: Array<{ meta?: { regularMarketPrice?: number; marketState?: string } }> };
      };
      const meta = json?.chart?.result?.[0]?.meta;
      const price = meta?.regularMarketPrice;
      if (typeof price === 'number' && Number.isFinite(price) && price > 0) {
        const result: ServerResolvedPrice = {
          symbol,
          price: Number(price.toFixed(2)),
          source: meta?.marketState === 'REGULAR' ? 'live' : 'delayed',
          asOf: new Date().toISOString(),
        };
        priceCache.set(symbol, result, 60_000);
        return result;
      }
    }
  } catch {
    // Fall back to deterministic seed price below.
  }

  const seedPrice = SEED_PRICE_MAP.get(symbol);
  if (typeof seedPrice === 'number' && seedPrice > 0) {
    const fallback: ServerResolvedPrice = {
      symbol,
      price: Number(seedPrice.toFixed(2)),
      source: 'demo',
      asOf: new Date().toISOString(),
    };
    priceCache.set(symbol, fallback, 30_000);
    return fallback;
  }

  return null;
}
