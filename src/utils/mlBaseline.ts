import type { CandlePoint, ConfidenceTier, Direction, PredictionHorizon } from '../types/market';
import type { MlForecastEntry, MlForecastResult } from '../services/providers/mlProvider';
import { mapHorizonToMlKey } from '../services/providers/mlProvider';
import { runAllBacktests } from './backtest';

/**
 * Deterministic, noise-free rule baseline consensus used whenever trained ML
 * artifacts (/models/*.json) are absent, invalid, or do not cover a ticker.
 * Uses the exact same five transparent rules from src/utils/backtest.ts.
 */
export function buildBaselineConsensus(
  symbol: string,
  horizon: PredictionHorizon,
  candles: CandlePoint[]
): MlForecastResult {
  const asOf = candles[candles.length - 1]?.time ?? 'N/A';
  const results = runAllBacktests(candles, { txCostBps: 10 });
  const buyHold = results.find((r) => r.id === 'buy_hold');

  const models: MlForecastEntry[] = results.map((r) => {
    const isLong = r.latestSignal === 'Long';
    const hitRate = Math.max(0.4, Math.min(0.62, r.hitRatePct / 100));
    // Always conservative around 0.50: baseline signals are directional flags, not calibrated ML probs.
    const probUp = Number(
      (
        r.id === 'buy_hold'
          ? 0.53
          : isLong
            ? Math.max(0.51, Math.min(0.58, hitRate || 0.53))
            : Math.min(0.49, Math.max(0.42, 1 - (hitRate || 0.52)))
      ).toFixed(4)
    );
    const direction: Direction =
      probUp >= 0.52 ? 'Bullish' : probUp <= 0.48 ? 'Bearish' : 'Neutral';
    const confidence: ConfidenceTier =
      Math.abs(probUp - 0.5) >= 0.06 ? 'Moderate' : 'Low';

    return {
      modelKey: r.id,
      modelLabel: r.name,
      family: `Rule · ${r.family}`,
      probUp,
      direction,
      confidence,
      asOf,
      topFeatures: [],
      source: 'baseline',
      beatsBaseline: r.id === 'buy_hold' ? null : r.beatsBuyHold,
      beatsBuyHold:
        r.id === 'buy_hold'
          ? null
          : buyHold
            ? r.cagrPct > buyHold.cagrPct
            : r.beatsBuyHold,
      testAccuracy: r.hitRatePct > 0 ? Number((r.hitRatePct / 100).toFixed(4)) : null,
      testRocAuc: null,
      testBrier: null,
    };
  });

  const meanProb =
    models.length > 0
      ? Number((models.reduce((acc, m) => acc + m.probUp, 0) / models.length).toFixed(4))
      : 0.5;
  const consensusDirection: Direction =
    meanProb >= 0.52 ? 'Bullish' : meanProb <= 0.48 ? 'Bearish' : 'Neutral';

  return {
    symbol: symbol.toUpperCase(),
    horizon,
    mlHorizon: mapHorizonToMlKey(horizon),
    available: false,
    source: 'baseline',
    status: 'missing',
    trainedAt: null,
    consensusProbUp: meanProb,
    consensusDirection,
    consensusConfidence: 'Low',
    models,
  };
}
