import type { CalibrationBin, MlTopFeature } from '../services/providers/mlProvider';
import type { CandlePoint, PredictionFactorContribution } from '../types/market';

export interface FeatureTranslation {
  label: string;
  positiveText: string;
  negativeText: string;
  neutralText: string;
}

/**
 * Local lookup table translating technical/ML feature keys into concise
 * plain-language explanations without external LLM calls.
 */
export const FEATURE_TRANSLATIONS: Record<string, FeatureTranslation> = {
  ret_1d: {
    label: '1-Day Return',
    positiveText: 'Yesterday closed higher, lifting short-term momentum',
    negativeText: 'Yesterday closed lower, adding near-term selling pressure',
    neutralText: 'Yesterday finished nearly flat with limited directional impulse',
  },
  ret_5d: {
    label: '5-Day Return',
    positiveText: 'Trailing one-week gains support upward follow-through',
    negativeText: 'Trailing one-week decline weighs on near-term direction',
    neutralText: 'Price has moved sideways over the past week',
  },
  ret_10d: {
    label: '10-Day Return',
    positiveText: 'Two-week return trend points upward',
    negativeText: 'Two-week return trend reflects steady pullback',
    neutralText: 'Two-week price action shows little net drift',
  },
  ret_20d: {
    label: '20-Day Return',
    positiveText: 'One-month trend remains constructive',
    negativeText: 'One-month trend remains under pressure',
    neutralText: 'One-month price change is close to neutral',
  },
  rsi_14: {
    label: 'RSI (14)',
    positiveText: 'Recent buying pressure is stretched or gaining strength',
    negativeText: 'Recent selling pressure has pushed momentum lower',
    neutralText: 'Momentum sits near a balanced middle zone',
  },
  macd_hist_norm: {
    label: 'MACD Histogram',
    positiveText: 'Short-term trend momentum is accelerating above its signal line',
    negativeText: 'Short-term trend momentum is fading below its signal line',
    neutralText: 'Trend momentum is roughly aligned with its signal line',
  },
  bb_pct_b: {
    label: 'Bollinger %B',
    positiveText: 'Price sits toward the upper part of its recent trading band',
    negativeText: 'Price sits near the lower end of its recent trading band',
    neutralText: 'Price is near the middle of its 20-day trading band',
  },
  atr_14_pct: {
    label: 'ATR (14) % of Price',
    positiveText: 'Typical daily price swings are wider than usual',
    negativeText: 'Intraday price swings have compressed',
    neutralText: 'Typical daily swing width is near average',
  },
  vol_ratio_20d: {
    label: 'Volume vs 20d Avg',
    positiveText: 'Trading volume is elevated versus its 20-day average',
    negativeText: 'Trading volume is lighter than its 20-day average',
    neutralText: 'Trading volume is close to its 20-day norm',
  },
  rolling_vol_20d: {
    label: '20-Day Volatility',
    positiveText: 'Short-term realized volatility has picked up',
    negativeText: 'Short-term realized volatility is relatively calm',
    neutralText: 'Short-term realized volatility is close to normal',
  },
  rolling_vol_60d: {
    label: '60-Day Volatility',
    positiveText: 'Quarterly realized volatility sits elevated',
    negativeText: 'Quarterly realized volatility remains subdued',
    neutralText: 'Quarterly realized volatility is moderate',
  },
  dist_sma_50: {
    label: 'Distance vs 50d SMA',
    positiveText: 'Price is trading above its medium-term 50-day average',
    negativeText: 'Price is below its medium-term 50-day average',
    neutralText: 'Price is hovering near its 50-day average',
  },
  dist_sma_200: {
    label: 'Distance vs 200d SMA',
    positiveText: 'Price is above its long-term 200-day average',
    negativeText: 'Price is below its long term average',
    neutralText: 'Price is sitting close to its long term average',
  },
  beta_60d: {
    label: '60-Day Beta vs NIFTY',
    positiveText: 'Recent sensitivity to NIFTY 50 swings is higher',
    negativeText: 'Recent sensitivity to NIFTY 50 swings is defensive',
    neutralText: 'Recent beta tracks close to the broader market',
  },
};

const FEATURE_ALIASES: Record<string, string> = {
  rsi14: 'rsi_14',
  dist_sma50: 'dist_sma_50',
  dist_sma200: 'dist_sma_200',
  macd_hist: 'macd_hist_norm',
  atr14_pct: 'atr_14_pct',
  atr_14: 'atr_14_pct',
  beta: 'beta_60d',
  beta60d: 'beta_60d',
  vol_20d: 'rolling_vol_20d',
  vol_60d: 'rolling_vol_60d',
  bb_pctb: 'bb_pct_b',
  volume_ratio: 'vol_ratio_20d',
};

export function normalizeFeatureKey(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return FEATURE_ALIASES[cleaned] ?? cleaned;
}

export interface TranslatedDriver {
  key: string;
  label: string;
  plainText: string;
  importance: number;
  signedContribution: number;
  isSigned: boolean;
  metricLabel: 'Contribution' | 'Importance';
  direction: 'positive' | 'negative' | 'unsigned';
}

export function translateFeatureDriver(feature: MlTopFeature): TranslatedDriver {
  const canonical = normalizeFeatureKey(feature.feature);
  const entry = FEATURE_TRANSLATIONS[canonical];
  const isSigned = feature.signed !== false && feature.signedContribution !== 0;
  const val = isSigned ? feature.signedContribution : feature.importance;
  const direction: TranslatedDriver['direction'] = !isSigned
    ? 'unsigned'
    : val >= 0
      ? 'positive'
      : 'negative';

  const fallbackLabel = feature.feature
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const plainText = entry
    ? !isSigned
      ? entry.neutralText
      : val > 0
        ? entry.positiveText
        : val < 0
          ? entry.negativeText
          : entry.neutralText
    : isSigned
      ? val >= 0
        ? `${fallbackLabel} tilted the probability upward.`
        : `${fallbackLabel} tilted the probability downward.`
      : `${fallbackLabel} ranked among the most influential inputs (direction not provided).`;

  return {
    key: feature.feature,
    label: entry?.label ?? fallbackLabel,
    plainText,
    importance: Math.max(0, Math.abs(feature.importance)),
    signedContribution: feature.signedContribution,
    isSigned,
    metricLabel: isSigned ? 'Contribution' : 'Importance',
    direction,
  };
}

export function buildTopFeatureDrivers(
  features: MlTopFeature[],
  limit = 6
): TranslatedDriver[] {
  return [...features]
    .sort((a, b) => Math.abs(b.importance) - Math.abs(a.importance))
    .slice(0, Math.max(1, limit))
    .map(translateFeatureDriver);
}

export function buildBaselineDriversFromContributions(
  contributions: PredictionFactorContribution[],
  limit = 6
): TranslatedDriver[] {
  return [...contributions]
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
    .slice(0, Math.max(1, limit))
    .map((c) => {
      const signed = c.contribution;
      return {
        key: c.factor,
        label: c.factor,
        plainText: c.explanation,
        importance: Math.abs(signed),
        signedContribution: signed,
        isSigned: true,
        metricLabel: 'Contribution' as const,
        direction: signed >= 0 ? ('positive' as const) : ('negative' as const),
      };
    });
}

/* ============================================================================
 * CONFIDENCE BREAKDOWN (4 transparent pillars)
 * ========================================================================== */

export interface ModelDisagreementMetric {
  modelCount: number;
  spreadPct: number; // max(probUp) - min(probUp) in percentage points
  stdDevPct: number;
  level: 'Low' | 'Moderate' | 'High' | 'Single Model';
  detail: string;
}

export interface VolatilityRegimeMetric {
  currentVol20dPct: number | null;
  medianVol1YPct: number | null;
  ratio: number | null;
  level: 'Calm' | 'Normal' | 'Elevated' | 'Unavailable';
  detail: string;
}

export interface DataStalenessMetric {
  asOf: string | null;
  ageDays: number | null;
  level: 'Fresh' | 'Aging' | 'Stale' | 'Unavailable';
  detail: string;
}

export interface CalibrationLookupMetric {
  binLabel: string | null;
  predictedPct: number | null;
  realizedHitRatePct: number | null;
  sampleCount: number;
  level: 'Aligned' | 'Divergent' | 'Sparse' | 'Unavailable';
  detail: string;
}

export interface ConfidenceBreakdown {
  modelDisagreement: ModelDisagreementMetric;
  volatilityRegime: VolatilityRegimeMetric;
  dataStaleness: DataStalenessMetric;
  calibration: CalibrationLookupMetric;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function annualizedVolFromLogReturns(returns: number[]): number {
  if (returns.length < 2) return 0;
  const mean = returns.reduce((sum, r) => sum + r, 0) / returns.length;
  const variance =
    returns.reduce((sum, r) => sum + (r - mean) ** 2, 0) / Math.max(1, returns.length - 1);
  return Math.sqrt(variance) * Math.sqrt(252) * 100;
}

export function computeModelDisagreement(probsUp: number[]): ModelDisagreementMetric {
  const valid = probsUp.filter((p) => Number.isFinite(p) && p >= 0 && p <= 1);
  if (valid.length <= 1) {
    return {
      modelCount: valid.length,
      spreadPct: 0,
      stdDevPct: 0,
      level: 'Single Model',
      detail:
        valid.length === 1
          ? 'Only one model reported a probability; spread cannot be computed.'
          : 'No model probabilities available.',
    };
  }
  const min = Math.min(...valid);
  const max = Math.max(...valid);
  const spreadPct = Number(((max - min) * 100).toFixed(1));
  const mean = valid.reduce((a, b) => a + b, 0) / valid.length;
  const variance = valid.reduce((a, b) => a + (b - mean) ** 2, 0) / valid.length;
  const stdDevPct = Number((Math.sqrt(variance) * 100).toFixed(1));

  const level: ModelDisagreementMetric['level'] =
    spreadPct <= 6 ? 'Low' : spreadPct <= 14 ? 'Moderate' : 'High';

  return {
    modelCount: valid.length,
    spreadPct,
    stdDevPct,
    level,
    detail: `Spread of ${spreadPct.toFixed(1)} pp across ${valid.length} models (SD ${stdDevPct.toFixed(1)} pp).`,
  };
}

export function computeVolatilityRegime(candles: CandlePoint[]): VolatilityRegimeMetric {
  if (!candles || candles.length < 25) {
    return {
      currentVol20dPct: null,
      medianVol1YPct: null,
      ratio: null,
      level: 'Unavailable',
      detail: 'Insufficient candle history to compare 20d volatility against a 1Y median.',
    };
  }
  const logReturns: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const prev = candles[i - 1].close;
    const curr = candles[i].close;
    if (prev > 0 && curr > 0) {
      logReturns.push(Math.log(curr / prev));
    }
  }
  if (logReturns.length < 20) {
    return {
      currentVol20dPct: null,
      medianVol1YPct: null,
      ratio: null,
      level: 'Unavailable',
      detail: 'Insufficient valid daily returns for rolling volatility.',
    };
  }

  const window = 20;
  const lookback = logReturns.slice(-252);
  const rollingVols: number[] = [];
  for (let end = window; end <= lookback.length; end++) {
    rollingVols.push(annualizedVolFromLogReturns(lookback.slice(end - window, end)));
  }
  const currentVol = rollingVols[rollingVols.length - 1];
  const medianVol = median(rollingVols);
  const ratio = medianVol > 0 ? currentVol / medianVol : 1;

  const level: VolatilityRegimeMetric['level'] =
    ratio < 0.85 ? 'Calm' : ratio > 1.25 ? 'Elevated' : 'Normal';

  return {
    currentVol20dPct: Number(currentVol.toFixed(1)),
    medianVol1YPct: Number(medianVol.toFixed(1)),
    ratio: Number(ratio.toFixed(2)),
    level,
    detail: `20d vol ${currentVol.toFixed(1)}% vs ${medianVol.toFixed(1)}% 1Y median (${ratio.toFixed(2)}x).`,
  };
}

export function computeDataStaleness(
  asOf: string | null | undefined,
  nowMs: number = Date.now()
): DataStalenessMetric {
  if (!asOf) {
    return {
      asOf: null,
      ageDays: null,
      level: 'Unavailable',
      detail: 'No observation timestamp available.',
    };
  }
  const parsed = Date.parse(asOf);
  if (!Number.isFinite(parsed)) {
    return {
      asOf,
      ageDays: null,
      level: 'Unavailable',
      detail: `Unrecognized timestamp: ${asOf}.`,
    };
  }
  const ageDays = Number(Math.max(0, (nowMs - parsed) / (1000 * 60 * 60 * 24)).toFixed(1));
  const level: DataStalenessMetric['level'] =
    ageDays <= 3 ? 'Fresh' : ageDays <= 14 ? 'Aging' : 'Stale';

  return {
    asOf,
    ageDays,
    level,
    detail: `Latest observation is ${ageDays.toFixed(1)} days old (${asOf.slice(0, 10)}).`,
  };
}

export function lookupCalibrationBin(
  probUp: number | null | undefined,
  bins: CalibrationBin[] | null | undefined
): CalibrationLookupMetric {
  if (probUp === null || probUp === undefined || !Number.isFinite(probUp) || !bins || bins.length === 0) {
    return {
      binLabel: null,
      predictedPct: null,
      realizedHitRatePct: null,
      sampleCount: 0,
      level: 'Unavailable',
      detail: 'No calibration table loaded for this model (run Colab training to populate metrics.json).',
    };
  }
  const clamped = Math.max(0, Math.min(0.9999, probUp));
  const matched =
    bins.find((b) => clamped >= b.binLow && clamped < b.binHigh) ??
    bins[bins.length - 1];

  const binLabel = `${Math.round(matched.binLow * 100)}-${Math.round(matched.binHigh * 100)}%`;
  const predictedPct = Number((clamped * 100).toFixed(1));

  if (matched.realizedHitRate === null || matched.count < 10) {
    return {
      binLabel,
      predictedPct,
      realizedHitRatePct:
        matched.realizedHitRate !== null ? Number((matched.realizedHitRate * 100).toFixed(1)) : null,
      sampleCount: matched.count,
      level: 'Sparse',
      detail: `Bin ${binLabel} has only ${matched.count} test observations; hit rate is too sparse to rely on.`,
    };
  }

  const realizedPct = Number((matched.realizedHitRate * 100).toFixed(1));
  const diff = Math.abs(realizedPct - matched.meanPredicted * 100);
  const level: CalibrationLookupMetric['level'] = diff <= 6 ? 'Aligned' : 'Divergent';

  return {
    binLabel,
    predictedPct,
    realizedHitRatePct: realizedPct,
    sampleCount: matched.count,
    level,
    detail: `In the ${binLabel} bin (n=${matched.count}), realized hit rate was ${realizedPct.toFixed(1)}%.`,
  };
}

export function computeConfidenceBreakdown(params: {
  probsUp: number[];
  consensusProbUp: number | null;
  candles: CandlePoint[];
  calibrationBins?: CalibrationBin[] | null;
  asOf?: string | null;
  nowMs?: number;
}): ConfidenceBreakdown {
  return {
    modelDisagreement: computeModelDisagreement(params.probsUp),
    volatilityRegime: computeVolatilityRegime(params.candles),
    dataStaleness: computeDataStaleness(params.asOf, params.nowMs),
    calibration: lookupCalibrationBin(params.consensusProbUp, params.calibrationBins),
  };
}

export function buildLocalUncertaintySummary(
  breakdown: ConfidenceBreakdown,
  sourceLabel: string
): string {
  const parts: string[] = [];

  if (breakdown.modelDisagreement.level === 'Single Model') {
    parts.push(`Only ${breakdown.modelDisagreement.modelCount} ${sourceLabel} input contributed a probability`);
  } else {
    parts.push(
      `${breakdown.modelDisagreement.level} model disagreement (${breakdown.modelDisagreement.spreadPct.toFixed(1)} pp spread across ${breakdown.modelDisagreement.modelCount} ${sourceLabel} inputs)`
    );
  }

  if (breakdown.volatilityRegime.ratio !== null && breakdown.volatilityRegime.currentVol20dPct !== null) {
    parts.push(
      `${breakdown.volatilityRegime.level.toLowerCase()} volatility (${breakdown.volatilityRegime.currentVol20dPct.toFixed(1)}% 20d vs ${breakdown.volatilityRegime.medianVol1YPct?.toFixed(1)}% 1Y median)`
    );
  } else {
    parts.push('unavailable volatility regime comparison');
  }

  if (breakdown.dataStaleness.ageDays !== null) {
    parts.push(
      `${breakdown.dataStaleness.level.toLowerCase()} data (${breakdown.dataStaleness.ageDays.toFixed(1)}d old)`
    );
  } else {
    parts.push('no verified observation age');
  }

  if (breakdown.calibration.realizedHitRatePct !== null && breakdown.calibration.binLabel) {
    parts.push(
      `historical calibration in the ${breakdown.calibration.binLabel} bin at ${breakdown.calibration.realizedHitRatePct.toFixed(1)}% (n=${breakdown.calibration.sampleCount})`
    );
  } else {
    parts.push('no out-of-sample calibration table loaded');
  }

  return `Uncertainty reflects ${parts[0]}, ${parts[1]}, ${parts[2]}, and ${parts[3]}.`;
}
