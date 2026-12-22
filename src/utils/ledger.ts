import type { CandlePoint, Direction, PredictionHorizon } from '../types/market';

export interface LedgerEntry {
  id: string;
  symbol: string;
  horizon: PredictionHorizon;
  createdAt: string; // ISO string
  maturityDate: string; // YYYY-MM-DD
  priceAtCreation: number;
  direction: Direction;
  rangeLow: number;
  rangeHigh: number;
  statedConfidencePct: number;
  modelId: string;
  hash: string;
  source?: 'live' | 'delayed' | 'demo';
  status: 'pending' | 'matured';
  actualPrice?: number;
  actualDirection?: Direction;
  directionHit?: boolean;
  insideRange?: boolean;
  errorPct?: number;
  scoredAt?: string;
}

export interface CalibrationBin {
  label: string;
  midpointPct: number;
  count: number;
  realizedHitRatePct: number | null;
}

const LEDGER_STORAGE_KEY = 'marketmind_immutable_ledger_v1';

export function computeLedgerHash(payload: {
  symbol: string;
  horizon: PredictionHorizon;
  createdAt: string;
  priceAtCreation: number;
  direction: Direction;
  rangeLow: number;
  rangeHigh: number;
  modelId: string;
}): string {
  const raw = `${payload.symbol}|${payload.horizon}|${payload.createdAt}|${payload.priceAtCreation.toFixed(2)}|${payload.direction}|${payload.rangeLow.toFixed(2)}|${payload.rangeHigh.toFixed(2)}|${payload.modelId}`;
  // Deterministic FNV-1a 64-bit hex fingerprint (pure browser + Node safe)
  let h1 = 0xdeadbeef ^ raw.length;
  let h2 = 0x41c6ce57 ^ raw.length;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

function horizonToCalendarDays(horizon: PredictionHorizon): number {
  switch (horizon) {
    case '1D':
      return 1;
    case '1W':
      return 7;
    case '1M':
      return 30;
    case '3M':
      return 90;
  }
}

export function createLedgerEntry(input: {
  symbol: string;
  horizon: PredictionHorizon;
  priceAtCreation: number;
  direction: Direction;
  rangeLow: number;
  rangeHigh: number;
  statedConfidencePct: number;
  modelId?: string;
  source?: 'live' | 'delayed' | 'demo';
  createdAt?: string;
}): LedgerEntry {
  const createdAt = input.createdAt ?? new Date().toISOString();
  const baseMs = Date.parse(createdAt);
  const maturityDate = new Date(
    (Number.isFinite(baseMs) ? baseMs : Date.now()) + horizonToCalendarDays(input.horizon) * 86_400_000
  )
    .toISOString()
    .slice(0, 10);
  const modelId = input.modelId ?? 'volatility-cone-v1';
  const symbol = input.symbol.toUpperCase();
  const hash = computeLedgerHash({
    symbol,
    horizon: input.horizon,
    createdAt,
    priceAtCreation: input.priceAtCreation,
    direction: input.direction,
    rangeLow: input.rangeLow,
    rangeHigh: input.rangeHigh,
    modelId,
  });

  return Object.freeze({
    id: `ldg-${hash}`,
    symbol,
    horizon: input.horizon,
    createdAt,
    maturityDate,
    priceAtCreation: Number(input.priceAtCreation.toFixed(2)),
    direction: input.direction,
    rangeLow: Number(input.rangeLow.toFixed(2)),
    rangeHigh: Number(input.rangeHigh.toFixed(2)),
    statedConfidencePct: Math.round(Math.max(50, Math.min(99, input.statedConfidencePct))),
    modelId,
    hash,
    source: input.source ?? 'demo',
    status: 'pending' as const,
  });
}

export function scoreLedgerEntries(
  entries: LedgerEntry[],
  getCandles: (symbol: string) => CandlePoint[],
  nowIso = new Date().toISOString()
): { entries: LedgerEntry[]; newlyScoredCount: number } {
  const today = nowIso.slice(0, 10);
  let newlyScoredCount = 0;

  const updated = entries.map((entry) => {
    if (entry.status === 'matured') return entry;
    if (entry.maturityDate > today) return entry;

    const candles = getCandles(entry.symbol);
    if (!candles || candles.length === 0) return entry;

    // Pick candle on or immediately after maturityDate; otherwise latest available
    const match = candles.find((c) => c.time >= entry.maturityDate) ?? candles[candles.length - 1];
    if (!match || !Number.isFinite(match.close) || match.close <= 0) return entry;

    const actualPrice = Number(match.close.toFixed(2));
    const deltaPct =
      entry.priceAtCreation > 0
        ? ((actualPrice - entry.priceAtCreation) / entry.priceAtCreation) * 100
        : 0;
    const actualDirection: Direction =
      deltaPct > 0.2 ? 'Bullish' : deltaPct < -0.2 ? 'Bearish' : 'Neutral';
    const directionHit = entry.direction === actualDirection;
    const insideRange = actualPrice >= entry.rangeLow && actualPrice <= entry.rangeHigh;
    const mid = (entry.rangeLow + entry.rangeHigh) / 2;
    const errorPct =
      actualPrice > 0 ? Number(((Math.abs(mid - actualPrice) / actualPrice) * 100).toFixed(2)) : 0;

    newlyScoredCount += 1;
    return {
      ...entry,
      status: 'matured' as const,
      actualPrice,
      actualDirection,
      directionHit,
      insideRange,
      errorPct,
      scoredAt: nowIso,
    };
  });

  return { entries: updated, newlyScoredCount };
}

export function computeCalibrationBins(entries: LedgerEntry[]): {
  bins: CalibrationBin[];
  maturedCount: number;
  overallHitRatePct: number | null;
  verdict: string;
} {
  const matured = entries.filter((e) => e.status === 'matured');
  const definitions = [
    { label: '50-55%', min: 50, max: 56, midpointPct: 52.5 },
    { label: '56-62%', min: 56, max: 63, midpointPct: 59 },
    { label: '63-70%', min: 63, max: 71, midpointPct: 66.5 },
    { label: '71-100%', min: 71, max: 101, midpointPct: 80 },
  ];

  const bins: CalibrationBin[] = definitions.map((d) => {
    const subset = matured.filter(
      (e) => e.statedConfidencePct >= d.min && e.statedConfidencePct < d.max
    );
    if (subset.length === 0) {
      return { label: d.label, midpointPct: d.midpointPct, count: 0, realizedHitRatePct: null };
    }
    const hits = subset.filter((e) => e.insideRange || e.directionHit).length;
    return {
      label: d.label,
      midpointPct: d.midpointPct,
      count: subset.length,
      realizedHitRatePct: Number(((hits / subset.length) * 100).toFixed(1)),
    };
  });

  const maturedCount = matured.length;
  const overallHitRatePct =
    maturedCount > 0
      ? Number(
          (
            (matured.filter((e) => e.directionHit).length / maturedCount) *
            100
          ).toFixed(1)
        )
      : null;

  let verdict = 'too few samples to judge';
  if (maturedCount >= 10 && overallHitRatePct !== null) {
    const avgConf =
      matured.reduce((acc, e) => acc + e.statedConfidencePct, 0) / maturedCount;
    const gap = Math.abs(overallHitRatePct - avgConf);
    if (gap <= 8) verdict = 'reasonably calibrated over matured sample';
    else if (overallHitRatePct < avgConf) verdict = 'overconfident: realized hits trail stated confidence';
    else verdict = 'underconfident: realized hits exceed stated confidence';
  }

  return { bins, maturedCount, overallHitRatePct, verdict };
}

export function loadLocalLedger(): LedgerEntry[] {
  try {
    const raw = localStorage.getItem(LEDGER_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LedgerEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalLedger(entries: LedgerEntry[]): void {
  try {
    localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // ignore quota errors
  }
}

export function toServerLedgerPayload(
  entry: LedgerEntry,
  sourceOverride?: 'live' | 'delayed' | 'demo'
) {
  return {
    id: entry.id,
    symbol: entry.symbol,
    horizon: entry.horizon,
    createdAt: entry.createdAt,
    priceAtCreation: entry.priceAtCreation,
    direction: entry.direction,
    rangeLow: entry.rangeLow,
    rangeHigh: entry.rangeHigh,
    statedConfidence: entry.statedConfidencePct,
    modelId: entry.modelId,
    hash: entry.hash,
    source: sourceOverride ?? entry.source ?? 'demo',
  };
}

export async function syncEntryToServerLedger(
  entry: LedgerEntry,
  sourceOverride?: 'live' | 'delayed' | 'demo'
): Promise<boolean> {
  try {
    const { getAuthHeaders } = await import('../lib/supabaseClient');
    const authHeaders = await getAuthHeaders();
    const res = await fetch('/api/ledger', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify(toServerLedgerPayload(entry, sourceOverride)),
    });
    return res.ok;
  } catch {
    return false;
  }
}
