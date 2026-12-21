import { z } from 'zod';
import type { ConfidenceTier, Direction, PredictionHorizon } from '../../types/market';

export type MlHorizonKey = '1D' | '5D' | '21D';
export type MlModelKey = 'xgboost' | 'random_forest' | 'lstm';
export type MlArtifactStatus = 'loading' | 'ready' | 'stale' | 'missing' | 'invalid';

export const ML_STALE_DAYS = 14;
export const ML_MODEL_LABELS: Record<string, string> = {
  xgboost: 'XGBoost',
  random_forest: 'Random Forest',
  lstm: 'LSTM',
  always_up: 'Always-Up Baseline',
  persistence: 'Persistence Baseline',
};

export const ML_MODEL_FAMILIES: Record<string, string> = {
  xgboost: 'Gradient-Boosted Trees',
  random_forest: 'Bagged Tree Ensemble',
  lstm: 'Recurrent Neural (30d Seq)',
  always_up: 'Naive Control',
  persistence: 'Naive Control',
};

export function mapHorizonToMlKey(horizon: PredictionHorizon): MlHorizonKey {
  if (horizon === '1D') return '1D';
  if (horizon === '1W') return '5D';
  return '21D'; // '1M' and '3M' map to nearest exported 21D ML classifier
}

/* ============================================================================
 * ZOD SCHEMAS (Strict validation for /models/metrics.json & predictions.json)
 * ========================================================================== */

export const CalibrationBinSchema = z.object({
  binIndex: z.number().int().min(0).max(9),
  binLow: z.number().min(0).max(1),
  binHigh: z.number().min(0).max(1),
  meanPredicted: z.number().min(0).max(1),
  realizedHitRate: z.number().min(0).max(1).nullable(),
  count: z.number().int().min(0),
});

export const BacktestSummarySchema = z.object({
  cagrPct: z.number().finite(),
  sharpe: z.number().finite(),
  maxDrawdownPct: z.number().finite().min(0),
  totalReturnPct: z.number().finite().optional(),
  buyHoldCagrPct: z.number().finite(),
  buyHoldSharpe: z.number().finite(),
  buyHoldMaxDrawdownPct: z.number().finite().min(0),
  buyHoldTotalReturnPct: z.number().finite().optional(),
});

export const HorizonMetricsSchema = z.object({
  accuracy: z.number().finite().min(0).max(1),
  balancedAccuracy: z.number().finite().min(0).max(1),
  precision: z.number().finite().min(0).max(1),
  recall: z.number().finite().min(0).max(1),
  rocAuc: z.number().finite().min(0).max(1),
  brierScore: z.number().finite().min(0).max(1),
  sampleCount: z.number().int().min(1),
  backtest: BacktestSummarySchema,
  calibration: z.array(CalibrationBinSchema).min(5).max(20),
});

const SplitWindowSchema = z.object({
  start: z.string().min(8),
  end: z.string().min(8),
  rows: z.number().int().min(1),
  tradingDays: z.number().int().min(1),
});

export const MlMetricsArtifactSchema = z.object({
  modelVersion: z.string().min(1),
  trainedAt: z.string().refine((s) => Number.isFinite(Date.parse(s)), {
    message: 'trainedAt must be a valid ISO timestamp',
  }),
  dataWindow: z.object({
    start: z.string().min(8),
    end: z.string().min(8),
    symbolsTrained: z.number().int().min(1),
    features: z.array(z.string()).min(1),
    txCostRate: z.number().min(0).max(0.05).optional(),
  }),
  splits: z.object({
    train: SplitWindowSchema,
    validation: SplitWindowSchema,
    test: SplitWindowSchema,
  }),
  hyperparams: z.record(z.string(), z.unknown()).optional(),
  shapAvailable: z.boolean().optional(),
  perModel: z.record(z.string(), z.record(z.string(), HorizonMetricsSchema)),
  baselines: z.record(z.string(), z.record(z.string(), HorizonMetricsSchema)),
  beatsBaseline: z.record(z.string(), z.record(z.string(), z.boolean())),
});

export const MlTopFeatureSchema = z.object({
  feature: z.string().min(1),
  importance: z.number().finite().min(0),
  signedContribution: z.number().finite(),
  signed: z.boolean().optional(),
});

export const MlModelPredictionSchema = z.object({
  probUp: z.number().finite().min(0).max(1),
  direction: z.enum(['Bullish', 'Bearish', 'Neutral']),
  confidence: z.enum(['Low', 'Moderate', 'High']),
  asOf: z.string().min(8),
  topFeatures: z.array(MlTopFeatureSchema),
});

export const MlPredictionsArtifactSchema = z.object({
  modelVersion: z.string().min(1),
  trainedAt: z.string().refine((s) => Number.isFinite(Date.parse(s)), {
    message: 'trainedAt must be a valid ISO timestamp',
  }),
  horizons: z.array(z.string()).min(1),
  models: z.array(z.string()).min(1),
  shapAvailable: z.boolean().optional(),
  symbols: z.record(
    z.string(),
    z.record(z.string(), z.record(z.string(), MlModelPredictionSchema))
  ),
});

export type CalibrationBin = z.infer<typeof CalibrationBinSchema>;
export type HorizonMetrics = z.infer<typeof HorizonMetricsSchema>;
export type MlMetricsArtifact = z.infer<typeof MlMetricsArtifactSchema>;
export type MlTopFeature = z.infer<typeof MlTopFeatureSchema>;
export type MlModelPrediction = z.infer<typeof MlModelPredictionSchema>;
export type MlPredictionsArtifact = z.infer<typeof MlPredictionsArtifactSchema>;

/* ============================================================================
 * PURE VALIDATION & STALENESS HELPERS (Unit-testable without network)
 * ========================================================================== */

export function isArtifactStale(
  trainedAtIso: string,
  nowMs: number = Date.now(),
  maxAgeDays: number = ML_STALE_DAYS
): { stale: boolean; ageDays: number } {
  const parsed = Date.parse(trainedAtIso);
  if (!Number.isFinite(parsed)) {
    return { stale: true, ageDays: Infinity };
  }
  const ageDays = Math.max(0, (nowMs - parsed) / (1000 * 60 * 60 * 24));
  return { stale: ageDays > maxAgeDays, ageDays: Number(ageDays.toFixed(1)) };
}

export function validateMlArtifacts(
  rawMetrics: unknown,
  rawPredictions: unknown,
  nowMs: number = Date.now()
): {
  status: 'ready' | 'stale' | 'invalid';
  metrics: MlMetricsArtifact | null;
  predictions: MlPredictionsArtifact | null;
  trainedAt: string | null;
  ageDays: number | null;
  error: string | null;
} {
  const mParsed = MlMetricsArtifactSchema.safeParse(rawMetrics);
  if (!mParsed.success) {
    return {
      status: 'invalid',
      metrics: null,
      predictions: null,
      trainedAt: null,
      ageDays: null,
      error: `Invalid metrics.json schema: ${mParsed.error.issues[0]?.message ?? 'unknown issue'}`,
    };
  }
  const pParsed = MlPredictionsArtifactSchema.safeParse(rawPredictions);
  if (!pParsed.success) {
    return {
      status: 'invalid',
      metrics: null,
      predictions: null,
      trainedAt: null,
      ageDays: null,
      error: `Invalid predictions.json schema: ${pParsed.error.issues[0]?.message ?? 'unknown issue'}`,
    };
  }

  const { stale, ageDays } = isArtifactStale(mParsed.data.trainedAt, nowMs);
  return {
    status: stale ? 'stale' : 'ready',
    metrics: mParsed.data,
    predictions: pParsed.data,
    trainedAt: mParsed.data.trainedAt,
    ageDays,
    error: stale
      ? `ML artifacts were trained ${ageDays} days ago (exceeds ${ML_STALE_DAYS}-day freshness window).`
      : null,
  };
}

/* ============================================================================
 * PUBLIC FORECAST & STATE TYPES
 * ========================================================================== */

export interface MlForecastEntry {
  modelKey: string;
  modelLabel: string;
  family: string;
  probUp: number;
  direction: Direction;
  confidence: ConfidenceTier;
  asOf: string;
  topFeatures: MlTopFeature[];
  source: 'ml' | 'ml-stale' | 'baseline';
  beatsBaseline: boolean | null;
  beatsBuyHold: boolean | null;
  testAccuracy: number | null;
  testRocAuc: number | null;
  testBrier: number | null;
}

export interface MlForecastResult {
  symbol: string;
  horizon: PredictionHorizon;
  mlHorizon: MlHorizonKey;
  available: boolean;
  source: 'ml' | 'ml-stale' | 'baseline';
  status: MlArtifactStatus;
  trainedAt: string | null;
  consensusProbUp: number | null;
  consensusDirection: Direction | null;
  consensusConfidence: ConfidenceTier | null;
  models: MlForecastEntry[];
}

export interface MlArtifactState {
  status: MlArtifactStatus;
  metrics: MlMetricsArtifact | null;
  predictions: MlPredictionsArtifact | null;
  trainedAt: string | null;
  ageDays: number | null;
  error: string | null;
}

/* ============================================================================
 * MODULE CACHE & LOADER
 * ========================================================================== */

let state: MlArtifactState = {
  status: 'missing',
  metrics: null,
  predictions: null,
  trainedAt: null,
  ageDays: null,
  error: 'ML artifacts not loaded yet.',
};

let loadPromise: Promise<MlArtifactState> | null = null;
const listeners = new Set<(next: MlArtifactState) => void>();

function emitState(next: MlArtifactState): void {
  state = next;
  for (const fn of listeners) fn(next);
}

export function subscribeMlArtifacts(listener: (next: MlArtifactState) => void): () => void {
  listeners.add(listener);
  listener(state);
  return () => {
    listeners.delete(listener);
  };
}

export function getMlArtifactState(): MlArtifactState {
  return state;
}

export function getMlMetrics(): {
  status: MlArtifactStatus;
  metrics: MlMetricsArtifact | null;
  trainedAt: string | null;
  ageDays: number | null;
  error: string | null;
} {
  return {
    status: state.status,
    metrics: state.metrics,
    trainedAt: state.trainedAt,
    ageDays: state.ageDays,
    error: state.error,
  };
}

export async function loadMlArtifacts(
  force = false,
  fetchImpl: typeof fetch = fetch,
  nowMs: number = Date.now()
): Promise<MlArtifactState> {
  if (loadPromise && !force) return loadPromise;

  emitState({ ...state, status: 'loading' });

  loadPromise = (async () => {
    try {
      const [mRes, pRes] = await Promise.all([
        fetchImpl('/models/metrics.json', { cache: 'no-store' }),
        fetchImpl('/models/predictions.json', { cache: 'no-store' }),
      ]);

      if (!mRes.ok || !pRes.ok) {
        const next: MlArtifactState = {
          status: 'missing',
          metrics: null,
          predictions: null,
          trainedAt: null,
          ageDays: null,
          error: 'ML artifacts not found in /models/. Run ml/train.ipynb in Colab and commit the exported JSON files.',
        };
        emitState(next);
        return next;
      }

      const [rawMetrics, rawPredictions] = await Promise.all([mRes.json(), pRes.json()]);
      const checked = validateMlArtifacts(rawMetrics, rawPredictions, nowMs);
      const next: MlArtifactState = {
        status: checked.status,
        metrics: checked.metrics,
        predictions: checked.predictions,
        trainedAt: checked.trainedAt,
        ageDays: checked.ageDays,
        error: checked.error,
      };
      emitState(next);
      return next;
    } catch {
      const next: MlArtifactState = {
        status: 'missing',
        metrics: null,
        predictions: null,
        trainedAt: null,
        ageDays: null,
        error: 'ML artifacts not loaded. Using deterministic baseline signals.',
      };
      emitState(next);
      return next;
    }
  })();

  return loadPromise;
}

export function resetMlCacheForTests(): void {
  loadPromise = null;
  state = {
    status: 'missing',
    metrics: null,
    predictions: null,
    trainedAt: null,
    ageDays: null,
    error: 'ML artifacts not loaded yet.',
  };
}

export function seedMlStateForTests(next: MlArtifactState): void {
  state = next;
  loadPromise = Promise.resolve(next);
}

/* ============================================================================
 * LOOKUP API: getMlForecast(symbol, horizon)
 * ========================================================================== */

function directionFromProb(probUp: number): Direction {
  if (probUp >= 0.52) return 'Bullish';
  if (probUp <= 0.48) return 'Bearish';
  return 'Neutral';
}

function confidenceFromConsensus(probUp: number, tiers: ConfidenceTier[]): ConfidenceTier {
  const dist = Math.abs(probUp - 0.5);
  const hasHigh = tiers.filter((t) => t === 'High').length >= Math.ceil(tiers.length / 2);
  if (hasHigh && dist >= 0.12) return 'High';
  if (dist >= 0.05 || tiers.includes('Moderate') || tiers.includes('High')) return 'Moderate';
  return 'Low';
}

/**
 * Returns ML model predictions for (symbol, horizon) when fresh or stale artifacts exist.
 * When artifacts are missing/invalid or the ticker is absent, returns available=false so
 * callers fall back cleanly to deterministic rule baselines.
 */
export function getMlForecast(symbol: string, horizon: PredictionHorizon): MlForecastResult {
  const upper = symbol.toUpperCase();
  const mlHorizon = mapHorizonToMlKey(horizon);
  const current = state;

  if (
    (current.status === 'ready' || current.status === 'stale') &&
    current.metrics &&
    current.predictions
  ) {
    const symMap = current.predictions.symbols[upper];
    const hMap = symMap?.[mlHorizon];
    if (hMap && Object.keys(hMap).length > 0) {
      const sourceTag: 'ml' | 'ml-stale' = current.status === 'stale' ? 'ml-stale' : 'ml';
      const models: MlForecastEntry[] = Object.entries(hMap).map(([mKey, pred]) => {
        const hm = current.metrics?.perModel?.[mKey]?.[mlHorizon] ?? null;
        const beatsBase = current.metrics?.beatsBaseline?.[mKey]?.[mlHorizon] ?? null;
        const beatsBH = hm
          ? hm.backtest.cagrPct > hm.backtest.buyHoldCagrPct
          : null;
        return {
          modelKey: mKey,
          modelLabel: ML_MODEL_LABELS[mKey] ?? mKey,
          family: ML_MODEL_FAMILIES[mKey] ?? 'Trained ML',
          probUp: pred.probUp,
          direction: pred.direction,
          confidence: pred.confidence,
          asOf: pred.asOf,
          topFeatures: pred.topFeatures,
          source: sourceTag,
          beatsBaseline: beatsBase,
          beatsBuyHold: beatsBH,
          testAccuracy: hm ? hm.accuracy : null,
          testRocAuc: hm ? hm.rocAuc : null,
          testBrier: hm ? hm.brierScore : null,
        };
      });

      const meanProb = models.reduce((acc, m) => acc + m.probUp, 0) / models.length;
      const roundedProb = Number(meanProb.toFixed(4));
      return {
        symbol: upper,
        horizon,
        mlHorizon,
        available: true,
        source: sourceTag,
        status: current.status,
        trainedAt: current.trainedAt,
        consensusProbUp: roundedProb,
        consensusDirection: directionFromProb(roundedProb),
        consensusConfidence: confidenceFromConsensus(
          roundedProb,
          models.map((m) => m.confidence)
        ),
        models,
      };
    }
  }

  return {
    symbol: upper,
    horizon,
    mlHorizon,
    available: false,
    source: 'baseline',
    status: current.status,
    trainedAt: current.trainedAt,
    consensusProbUp: null,
    consensusDirection: null,
    consensusConfidence: null,
    models: [],
  };
}
