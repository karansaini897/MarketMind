import { z } from 'zod';
import type { CandlePoint, ConfidenceTier, Direction, PredictionHorizon } from '../types/market';
import type { LedgerEntry } from './ledger';

export const PAPER_SCHEMA_VERSION = 1;
export const PAPER_STORAGE_KEY = 'marketmind_paper_account_v1';
export const DEFAULT_STARTING_BALANCE = 1_000_000; // 10,00,000 INR

export type PaperSide = 'BUY' | 'SELL';
export type PaperQuoteSource = 'live' | 'delayed' | 'seed';

export const PaperSettingsSchema = z.object({
  startingBalance: z.number().finite().positive().max(1_000_000_000),
  brokeragePct: z.number().finite().min(0).max(5),
  slippagePct: z.number().finite().min(0).max(5),
  maxPositionPct: z.number().finite().min(1).max(100),
  allowShorting: z.boolean(),
});

export const LinkedForecastSchema = z.object({
  direction: z.enum(['Bullish', 'Bearish', 'Neutral']),
  probUp: z.number().finite().min(0).max(1),
  confidence: z.enum(['Low', 'Moderate', 'High']),
  statedConfidencePct: z.number().finite().min(50).max(99),
  horizon: z.enum(['1D', '1W', '1M', '3M']),
  rangeLow: z.number().finite().min(0),
  rangeHigh: z.number().finite().min(0),
  modelId: z.string().min(1),
  modelLabel: z.string().min(1),
  source: z.enum(['ml', 'ml-stale', 'baseline']),
  ledgerEntryId: z.string().min(1),
  ledgerHash: z.string().min(1),
});

export const PaperOrderSchema = z.object({
  id: z.string().min(1),
  symbol: z.string().min(1),
  side: z.enum(['BUY', 'SELL']),
  quantity: z.number().int().positive(),
  spotPrice: z.number().finite().positive(),
  fillPrice: z.number().finite().positive(),
  grossValue: z.number().finite().positive(),
  brokerageFee: z.number().finite().min(0),
  slippageCost: z.number().finite().min(0),
  totalFees: z.number().finite().min(0),
  cashDelta: z.number().finite(),
  source: z.enum(['live', 'delayed', 'seed']),
  timestamp: z.string().refine((s) => Number.isFinite(Date.parse(s)), {
    message: 'timestamp must be a valid ISO string',
  }),
  linkedForecast: LinkedForecastSchema.nullable().optional(),
});

export const PaperAccountStateSchema = z.object({
  schemaVersion: z.literal(PAPER_SCHEMA_VERSION),
  createdAt: z.string().refine((s) => Number.isFinite(Date.parse(s)), {
    message: 'createdAt must be a valid ISO string',
  }),
  settings: PaperSettingsSchema,
  cash: z.number().finite(),
  orders: z.array(PaperOrderSchema),
});

export type PaperSettings = z.infer<typeof PaperSettingsSchema>;
export type LinkedForecast = z.infer<typeof LinkedForecastSchema>;
export type PaperOrder = z.infer<typeof PaperOrderSchema>;
export type PaperAccountState = z.infer<typeof PaperAccountStateSchema>;

export const DEFAULT_PAPER_SETTINGS: PaperSettings = {
  startingBalance: DEFAULT_STARTING_BALANCE,
  brokeragePct: 0.03,
  slippagePct: 0.05,
  maxPositionPct: 25,
  allowShorting: false,
};

export interface FillMetrics {
  fillPrice: number;
  grossValue: number;
  brokerageFee: number;
  slippageCost: number;
  totalFees: number;
  cashDelta: number;
}

export interface PaperPosition {
  symbol: string;
  quantity: number; // negative only if shorting was enabled
  avgEntryPrice: number;
  entryFeesRemaining: number;
  costBasis: number;
  markPrice: number;
  marketValue: number; // signed (negative if short)
  unrealizedPnl: number;
  unrealizedPnlPct: number;
}

export interface ClosedPaperTrade {
  orderId: string;
  symbol: string;
  closedQuantity: number;
  sideClosed: 'LONG' | 'SHORT';
  avgEntryPrice: number;
  exitPrice: number;
  pnl: number;
  returnPct: number;
  closedAt: string;
}

export interface EquityPoint {
  date: string;
  equity: number;
  benchmark: number;
}

export interface SectorExposureRow {
  sector: string;
  marketValue: number;
  weightPct: number;
}

export interface PaperAnalytics {
  equity: number;
  cash: number;
  investedValue: number;
  grossExposure: number;
  realizedPnl: number;
  unrealizedPnl: number;
  totalPnl: number;
  totalPnlPct: number;
  totalFees: number;
  winRatePct: number | null;
  avgWin: number | null;
  avgLoss: number | null;
  winsCount: number;
  lossesCount: number;
  closedCount: number;
  maxDrawdownPct: number;
  peakDate: string | null;
  troughDate: string | null;
  tradesPerWeek: number;
  sectorExposure: SectorExposureRow[];
  equityCurve: EquityPoint[];
  positions: PaperPosition[];
  closedTrades: ClosedPaperTrade[];
}

export interface ScorecardGroupRow {
  label: string;
  totalLinked: number;
  maturedCount: number;
  hitCount: number;
  missCount: number;
  hitRatePct: number | null;
}

export interface ModelScorecard {
  totalLinked: number;
  maturedCount: number;
  pendingCount: number;
  hitCount: number;
  hitRatePct: number | null;
  hasEnoughSamples: boolean;
  sampleNote: string;
  byModel: ScorecardGroupRow[];
  byConfidence: ScorecardGroupRow[];
}

export interface PaperValidationResult {
  valid: boolean;
  errors: string[];
  preview: FillMetrics | null;
  projectedPositionPct: number | null;
  projectedEquity: number | null;
}

function round2(n: number): number {
  return Number(n.toFixed(2));
}

export function createInitialPaperState(
  startingBalance: number = DEFAULT_STARTING_BALANCE,
  nowIso: string = new Date().toISOString()
): PaperAccountState {
  const safeBalance =
    Number.isFinite(startingBalance) && startingBalance > 0
      ? round2(startingBalance)
      : DEFAULT_STARTING_BALANCE;
  return {
    schemaVersion: PAPER_SCHEMA_VERSION,
    createdAt: nowIso,
    settings: {
      ...DEFAULT_PAPER_SETTINGS,
      startingBalance: safeBalance,
    },
    cash: safeBalance,
    orders: [],
  };
}

export function parsePaperStateJson(
  raw: string
): { ok: true; state: PaperAccountState } | { ok: false; error: string } {
  try {
    const json: unknown = JSON.parse(raw);
    const parsed = PaperAccountStateSchema.safeParse(json);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const path = issue?.path?.join('.') || 'root';
      return {
        ok: false,
        error: `Invalid paper account JSON at "${path}": ${issue?.message ?? 'schema mismatch'}`,
      };
    }
    return { ok: true, state: parsed.data };
  } catch {
    return { ok: false, error: 'Could not parse JSON file. Check formatting and try again.' };
  }
}

export function serializePaperState(state: PaperAccountState): string {
  return JSON.stringify(state, null, 2);
}

export function computeFillMetrics(input: {
  side: PaperSide;
  spotPrice: number;
  quantity: number;
  brokeragePct: number;
  slippagePct: number;
}): FillMetrics {
  const slipRate = Math.max(0, input.slippagePct) / 100;
  const brokRate = Math.max(0, input.brokeragePct) / 100;
  const qty = Math.max(0, input.quantity);
  const spot = Math.max(0, input.spotPrice);

  const fillPrice = round2(
    input.side === 'BUY' ? spot * (1 + slipRate) : spot * (1 - slipRate)
  );
  const grossValue = round2(fillPrice * qty);
  const brokerageFee = round2(grossValue * brokRate);
  const slippageCost = round2(Math.abs(fillPrice - spot) * qty);
  const totalFees = round2(brokerageFee + slippageCost);
  const cashDelta = round2(
    input.side === 'BUY' ? -(grossValue + brokerageFee) : grossValue - brokerageFee
  );

  return {
    fillPrice,
    grossValue,
    brokerageFee,
    slippageCost,
    totalFees,
    cashDelta,
  };
}

export function derivePositions(
  orders: PaperOrder[],
  latestPrices: Record<string, number>
): {
  positions: PaperPosition[];
  realizedPnl: number;
  closedTrades: ClosedPaperTrade[];
  totalFees: number;
} {
  interface InternalPos {
    symbol: string;
    quantity: number;
    avgEntryPrice: number;
    entryFeesRemaining: number;
  }

  const ordered = [...orders].sort(
    (a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp)
  );
  const book = new Map<string, InternalPos>();
  const closedTrades: ClosedPaperTrade[] = [];
  let realizedPnl = 0;
  let totalFees = 0;

  for (const order of ordered) {
    const sym = order.symbol.toUpperCase();
    totalFees += order.totalFees;
    const signedQty = order.side === 'BUY' ? order.quantity : -order.quantity;
    const existing = book.get(sym) ?? {
      symbol: sym,
      quantity: 0,
      avgEntryPrice: 0,
      entryFeesRemaining: 0,
    };

    if (existing.quantity === 0 || Math.sign(existing.quantity) === Math.sign(signedQty)) {
      const prevAbs = Math.abs(existing.quantity);
      const nextAbs = prevAbs + order.quantity;
      const newAvg =
        nextAbs > 0
          ? (existing.avgEntryPrice * prevAbs + order.fillPrice * order.quantity) / nextAbs
          : 0;
      book.set(sym, {
        symbol: sym,
        quantity: existing.quantity + signedQty,
        avgEntryPrice: newAvg,
        entryFeesRemaining: existing.entryFeesRemaining + order.brokerageFee,
      });
    } else {
      const existingAbs = Math.abs(existing.quantity);
      const closeQty = Math.min(existingAbs, order.quantity);
      const remainingOpenQty = order.quantity - closeQty;
      const isClosingLong = existing.quantity > 0;
      const proRatedEntryFee =
        existingAbs > 0 ? existing.entryFeesRemaining * (closeQty / existingAbs) : 0;
      const proRatedExitFee =
        order.quantity > 0 ? order.brokerageFee * (closeQty / order.quantity) : 0;
      const grossPnl = isClosingLong
        ? (order.fillPrice - existing.avgEntryPrice) * closeQty
        : (existing.avgEntryPrice - order.fillPrice) * closeQty;
      const netPnl = grossPnl - proRatedEntryFee - proRatedExitFee;
      const basisClosed = existing.avgEntryPrice * closeQty;
      const returnPct = basisClosed > 0 ? (netPnl / basisClosed) * 100 : 0;

      realizedPnl += netPnl;
      closedTrades.push({
        orderId: order.id,
        symbol: sym,
        closedQuantity: closeQty,
        sideClosed: isClosingLong ? 'LONG' : 'SHORT',
        avgEntryPrice: round2(existing.avgEntryPrice),
        exitPrice: order.fillPrice,
        pnl: round2(netPnl),
        returnPct: round2(returnPct),
        closedAt: order.timestamp,
      });

      const leftExisting = existingAbs - closeQty;
      if (leftExisting > 0) {
        book.set(sym, {
          symbol: sym,
          quantity: isClosingLong ? leftExisting : -leftExisting,
          avgEntryPrice: existing.avgEntryPrice,
          entryFeesRemaining: Math.max(0, existing.entryFeesRemaining - proRatedEntryFee),
        });
      } else if (remainingOpenQty > 0) {
        const remainingExitFee = Math.max(0, order.brokerageFee - proRatedExitFee);
        book.set(sym, {
          symbol: sym,
          quantity: Math.sign(signedQty) * remainingOpenQty,
          avgEntryPrice: order.fillPrice,
          entryFeesRemaining: remainingExitFee,
        });
      } else {
        book.delete(sym);
      }
    }
  }

  const positions: PaperPosition[] = [];
  for (const pos of book.values()) {
    if (pos.quantity === 0) continue;
    const fallback = pos.avgEntryPrice;
    const mark = latestPrices[pos.symbol] ?? fallback;
    const marketValue = pos.quantity * mark;
    const costBasis = Math.abs(pos.quantity) * pos.avgEntryPrice;
    const unrealizedPnl =
      pos.quantity > 0
        ? (mark - pos.avgEntryPrice) * pos.quantity
        : (pos.avgEntryPrice - mark) * Math.abs(pos.quantity);
    const unrealizedPnlPct = costBasis > 0 ? (unrealizedPnl / costBasis) * 100 : 0;

    positions.push({
      symbol: pos.symbol,
      quantity: pos.quantity,
      avgEntryPrice: round2(pos.avgEntryPrice),
      entryFeesRemaining: round2(pos.entryFeesRemaining),
      costBasis: round2(costBasis),
      markPrice: round2(mark),
      marketValue: round2(marketValue),
      unrealizedPnl: round2(unrealizedPnl),
      unrealizedPnlPct: round2(unrealizedPnlPct),
    });
  }

  positions.sort((a, b) => Math.abs(b.marketValue) - Math.abs(a.marketValue));

  return {
    positions,
    realizedPnl: round2(realizedPnl),
    closedTrades,
    totalFees: round2(totalFees),
  };
}

export function validatePaperOrder(input: {
  state: PaperAccountState;
  symbol: string;
  side: PaperSide;
  quantity: number;
  spotPrice: number;
  latestPrices: Record<string, number>;
}): PaperValidationResult {
  const { state, side, quantity, spotPrice, latestPrices } = input;
  const symbol = input.symbol.trim().toUpperCase();
  const errors: string[] = [];

  if (!symbol) {
    errors.push('Select a valid stock symbol.');
  }
  if (!Number.isFinite(quantity) || quantity <= 0) {
    errors.push('Quantity must be a positive whole number.');
  } else if (!Number.isInteger(quantity)) {
    errors.push('Quantity must be a whole number of shares.');
  }
  if (!Number.isFinite(spotPrice) || spotPrice <= 0) {
    errors.push('Latest price is unavailable for this symbol.');
  }

  if (errors.length > 0) {
    return {
      valid: false,
      errors,
      preview: null,
      projectedPositionPct: null,
      projectedEquity: null,
    };
  }

  const preview = computeFillMetrics({
    side,
    spotPrice,
    quantity,
    brokeragePct: state.settings.brokeragePct,
    slippagePct: state.settings.slippagePct,
  });

  const { positions } = derivePositions(state.orders, {
    ...latestPrices,
    [symbol]: spotPrice,
  });
  const currentPos = positions.find((p) => p.symbol === symbol);
  const currentQty = currentPos?.quantity ?? 0;
  const currentTotalMarketValue = positions.reduce((acc, p) => acc + p.marketValue, 0);
  const currentEquity = state.cash + currentTotalMarketValue;

  const signedDelta = side === 'BUY' ? quantity : -quantity;
  const postQty = currentQty + signedDelta;
  const postCash = state.cash + preview.cashDelta;
  const postTotalMarketValue = currentTotalMarketValue + signedDelta * spotPrice;
  const postEquity = round2(postCash + postTotalMarketValue);
  const postPositionValue = Math.abs(postQty) * spotPrice;
  const projectedPositionPct =
    postEquity > 0 ? round2((postPositionValue / postEquity) * 100) : null;

  if (side === 'BUY') {
    const cashNeeded = round2(preview.grossValue + preview.brokerageFee);
    if (cashNeeded > state.cash + 0.005) {
      errors.push(
        `Insufficient cash: need ₹${cashNeeded.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}, available ₹${Math.max(0, state.cash).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}.`
      );
    }

    if (
      postQty > 0 &&
      projectedPositionPct !== null &&
      projectedPositionPct > state.settings.maxPositionPct + 0.005
    ) {
      const maxAllowedValue = Math.max(
        0,
        (state.settings.maxPositionPct / 100) * Math.max(0, currentEquity)
      );
      const maxShares = Math.max(0, Math.floor(maxAllowedValue / spotPrice) - Math.max(0, currentQty));
      errors.push(
        `Oversize position: ${symbol} would reach ${projectedPositionPct.toFixed(1)}% of equity (limit ${state.settings.maxPositionPct}%, add up to ${maxShares} sh).`
      );
    }
  } else {
    if (!state.settings.allowShorting && quantity > Math.max(0, currentQty)) {
      errors.push(
        `Insufficient holdings: you hold ${Math.max(0, currentQty)} ${symbol} and shorting is disabled.`
      );
    } else if (
      state.settings.allowShorting &&
      postQty < 0 &&
      projectedPositionPct !== null &&
      projectedPositionPct > state.settings.maxPositionPct + 0.005
    ) {
      errors.push(
        `Short position limit exceeded: ${symbol} would reach ${projectedPositionPct.toFixed(1)}% of equity (limit ${state.settings.maxPositionPct}%).`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    preview,
    projectedPositionPct,
    projectedEquity: postEquity,
  };
}

export function executePaperOrder(
  state: PaperAccountState,
  input: {
    symbol: string;
    side: PaperSide;
    quantity: number;
    spotPrice: number;
    source: PaperQuoteSource;
    latestPrices: Record<string, number>;
    linkedForecast?: LinkedForecast | null;
    timestamp?: string;
    id?: string;
  }
):
  | { ok: true; state: PaperAccountState; order: PaperOrder }
  | { ok: false; errors: string[] } {
  const symbol = input.symbol.trim().toUpperCase();
  const validation = validatePaperOrder({
    state,
    symbol,
    side: input.side,
    quantity: input.quantity,
    spotPrice: input.spotPrice,
    latestPrices: input.latestPrices,
  });

  if (!validation.valid || !validation.preview) {
    return { ok: false, errors: validation.errors };
  }

  const timestamp = input.timestamp ?? new Date().toISOString();
  const id =
    input.id ?? `ord-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const order: PaperOrder = {
    id,
    symbol,
    side: input.side,
    quantity: input.quantity,
    spotPrice: round2(input.spotPrice),
    fillPrice: validation.preview.fillPrice,
    grossValue: validation.preview.grossValue,
    brokerageFee: validation.preview.brokerageFee,
    slippageCost: validation.preview.slippageCost,
    totalFees: validation.preview.totalFees,
    cashDelta: validation.preview.cashDelta,
    source: input.source,
    timestamp,
    linkedForecast: input.linkedForecast ?? null,
  };

  const nextState: PaperAccountState = {
    ...state,
    cash: round2(state.cash + order.cashDelta),
    orders: [order, ...state.orders],
  };

  return { ok: true, state: nextState, order };
}

export function computeMaxDrawdown(
  series: Array<{ date: string; equity: number }>
): { maxDrawdownPct: number; peakDate: string | null; troughDate: string | null } {
  if (series.length < 2) {
    return { maxDrawdownPct: 0, peakDate: null, troughDate: null };
  }
  let peakVal = series[0].equity;
  let peakDate = series[0].date;
  let maxDd = 0;
  let ddPeakDate: string | null = null;
  let ddTroughDate: string | null = null;

  for (const pt of series) {
    if (pt.equity > peakVal) {
      peakVal = pt.equity;
      peakDate = pt.date;
    }
    if (peakVal > 0) {
      const dd = ((peakVal - pt.equity) / peakVal) * 100;
      if (dd > maxDd) {
        maxDd = dd;
        ddPeakDate = peakDate;
        ddTroughDate = pt.date;
      }
    }
  }

  return {
    maxDrawdownPct: round2(maxDd),
    peakDate: ddPeakDate,
    troughDate: ddTroughDate,
  };
}

function getCloseOnOrBefore(
  candles: CandlePoint[],
  dateStr: string,
  fallback: number
): number {
  if (!candles || candles.length === 0) return fallback;
  let chosen = fallback;
  for (let i = 0; i < candles.length; i++) {
    if (candles[i].time <= dateStr) {
      chosen = candles[i].close;
    } else {
      break;
    }
  }
  return chosen > 0 ? chosen : fallback;
}

export function computePaperAnalytics(input: {
  state: PaperAccountState;
  latestPrices: Record<string, number>;
  getSector: (symbol: string) => string;
  getCandles: (symbol: string) => CandlePoint[];
  niftyCandles: CandlePoint[];
  nowIso?: string;
}): PaperAnalytics {
  const { state, latestPrices, getSector, getCandles, niftyCandles } = input;
  const nowIso = input.nowIso ?? new Date().toISOString();
  const { positions, realizedPnl, closedTrades, totalFees } = derivePositions(
    state.orders,
    latestPrices
  );

  const investedValue = round2(positions.reduce((acc, p) => acc + p.marketValue, 0));
  const grossExposure = round2(positions.reduce((acc, p) => acc + Math.abs(p.marketValue), 0));
  const unrealizedPnl = round2(positions.reduce((acc, p) => acc + p.unrealizedPnl, 0));
  const equity = round2(state.cash + investedValue);
  const totalPnl = round2(equity - state.settings.startingBalance);
  const totalPnlPct =
    state.settings.startingBalance > 0
      ? round2((totalPnl / state.settings.startingBalance) * 100)
      : 0;

  const wins = closedTrades.filter((t) => t.pnl > 0);
  const losses = closedTrades.filter((t) => t.pnl < 0);
  const closedCount = closedTrades.length;
  const winRatePct =
    closedCount > 0 ? round2((wins.length / closedCount) * 100) : null;
  const avgWin =
    wins.length > 0
      ? round2(wins.reduce((acc, t) => acc + t.pnl, 0) / wins.length)
      : null;
  const avgLoss =
    losses.length > 0
      ? round2(losses.reduce((acc, t) => acc + t.pnl, 0) / losses.length)
      : null;

  // Sector exposure (absolute market value share of total equity)
  const sectorMap = new Map<string, number>();
  for (const pos of positions) {
    const sector = getSector(pos.symbol);
    sectorMap.set(sector, (sectorMap.get(sector) ?? 0) + Math.abs(pos.marketValue));
  }
  const sectorExposure: SectorExposureRow[] = Array.from(sectorMap.entries())
    .map(([sector, marketValue]) => ({
      sector,
      marketValue: round2(marketValue),
      weightPct: equity > 0 ? round2((marketValue / equity) * 100) : 0,
    }))
    .sort((a, b) => b.marketValue - a.marketValue);

  // Trades per week
  const ordered = [...state.orders].sort(
    (a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp)
  );
  let tradesPerWeek = 0;
  if (ordered.length > 0) {
    const firstMs = Math.min(Date.parse(state.createdAt), Date.parse(ordered[0].timestamp));
    const endMs = Math.max(Date.parse(nowIso), Date.parse(ordered[ordered.length - 1].timestamp));
    const spanWeeks = Math.max(1, (endMs - firstMs) / (7 * 86_400_000));
    tradesPerWeek = round2(ordered.length / spanWeeks);
  }

  // Equity curve vs NIFTY 50 buy-and-hold starting on the same day
  const startDate = (
    ordered[0]?.timestamp ?? state.createdAt
  ).slice(0, 10);
  const candleDates = niftyCandles
    .map((c) => c.time)
    .filter((d) => d >= startDate);
  let dates = candleDates.length >= 2 ? candleDates : niftyCandles.slice(-20).map((c) => c.time);
  if (dates.length === 0) {
    dates = [startDate];
  }
  const latestCurveDate = dates[dates.length - 1];
  const todayStr = nowIso.slice(0, 10);
  if (todayStr > latestCurveDate) {
    dates = [...dates, todayStr];
  }

  const niftyStartClose = getCloseOnOrBefore(
    niftyCandles,
    dates[0],
    niftyCandles[0]?.close ?? 1
  );
  const symSet = Array.from(new Set(ordered.map((o) => o.symbol.toUpperCase())));
  const candleCache: Record<string, CandlePoint[]> = {};
  for (const sym of symSet) {
    candleCache[sym] = getCandles(sym);
  }

  const runningQty: Record<string, number> = {};
  const lastFillPrice: Record<string, number> = {};
  let runningCash = state.settings.startingBalance;
  let orderIdx = 0;

  const equityCurve: EquityPoint[] = dates.map((d, idx) => {
    const isLast = idx === dates.length - 1;
    while (orderIdx < ordered.length && ordered[orderIdx].timestamp.slice(0, 10) <= d) {
      const o = ordered[orderIdx];
      const sym = o.symbol.toUpperCase();
      runningCash += o.cashDelta;
      runningQty[sym] = (runningQty[sym] ?? 0) + (o.side === 'BUY' ? o.quantity : -o.quantity);
      lastFillPrice[sym] = o.spotPrice;
      orderIdx += 1;
    }

    let holdingsVal = 0;
    for (const sym of symSet) {
      const q = runningQty[sym] ?? 0;
      if (q === 0) continue;
      const mark = isLast
        ? latestPrices[sym] ?? getCloseOnOrBefore(candleCache[sym], d, lastFillPrice[sym] ?? 0)
        : getCloseOnOrBefore(candleCache[sym], d, lastFillPrice[sym] ?? 0);
      holdingsVal += q * mark;
    }

    const eqVal = round2(runningCash + holdingsVal);
    const niftyClose = getCloseOnOrBefore(niftyCandles, d, niftyStartClose);
    const benchVal =
      niftyStartClose > 0
        ? round2(state.settings.startingBalance * (niftyClose / niftyStartClose))
        : state.settings.startingBalance;

    return { date: d, equity: eqVal, benchmark: benchVal };
  });

  // Include live mark-to-market end point when orders exist after the last NIFTY candle date
  if (orderIdx < ordered.length) {
    equityCurve.push({
      date: nowIso.slice(0, 10),
      equity,
      benchmark:
        equityCurve[equityCurve.length - 1]?.benchmark ?? state.settings.startingBalance,
    });
  }

  const dd = computeMaxDrawdown(equityCurve);

  return {
    equity,
    cash: round2(state.cash),
    investedValue,
    grossExposure,
    realizedPnl,
    unrealizedPnl,
    totalPnl,
    totalPnlPct,
    totalFees,
    winRatePct,
    avgWin,
    avgLoss,
    winsCount: wins.length,
    lossesCount: losses.length,
    closedCount,
    maxDrawdownPct: dd.maxDrawdownPct,
    peakDate: dd.peakDate,
    troughDate: dd.troughDate,
    tradesPerWeek,
    sectorExposure,
    equityCurve,
    positions,
    closedTrades,
  };
}

export function computeModelScorecard(
  orders: PaperOrder[],
  ledgerEntries: LedgerEntry[]
): ModelScorecard {
  const ledgerById = new Map<string, LedgerEntry>();
  for (const entry of ledgerEntries) {
    ledgerById.set(entry.id, entry);
  }

  const linkedOrders = orders.filter(
    (o): o is PaperOrder & { linkedForecast: LinkedForecast } => Boolean(o.linkedForecast)
  );

  const byModelMap = new Map<string, { label: string; total: number; matured: number; hits: number; misses: number }>();
  const byConfOrder: ConfidenceTier[] = ['High', 'Moderate', 'Low'];
  const byConfMap = new Map<ConfidenceTier, { label: string; total: number; matured: number; hits: number; misses: number }>(
    byConfOrder.map((tier) => [tier, { label: tier, total: 0, matured: 0, hits: 0, misses: 0 }])
  );

  let maturedCount = 0;
  let hitCount = 0;

  for (const order of linkedOrders) {
    const lf = order.linkedForecast;
    const entry = ledgerById.get(lf.ledgerEntryId);
    const isMatured = entry?.status === 'matured';
    const isHit = isMatured && entry.directionHit === true;
    const isMiss = isMatured && entry.directionHit === false;

    if (isMatured) {
      maturedCount += 1;
      if (isHit) hitCount += 1;
    }

    const mKey = lf.modelLabel;
    const mBucket = byModelMap.get(mKey) ?? { label: mKey, total: 0, matured: 0, hits: 0, misses: 0 };
    mBucket.total += 1;
    if (isMatured) mBucket.matured += 1;
    if (isHit) mBucket.hits += 1;
    if (isMiss) mBucket.misses += 1;
    byModelMap.set(mKey, mBucket);

    const cBucket = byConfMap.get(lf.confidence)!;
    cBucket.total += 1;
    if (isMatured) cBucket.matured += 1;
    if (isHit) cBucket.hits += 1;
    if (isMiss) cBucket.misses += 1;
  }

  const toRows = (
    list: Array<{ label: string; total: number; matured: number; hits: number; misses: number }>
  ): ScorecardGroupRow[] =>
    list.map((b) => ({
      label: b.label,
      totalLinked: b.total,
      maturedCount: b.matured,
      hitCount: b.hits,
      missCount: b.misses,
      hitRatePct: b.matured > 0 ? round2((b.hits / b.matured) * 100) : null,
    }));

  const hasEnoughSamples = maturedCount >= 20;
  const hitRatePct = maturedCount > 0 ? round2((hitCount / maturedCount) * 100) : null;
  const sampleNote = hasEnoughSamples
    ? `Scored across ${maturedCount} matured forecast-linked trades.`
    : 'too few trades to judge';

  return {
    totalLinked: linkedOrders.length,
    maturedCount,
    pendingCount: linkedOrders.length - maturedCount,
    hitCount,
    hitRatePct,
    hasEnoughSamples,
    sampleNote,
    byModel: toRows(Array.from(byModelMap.values())).sort((a, b) => b.totalLinked - a.totalLinked),
    byConfidence: toRows(byConfOrder.map((t) => byConfMap.get(t)!)),
  };
}

export interface ParsedPaperCommand {
  side: PaperSide;
  quantity: number;
  symbol: string;
}

/**
 * Parses quick paper-trading commands like "paper buy 10 INFY" or "paper sell 5 RELIANCE"
 * (also accepts "paper buy INFY 10").
 */
export function parsePaperCommand(query: string): ParsedPaperCommand | null {
  const trimmed = query.trim();
  const qtyFirst = trimmed.match(/^paper\s+(buy|sell)\s+(\d+)\s+([a-z0-9._&-]+)$/i);
  if (qtyFirst) {
    const qty = Number(qtyFirst[2]);
    if (!Number.isInteger(qty) || qty <= 0) return null;
    return {
      side: qtyFirst[1].toUpperCase() === 'SELL' ? 'SELL' : 'BUY',
      quantity: qty,
      symbol: qtyFirst[3].toUpperCase(),
    };
  }
  const symFirst = trimmed.match(/^paper\s+(buy|sell)\s+([a-z0-9._&-]+)\s+(\d+)$/i);
  if (symFirst) {
    const qty = Number(symFirst[3]);
    if (!Number.isInteger(qty) || qty <= 0) return null;
    return {
      side: symFirst[1].toUpperCase() === 'SELL' ? 'SELL' : 'BUY',
      quantity: qty,
      symbol: symFirst[2].toUpperCase(),
    };
  }
  return null;
}

export function deriveForecastConfidencePct(probUp: number, fallbackPct = 55): number {
  const directional = Math.max(probUp, 1 - probUp) * 100;
  if (!Number.isFinite(directional)) return fallbackPct;
  return Math.round(Math.max(50, Math.min(99, directional)));
}

export function horizonLabel(h: PredictionHorizon): string {
  if (h === '1D') return '1 Day';
  if (h === '1W') return '1 Week';
  if (h === '1M') return '1 Month';
  return '3 Months';
}
