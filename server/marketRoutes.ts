import { Router, type Request, type Response } from 'express';
import { HISTORY_TTL_MS, QUOTE_TTL_MS, TTLCache } from './cache';

export interface LiveQuote {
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

export interface LiveCandle {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface SymbolFundamentals {
  symbol: string;
  trailingReturn1M: number | null;
  trailingReturn3M: number | null;
  trailingReturn6M: number | null;
  trailingReturn1Y: number | null;
  realizedVol60d: number | null;
  beta: number | null;
  maxDrawdown1Y: number | null;
  avgVolume20d: number | null;
  lastClose: number | null;
  trailingDividendYield: number | null; // percentage e.g. 1.42 means 1.42%, null if unavailable
  source: 'live' | 'delayed' | 'seed';
  asOf: string;
}

const quoteCache = new TTLCache<LiveQuote>({ maxEntries: 300 });
const historyCache = new TTLCache<{ candles: LiveCandle[]; asOf: string; isDelayed: boolean }>({
  maxEntries: 200,
});
const fundamentalsCache = new TTLCache<SymbolFundamentals>({ maxEntries: 250 });

const INDEX_YAHOO_MAP: Record<string, string> = {
  nifty50: '^NSEI',
  'nifty 50': '^NSEI',
  sensex: '^BSESN',
  banknifty: '^NSEBANK',
  'bank nifty': '^NSEBANK',
  niftyit: '^CNXIT',
  'nifty it': '^CNXIT',
  niftyauto: '^CNXAUTO',
  'nifty auto': '^CNXAUTO',
  niftypharma: '^CNXPHARMA',
  'nifty pharma': '^CNXPHARMA',
};

const VALID_SYMBOL_RE = /^[A-Z0-9^._&-]{1,22}$/;
const VALID_RANGE_MAP: Record<string, string> = {
  '1D': '5d',
  '1W': '1mo',
  '1M': '3mo',
  '3M': '6mo',
  '6M': '1y',
  '1Y': '1y',
  ALL: '2y',
  '2Y': '2y',
};

export function toYahooSymbol(raw: string): string | null {
  const cleaned = raw.trim();
  const lower = cleaned.toLowerCase();
  if (INDEX_YAHOO_MAP[lower]) return INDEX_YAHOO_MAP[lower];
  const upper = cleaned.toUpperCase();
  if (!VALID_SYMBOL_RE.test(upper)) return null;
  if (upper.startsWith('^') || upper.endsWith('.NS') || upper.endsWith('.BO')) {
    return upper;
  }
  return `${upper}.NS`;
}

async function fetchYahooChart(
  yahooSymbol: string,
  range: string,
  interval: string,
  events?: string
) {
  const url = new URL(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}`
  );
  url.searchParams.set('range', range);
  url.searchParams.set('interval', interval);
  url.searchParams.set('includePrePost', 'false');
  if (events) url.searchParams.set('events', events);

  const response = await fetch(url.toString(), {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; MarketPulseAIResearch/1.0)',
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(6500),
  });

  if (!response.ok) {
    const err = new Error(`Upstream market feed returned HTTP ${response.status}`);
    (err as Error & { status?: number }).status = response.status;
    throw err;
  }

  return (await response.json()) as {
    chart?: {
      result?: Array<{
        meta?: {
          symbol?: string;
          regularMarketPrice?: number;
          chartPreviousClose?: number;
          previousClose?: number;
          regularMarketVolume?: number;
          regularMarketDayHigh?: number;
          regularMarketDayLow?: number;
          fiftyTwoWeekHigh?: number;
          fiftyTwoWeekLow?: number;
          currency?: string;
          exchangeName?: string;
          regularMarketTime?: number;
        };
        timestamp?: number[];
        indicators?: {
          quote?: Array<{
            open?: (number | null)[];
            high?: (number | null)[];
            low?: (number | null)[];
            close?: (number | null)[];
            volume?: (number | null)[];
          }>;
        };
        events?: {
          dividends?: Record<string, { amount?: number; date?: number }>;
        };
      }>;
      error?: { code?: string; description?: string };
    };
  };
}

function parseQuote(symbol: string, yahooSymbol: string, payload: Awaited<ReturnType<typeof fetchYahooChart>>): LiveQuote {
  const result = payload.chart?.result?.[0];
  const meta = result?.meta;
  if (!meta || typeof meta.regularMarketPrice !== 'number') {
    throw new Error('Malformed quote payload from upstream feed');
  }
  const price = Number(meta.regularMarketPrice.toFixed(2));
  const prevClose = Number(
    (meta.previousClose ?? meta.chartPreviousClose ?? price).toFixed(2)
  );
  const change = Number((price - prevClose).toFixed(2));
  const changePercent = prevClose > 0 ? Number(((change / prevClose) * 100).toFixed(2)) : 0;
  const ts = meta.regularMarketTime ? new Date(meta.regularMarketTime * 1000) : new Date();
  const ageMinutes = (Date.now() - ts.getTime()) / 60000;

  return {
    symbol: symbol.toUpperCase(),
    yahooSymbol,
    price,
    previousClose: prevClose,
    change,
    changePercent,
    volume: typeof meta.regularMarketVolume === 'number' ? Math.round(meta.regularMarketVolume) : 0,
    dayHigh: Number((meta.regularMarketDayHigh ?? price).toFixed(2)),
    dayLow: Number((meta.regularMarketDayLow ?? price).toFixed(2)),
    week52High: Number((meta.fiftyTwoWeekHigh ?? price).toFixed(2)),
    week52Low: Number((meta.fiftyTwoWeekLow ?? price).toFixed(2)),
    currency: meta.currency ?? 'INR',
    exchange: meta.exchangeName ?? 'NSE',
    marketState: ageMinutes > 20 ? 'DELAYED' : 'LIVE',
    asOf: ts.toISOString(),
    isDelayed: ageMinutes > 15,
  };
}

function parseCandles(payload: Awaited<ReturnType<typeof fetchYahooChart>>): LiveCandle[] {
  const result = payload.chart?.result?.[0];
  const timestamps = result?.timestamp ?? [];
  const quote = result?.indicators?.quote?.[0];
  if (!quote || timestamps.length === 0) return [];

  const byDate = new Map<string, LiveCandle>();
  for (let i = 0; i < timestamps.length; i++) {
    const o = quote.open?.[i];
    const h = quote.high?.[i];
    const l = quote.low?.[i];
    const c = quote.close?.[i];
    const v = quote.volume?.[i] ?? 0;
    if (
      typeof o !== 'number' ||
      typeof h !== 'number' ||
      typeof l !== 'number' ||
      typeof c !== 'number' ||
      !Number.isFinite(c)
    ) {
      continue;
    }
    const dateStr = new Date(timestamps[i] * 1000).toISOString().slice(0, 10);
    byDate.set(dateStr, {
      time: dateStr,
      open: Number(o.toFixed(2)),
      high: Number(h.toFixed(2)),
      low: Number(l.toFixed(2)),
      close: Number(c.toFixed(2)),
      volume: Math.max(0, Math.round(typeof v === 'number' ? v : 0)),
    });
  }
  return Array.from(byDate.values()).sort((a, b) => a.time.localeCompare(b.time));
}

function pctReturnOverBars(candles: LiveCandle[], lookbackBars: number): number | null {
  if (candles.length < 2) return null;
  const last = candles[candles.length - 1].close;
  const idx = candles.length - 1 - lookbackBars;
  if (idx < 0 || last <= 0) return null;
  const base = candles[idx].close;
  if (!Number.isFinite(base) || base <= 0) return null;
  return Number((((last - base) / base) * 100).toFixed(2));
}

function computeFundamentals(
  symbol: string,
  candles: LiveCandle[],
  benchmarkCandles: LiveCandle[],
  dividends: Record<string, { amount?: number; date?: number }> | undefined,
  source: 'live' | 'delayed',
  asOf: string
): SymbolFundamentals {
  const lastClose = candles.length > 0 ? candles[candles.length - 1].close : null;

  // Daily returns keyed by date for aligned beta calculation
  const stockReturns = new Map<string, number>();
  const allReturns: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const prev = candles[i - 1].close;
    const curr = candles[i].close;
    if (prev > 0 && curr > 0) {
      const r = (curr - prev) / prev;
      stockReturns.set(candles[i].time, r);
      allReturns.push(r);
    }
  }

  // Realized 60d annualized volatility (%)
  let realizedVol60d: number | null = null;
  const trailing60 = allReturns.slice(-60);
  if (trailing60.length >= 15) {
    const mean = trailing60.reduce((a, b) => a + b, 0) / trailing60.length;
    const variance =
      trailing60.reduce((acc, r) => acc + (r - mean) ** 2, 0) / Math.max(1, trailing60.length - 1);
    realizedVol60d = Number((Math.sqrt(variance) * Math.sqrt(252) * 100).toFixed(2));
  }

  // Beta vs NIFTY 50 from date-aligned daily returns
  let beta: number | null = null;
  if (benchmarkCandles.length >= 25) {
    const pairs: Array<[number, number]> = [];
    for (let i = 1; i < benchmarkCandles.length; i++) {
      const bPrev = benchmarkCandles[i - 1].close;
      const bCurr = benchmarkCandles[i].close;
      const sr = stockReturns.get(benchmarkCandles[i].time);
      if (bPrev > 0 && bCurr > 0 && typeof sr === 'number') {
        pairs.push([sr, (bCurr - bPrev) / bPrev]);
      }
    }
    if (pairs.length >= 20) {
      const n = pairs.length;
      const meanS = pairs.reduce((acc, p) => acc + p[0], 0) / n;
      const meanB = pairs.reduce((acc, p) => acc + p[1], 0) / n;
      let cov = 0;
      let bVar = 0;
      for (const [sr, br] of pairs) {
        cov += (sr - meanS) * (br - meanB);
        bVar += (br - meanB) ** 2;
      }
      if (bVar > 0) {
        beta = Number((cov / bVar).toFixed(2));
      }
    }
  }

  // Max drawdown 1Y (%)
  let maxDrawdown1Y: number | null = null;
  if (candles.length >= 5) {
    let peak = candles[0].close;
    let maxDd = 0;
    for (const c of candles) {
      if (c.close > peak) peak = c.close;
      if (peak > 0) {
        const dd = ((c.close - peak) / peak) * 100;
        if (dd < maxDd) maxDd = dd;
      }
    }
    maxDrawdown1Y = Number(Math.abs(maxDd).toFixed(2));
  }

  // Trailing 20d average volume
  const volSlice = candles.slice(-20).map((c) => c.volume).filter((v) => v > 0);
  const avgVolume20d =
    volSlice.length > 0 ? Math.round(volSlice.reduce((a, b) => a + b, 0) / volSlice.length) : null;

  // Trailing 12M dividend yield = sum(dividends in last 365 days) / last close * 100
  let trailingDividendYield: number | null = null;
  if (dividends && typeof dividends === 'object' && lastClose && lastClose > 0) {
    const cutoffSec = Math.floor(Date.now() / 1000) - 365 * 24 * 60 * 60;
    let divSum = 0;
    let found = false;
    for (const entry of Object.values(dividends)) {
      if (
        entry &&
        typeof entry.amount === 'number' &&
        Number.isFinite(entry.amount) &&
        entry.amount > 0 &&
        typeof entry.date === 'number' &&
        entry.date >= cutoffSec
      ) {
        divSum += entry.amount;
        found = true;
      }
    }
    if (found) {
      trailingDividendYield = Number(((divSum / lastClose) * 100).toFixed(2));
    }
  }

  const trailingReturn1Y =
    pctReturnOverBars(candles, 252) ??
    (candles.length >= 180 ? pctReturnOverBars(candles, candles.length - 1) : null);

  return {
    symbol: symbol.toUpperCase(),
    trailingReturn1M: pctReturnOverBars(candles, 21),
    trailingReturn3M: pctReturnOverBars(candles, 63),
    trailingReturn6M: pctReturnOverBars(candles, 126),
    trailingReturn1Y,
    realizedVol60d,
    beta,
    maxDrawdown1Y,
    avgVolume20d,
    lastClose,
    trailingDividendYield,
    source,
    asOf,
  };
}

export function createMarketRouter(): Router {
  const router = Router();

  router.get('/quotes', async (req: Request, res: Response) => {
    const rawList = String(req.query.symbols ?? '').trim();
    if (!rawList) {
      res.status(400).json({ error: 'Query parameter "symbols" is required.', code: 'BAD_REQUEST' });
      return;
    }

    const requested = rawList
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 60);

    if (requested.length === 0) {
      res.status(400).json({ error: 'No valid symbols supplied.', code: 'BAD_REQUEST' });
      return;
    }

    const quotes: Record<string, LiveQuote> = {};
    const failed: string[] = [];

    // Fetch in small parallel batches to respect upstream rate limits
    const batchSize = 8;
    for (let i = 0; i < requested.length; i += batchSize) {
      const batch = requested.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async (sym) => {
          const yahoo = toYahooSymbol(sym);
          if (!yahoo) {
            failed.push(sym);
            return;
          }
          const cacheKey = `q:${yahoo}`;
          const cached = quoteCache.get(cacheKey);
          if (cached) {
            quotes[sym.toUpperCase()] = cached;
            return;
          }
          try {
            const payload = await fetchYahooChart(yahoo, '5d', '1d');
            const parsed = parseQuote(sym, yahoo, payload);
            quoteCache.set(cacheKey, parsed, QUOTE_TTL_MS);
            quotes[sym.toUpperCase()] = parsed;
          } catch {
            failed.push(sym);
          }
        })
      );
    }

    if (Object.keys(quotes).length === 0) {
      res.status(502).json({
        error: 'Live market quote feed is currently unreachable.',
        code: 'UPSTREAM_UNAVAILABLE',
      });
      return;
    }

    const anyDelayed = Object.values(quotes).some((q) => q.isDelayed);
    res.json({
      source: anyDelayed ? 'delayed' : 'live',
      asOf: new Date().toISOString(),
      isDelayed: anyDelayed,
      quotes,
      failed,
    });
  });

  router.get('/history/:symbol', async (req: Request, res: Response) => {
    const rawSym = String(req.params.symbol ?? '').trim();
    const yahoo = toYahooSymbol(rawSym);
    if (!yahoo) {
      res.status(400).json({ error: 'Invalid ticker symbol format.', code: 'INVALID_SYMBOL' });
      return;
    }

    const reqRange = String(req.query.range ?? '1Y').toUpperCase();
    const yahooRange = VALID_RANGE_MAP[reqRange] ?? '1y';
    const cacheKey = `h:${yahoo}:${yahooRange}`;
    const cached = historyCache.get(cacheKey);
    if (cached) {
      res.json({
        symbol: rawSym.toUpperCase(),
        yahooSymbol: yahoo,
        source: cached.isDelayed ? 'delayed' : 'live',
        asOf: cached.asOf,
        isDelayed: cached.isDelayed,
        cached: true,
        candles: cached.candles,
      });
      return;
    }

    try {
      const payload = await fetchYahooChart(yahoo, yahooRange, '1d');
      const candles = parseCandles(payload);
      if (candles.length < 5) {
        res.status(502).json({
          error: `Insufficient historical candles returned for ${rawSym}.`,
          code: 'INSUFFICIENT_DATA',
        });
        return;
      }
      const lastDate = candles[candles.length - 1]?.time;
      const ageDays = lastDate
        ? (Date.now() - new Date(`${lastDate}T10:00:00Z`).getTime()) / (1000 * 60 * 60 * 24)
        : 999;
      const isDelayed = ageDays > 1;
      const asOf = new Date().toISOString();
      historyCache.set(cacheKey, { candles, asOf, isDelayed }, HISTORY_TTL_MS);

      res.json({
        symbol: rawSym.toUpperCase(),
        yahooSymbol: yahoo,
        source: isDelayed ? 'delayed' : 'live',
        asOf,
        isDelayed,
        cached: false,
        candles,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upstream history fetch failed';
      res.status(502).json({
        error: msg,
        code: 'UPSTREAM_UNAVAILABLE',
      });
    }
  });

  router.get('/fundamentals', async (req: Request, res: Response) => {
    const rawList = String(req.query.symbols ?? '').trim();
    if (!rawList) {
      res.status(400).json({ error: 'Query parameter "symbols" is required.', code: 'BAD_REQUEST' });
      return;
    }

    const requested = rawList
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
      .slice(0, 60);

    if (requested.length === 0) {
      res.status(400).json({ error: 'No valid symbols supplied.', code: 'BAD_REQUEST' });
      return;
    }

    const fundamentals: Record<string, SymbolFundamentals> = {};
    const failed: string[] = [];
    const missingFromCache: string[] = [];

    for (const sym of requested) {
      const yahoo = toYahooSymbol(sym);
      if (!yahoo) {
        failed.push(sym);
        continue;
      }
      const cached = fundamentalsCache.get(`f:${yahoo}`);
      if (cached) {
        fundamentals[sym] = cached;
      } else {
        missingFromCache.push(sym);
      }
    }

    if (missingFromCache.length > 0) {
      // Load NIFTY 50 daily 1Y benchmark once for beta calculation
      let benchmarkCandles: LiveCandle[] = [];
      const benchCacheKey = 'h:^NSEI:1y';
      const cachedBench = historyCache.get(benchCacheKey);
      if (cachedBench) {
        benchmarkCandles = cachedBench.candles;
      } else {
        try {
          const benchPayload = await fetchYahooChart('^NSEI', '1y', '1d');
          benchmarkCandles = parseCandles(benchPayload);
          if (benchmarkCandles.length >= 5) {
            historyCache.set(
              benchCacheKey,
              { candles: benchmarkCandles, asOf: new Date().toISOString(), isDelayed: true },
              HISTORY_TTL_MS
            );
          }
        } catch {
          benchmarkCandles = [];
        }
      }

      const batchSize = 8;
      for (let i = 0; i < missingFromCache.length; i += batchSize) {
        const batch = missingFromCache.slice(i, i + batchSize);
        await Promise.all(
          batch.map(async (sym) => {
            const yahoo = toYahooSymbol(sym);
            if (!yahoo) {
              failed.push(sym);
              return;
            }
            try {
              const payload = await fetchYahooChart(yahoo, '1y', '1d', 'div');
              const candles = parseCandles(payload);
              if (candles.length < 15) {
                failed.push(sym);
                return;
              }
              const lastDate = candles[candles.length - 1]?.time;
              const ageDays = lastDate
                ? (Date.now() - new Date(`${lastDate}T10:00:00Z`).getTime()) / (1000 * 60 * 60 * 24)
                : 999;
              const isDelayed = ageDays > 1;
              const asOf = new Date().toISOString();
              const dividends = payload.chart?.result?.[0]?.events?.dividends;
              const computed = computeFundamentals(
                sym,
                candles,
                benchmarkCandles,
                dividends,
                isDelayed ? 'delayed' : 'live',
                asOf
              );
              fundamentalsCache.set(`f:${yahoo}`, computed, HISTORY_TTL_MS);
              historyCache.set(`h:${yahoo}:1y`, { candles, asOf, isDelayed }, HISTORY_TTL_MS);
              fundamentals[sym] = computed;
            } catch {
              failed.push(sym);
            }
          })
        );
      }
    }

    if (Object.keys(fundamentals).length === 0) {
      res.status(502).json({
        error: 'Live fundamentals feed is currently unreachable.',
        code: 'UPSTREAM_UNAVAILABLE',
      });
      return;
    }

    const anyDelayed = Object.values(fundamentals).some((f) => f.source === 'delayed');
    res.json({
      source: anyDelayed ? 'delayed' : 'live',
      asOf: new Date().toISOString(),
      ttlSeconds: HISTORY_TTL_MS / 1000,
      fundamentals,
      failed,
    });
  });

  router.get('/status', (_req: Request, res: Response) => {
    res.json({
      quoteCacheEntries: quoteCache.size(),
      historyCacheEntries: historyCache.size(),
      fundamentalsCacheEntries: fundamentalsCache.size(),
      provider: 'Yahoo Finance Chart Endpoint (NSE/BSE)',
      quoteTtlSeconds: QUOTE_TTL_MS / 1000,
      historyTtlSeconds: HISTORY_TTL_MS / 1000,
    });
  });

  return router;
}
