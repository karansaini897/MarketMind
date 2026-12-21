import type { CandlePoint } from '../types/market';

export type QuantStrategyId =
  | 'momentum'
  | 'mean_reversion'
  | 'vol_regime'
  | 'naive'
  | 'buy_hold';

export interface EquityPoint {
  date: string;
  equity: number; // starts at 100
  drawdownPct: number; // negative or 0
  position: number; // 0 (cash) or 1 (long)
}

export interface StrategyBacktestResult {
  id: QuantStrategyId;
  name: string;
  family: string;
  description: string;
  caveat: string;
  cagrPct: number;
  totalReturnPct: number;
  annualizedVolPct: number;
  sharpeRatio: number;
  maxDrawdownPct: number;
  hitRatePct: number;
  turnoverTrades: number;
  latestSignal: 'Long' | 'Cash / Neutral';
  beatsBuyHold: boolean;
  equityCurve: EquityPoint[];
  worstDrawdownWindow: {
    peakDate: string;
    troughDate: string;
    drawdownPct: number;
    note: string;
  };
}

export interface BacktestOptions {
  txCostBps?: number; // default 10 bps = 0.1% per side
  riskFreeRatePct?: number; // default 6.5% annualized (India T-bill proxy)
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function stdev(values: number[]): number {
  if (values.length < 2) return 0;
  const m = mean(values);
  const v = values.reduce((acc, x) => acc + (x - m) ** 2, 0) / (values.length - 1);
  return Math.sqrt(v);
}

/**
 * Pure, no-lookahead walk-forward position generator.
 * Position decided at end of bar (t-1) is applied strictly to return from (t-1) -> t.
 */
function computeDesiredPosition(
  id: QuantStrategyId,
  closes: number[],
  idx: number
): number {
  if (id === 'buy_hold') return 1;
  if (idx < 25) return 0;

  if (id === 'naive') {
    // Last-value persistence: stay invested if prior day's return was positive
    return closes[idx] >= closes[idx - 1] ? 1 : 0;
  }

  if (id === 'momentum') {
    // Classic 12-1 style adapted to daily bars: skip most recent 5 sessions to avoid short-term reversal
    const lookback = Math.min(idx, 126);
    const skip = Math.min(5, Math.floor(lookback / 4));
    const endIdx = idx - skip;
    const startIdx = Math.max(0, idx - lookback);
    if (endIdx <= startIdx || closes[startIdx] <= 0) return 0;
    const momRet = (closes[endIdx] - closes[startIdx]) / closes[startIdx];
    return momRet > 0 ? 1 : 0;
  }

  if (id === 'mean_reversion') {
    // 20-day z-score mean reversion: long when stretched below -0.75 sigma, exit above +0.5 sigma
    const window = closes.slice(Math.max(0, idx - 19), idx + 1);
    const m = mean(window);
    const s = stdev(window);
    if (s <= 0) return 0;
    const z = (closes[idx] - m) / s;
    if (z <= -0.75) return 1;
    if (z >= 0.5) return 0;
    return closes[idx] < m ? 1 : 0;
  }

  // Volatility-regime filter: stay long only when 20d realized vol <= 1.15x 60d realized vol and above 50d mean
  const ret20: number[] = [];
  for (let k = Math.max(1, idx - 19); k <= idx; k++) {
    if (closes[k - 1] > 0) ret20.push((closes[k] - closes[k - 1]) / closes[k - 1]);
  }
  const ret60: number[] = [];
  for (let k = Math.max(1, idx - 59); k <= idx; k++) {
    if (closes[k - 1] > 0) ret60.push((closes[k] - closes[k - 1]) / closes[k - 1]);
  }
  const vol20 = stdev(ret20);
  const vol60 = Math.max(1e-6, stdev(ret60));
  const maWindow = closes.slice(Math.max(0, idx - 49), idx + 1);
  const ma50 = mean(maWindow);
  return vol20 <= vol60 * 1.15 && closes[idx] >= ma50 ? 1 : 0;
}

const STRATEGY_META: Record<
  QuantStrategyId,
  { name: string; family: string; description: string; caveat: string }
> = {
  momentum: {
    name: 'Momentum (12-1)',
    family: 'Trend Following',
    description:
      'Goes long when trailing medium-term return (skipping the last 5 sessions) is positive; holds cash otherwise.',
    caveat: 'Suffers sharp whipsaws during sudden regime reversals and sideways chop.',
  },
  mean_reversion: {
    name: 'Mean Reversion (20d Z-Score)',
    family: 'Contrarian',
    description:
      'Buys pullbacks below the 20-day moving mean when z-score drops, exiting into strength.',
    caveat: 'Gets run over in persistent downtrends ("catching falling knives") and lags strong breakouts.',
  },
  vol_regime: {
    name: 'Volatility-Regime Filter',
    family: 'Risk-Managed',
    description:
      'Participates only when realized 20-day volatility is calm relative to 60-day baseline and price is above its 50-day mean.',
    caveat: 'Re-enters late after V-shaped recoveries and can miss early rebound gains.',
  },
  naive: {
    name: 'Naive Baseline (Persistence)',
    family: 'Benchmark Control',
    description:
      'Follows yesterday’s sign strictly: long after an up day, cash after a down day. Included to expose turnover drag.',
    caveat: 'High transaction costs and zero predictive edge beyond daily autocorrelation.',
  },
  buy_hold: {
    name: 'Buy & Hold',
    family: 'Passive Benchmark',
    description:
      '100% invested across the full test window after the initial entry cost. The baseline every active rule must beat.',
    caveat: 'Bears full peak-to-trough market drawdown with zero downside throttling.',
  },
};

export function runWalkForwardBacktest(
  candles: CandlePoint[],
  strategyId: QuantStrategyId,
  options: BacktestOptions = {}
): StrategyBacktestResult {
  const txCostRate = (options.txCostBps ?? 10) / 10_000;
  const rfAnnual = (options.riskFreeRatePct ?? 6.5) / 100;
  const meta = STRATEGY_META[strategyId];

  const validCandles = candles.filter((c) => Number.isFinite(c.close) && c.close > 0);
  const closes = validCandles.map((c) => c.close);

  const warmup = Math.min(26, Math.max(1, Math.floor(closes.length * 0.12)));
  const testLen = closes.length - warmup;

  if (testLen < 5) {
    return {
      id: strategyId,
      ...meta,
      cagrPct: 0,
      totalReturnPct: 0,
      annualizedVolPct: 0,
      sharpeRatio: 0,
      maxDrawdownPct: 0,
      hitRatePct: 0,
      turnoverTrades: 0,
      latestSignal: 'Cash / Neutral',
      beatsBuyHold: false,
      equityCurve: [],
      worstDrawdownWindow: {
        peakDate: validCandles[0]?.time ?? 'N/A',
        troughDate: validCandles[validCandles.length - 1]?.time ?? 'N/A',
        drawdownPct: 0,
        note: 'Insufficient history for walk-forward evaluation.',
      },
    };
  }

  let equity = 100;
  let peakEquity = 100;
  let peakDate = validCandles[warmup].time;
  let worstDd = 0;
  let worstPeakDate = peakDate;
  let worstTroughDate = peakDate;

  let prevPosition = 0;
  let turnoverTrades = 0;
  let activeDays = 0;
  let hitDays = 0;

  const dailyReturns: number[] = [];
  const curve: EquityPoint[] = [
    { date: validCandles[warmup].time, equity: 100, drawdownPct: 0, position: 0 },
  ];

  for (let t = warmup + 1; t < closes.length; t++) {
    // Strictly decided at t - 1 (no lookahead into bar t)
    const position =
      strategyId === 'buy_hold' ? 1 : computeDesiredPosition(strategyId, closes, t - 1);

    const grossAssetRet = (closes[t] - closes[t - 1]) / closes[t - 1];
    const tradeSize = Math.abs(position - prevPosition);
    if (tradeSize > 0) turnoverTrades += 1;

    const cost = tradeSize * txCostRate;
    const netRet = position * grossAssetRet - cost;
    dailyReturns.push(netRet);

    if (position > 0) {
      activeDays += 1;
      if (grossAssetRet > 0) hitDays += 1;
    }

    equity *= 1 + netRet;
    if (equity > peakEquity) {
      peakEquity = equity;
      peakDate = validCandles[t].time;
    }
    const ddPct = peakEquity > 0 ? ((equity - peakEquity) / peakEquity) * 100 : 0;
    if (ddPct < worstDd) {
      worstDd = ddPct;
      worstPeakDate = peakDate;
      worstTroughDate = validCandles[t].time;
    }

    curve.push({
      date: validCandles[t].time,
      equity: Number(equity.toFixed(2)),
      drawdownPct: Number(ddPct.toFixed(2)),
      position,
    });

    prevPosition = position;
  }

  const totalReturnPct = Number(((equity / 100 - 1) * 100).toFixed(2));
  const years = Math.max(1 / 252, dailyReturns.length / 252);
  const cagrPct = Number(((Math.pow(Math.max(0.01, equity / 100), 1 / years) - 1) * 100).toFixed(2));
  const dailyStd = stdev(dailyReturns);
  const annualizedVolPct = Number((dailyStd * Math.sqrt(252) * 100).toFixed(2));
  const dailyRf = rfAnnual / 252;
  const excessMean = mean(dailyReturns) - dailyRf;
  const sharpeRatio =
    dailyStd > 0 ? Number(((excessMean / dailyStd) * Math.sqrt(252)).toFixed(2)) : 0;
  const hitRatePct = activeDays > 0 ? Number(((hitDays / activeDays) * 100).toFixed(1)) : 0;

  const latestPos =
    strategyId === 'buy_hold'
      ? 1
      : computeDesiredPosition(strategyId, closes, closes.length - 1);

  return {
    id: strategyId,
    ...meta,
    cagrPct,
    totalReturnPct,
    annualizedVolPct,
    sharpeRatio,
    maxDrawdownPct: Number(Math.abs(worstDd).toFixed(2)),
    hitRatePct,
    turnoverTrades,
    latestSignal: latestPos > 0 ? 'Long' : 'Cash / Neutral',
    beatsBuyHold: false,
    equityCurve: curve,
    worstDrawdownWindow: {
      peakDate: worstPeakDate,
      troughDate: worstTroughDate,
      drawdownPct: Number(Math.abs(worstDd).toFixed(2)),
      note:
        Math.abs(worstDd) < 0.5
          ? 'Strategy stayed largely flat or avoided material pullbacks in this sample.'
          : `${meta.caveat} Largest slide ran ${worstPeakDate} to ${worstTroughDate}.`,
    },
  };
}

export function runAllBacktests(
  candles: CandlePoint[],
  options: BacktestOptions = {}
): StrategyBacktestResult[] {
  const ids: QuantStrategyId[] = [
    'momentum',
    'mean_reversion',
    'vol_regime',
    'naive',
    'buy_hold',
  ];
  const results = ids.map((id) => runWalkForwardBacktest(candles, id, options));
  const bh = results.find((r) => r.id === 'buy_hold');
  const bhRet = bh?.totalReturnPct ?? 0;
  return results.map((r) => ({
    ...r,
    beatsBuyHold: r.id !== 'buy_hold' && r.totalReturnPct > bhRet,
  }));
}

export interface VolatilityConeResult {
  spot: number;
  horizonDays: number;
  dailyVol: number;
  annualizedVolPct: number;
  expectedLow: number;
  expectedHigh: number;
  halfWidthPct: number;
}

/**
 * Pure volatility-band calculator: 1-sigma range scaled by sqrt(horizonDays).
 */
export function computeVolatilityCone(
  closes: number[],
  horizonDays: number,
  lookback = 60
): VolatilityConeResult {
  const valid = closes.filter((c) => Number.isFinite(c) && c > 0);
  const spot = valid[valid.length - 1] ?? 0;
  const rets: number[] = [];
  for (let i = 1; i < valid.length; i++) {
    rets.push((valid[i] - valid[i - 1]) / valid[i - 1]);
  }
  const trailing = rets.slice(-lookback);
  const dailyVol = Math.max(0.004, stdev(trailing));
  const sigma = dailyVol * Math.sqrt(Math.max(1, horizonDays));
  const halfWidth = spot * sigma;
  return {
    spot,
    horizonDays,
    dailyVol,
    annualizedVolPct: Number((dailyVol * Math.sqrt(252) * 100).toFixed(2)),
    expectedLow: Number(Math.max(0, spot - halfWidth).toFixed(2)),
    expectedHigh: Number((spot + halfWidth).toFixed(2)),
    halfWidthPct: Number((sigma * 100).toFixed(2)),
  };
}
