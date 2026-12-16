import type { CandlePoint, TechnicalIndicatorSnapshot } from '../types/market';

export function calculateSMA(values: number[], period: number): (number | null)[] {
  if (period <= 0) return values.map(() => null);
  const result: (number | null)[] = [];
  let rollingSum = 0;
  for (let i = 0; i < values.length; i++) {
    rollingSum += values[i];
    if (i >= period) {
      rollingSum -= values[i - period];
    }
    if (i >= period - 1) {
      result.push(Number((rollingSum / period).toFixed(2)));
    } else {
      result.push(null);
    }
  }
  return result;
}

export function calculateEMA(values: number[], period: number): (number | null)[] {
  if (values.length === 0 || period <= 0) return [];
  const k = 2 / (period + 1);
  const result: (number | null)[] = [];
  let ema: number | null = null;
  let sum = 0;

  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) {
      sum += values[i];
      result.push(null);
    } else if (i === period - 1) {
      sum += values[i];
      ema = sum / period;
      result.push(Number(ema.toFixed(2)));
    } else {
      ema = values[i] * k + (ema as number) * (1 - k);
      result.push(Number(ema.toFixed(2)));
    }
  }
  return result;
}

export function calculateRSI(closes: number[], period = 14): (number | null)[] {
  if (closes.length <= period) {
    return closes.map(() => null);
  }
  const result: (number | null)[] = new Array(closes.length).fill(null);
  let gainSum = 0;
  let lossSum = 0;

  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum += Math.abs(diff);
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  const rs0 = avgLoss === 0 ? 100 : avgGain / avgLoss;
  result[period] = Number((100 - 100 / (1 + rs0)).toFixed(2));

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    result[i] = Number((avgLoss === 0 ? 100 : 100 - 100 / (1 + rs)).toFixed(2));
  }

  return result;
}

export function calculateBollingerBands(
  closes: number[],
  period = 20,
  stdDevMultiplier = 2
): { upper: (number | null)[]; middle: (number | null)[]; lower: (number | null)[] } {
  const middle = calculateSMA(closes, period);
  const upper: (number | null)[] = [];
  const lower: (number | null)[] = [];

  for (let i = 0; i < closes.length; i++) {
    const mid = middle[i];
    if (mid === null) {
      upper.push(null);
      lower.push(null);
      continue;
    }
    const windowSlice = closes.slice(i - period + 1, i + 1);
    const variance =
      windowSlice.reduce((acc, v) => acc + Math.pow(v - mid, 2), 0) / period;
    const sd = Math.sqrt(variance);
    upper.push(Number((mid + stdDevMultiplier * sd).toFixed(2)));
    lower.push(Number((mid - stdDevMultiplier * sd).toFixed(2)));
  }

  return { upper, middle, lower };
}

export function calculateMACD(closes: number[]): {
  macdLine: number;
  signalLine: number;
  histogram: number;
} {
  const ema12 = calculateEMA(closes, 12);
  const ema26 = calculateEMA(closes, 26);
  const macdSeries: number[] = [];
  for (let i = 0; i < closes.length; i++) {
    const e12 = ema12[i];
    const e26 = ema26[i];
    if (e12 !== null && e26 !== null) {
      macdSeries.push(e12 - e26);
    }
  }
  if (macdSeries.length === 0) {
    return { macdLine: 0, signalLine: 0, histogram: 0 };
  }
  const signalSeries = calculateEMA(macdSeries, Math.min(9, macdSeries.length));
  const lastMacd = macdSeries[macdSeries.length - 1];
  const lastSignal = signalSeries[signalSeries.length - 1] ?? lastMacd;
  return {
    macdLine: Number(lastMacd.toFixed(2)),
    signalLine: Number(lastSignal.toFixed(2)),
    histogram: Number((lastMacd - lastSignal).toFixed(2)),
  };
}

export function calculateATR(candles: CandlePoint[], period = 14): number {
  if (candles.length < 2) return 0;
  const trueRanges: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const prevClose = candles[i - 1].close;
    const tr = Math.max(
      c.high - c.low,
      Math.abs(c.high - prevClose),
      Math.abs(c.low - prevClose)
    );
    trueRanges.push(tr);
  }
  const slice = trueRanges.slice(-period);
  const atr = slice.reduce((a, b) => a + b, 0) / slice.length;
  return Number(atr.toFixed(2));
}

export function computeTechnicalSnapshot(candles: CandlePoint[]): TechnicalIndicatorSnapshot {
  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume);
  const sma20Arr = calculateSMA(closes, 20);
  const ema50Arr = calculateEMA(closes, Math.min(50, Math.max(10, closes.length)));
  const rsiArr = calculateRSI(closes, 14);
  const bb = calculateBollingerBands(closes, 20, 2);
  const macd = calculateMACD(closes);
  const atr14 = calculateATR(candles, 14);
  const volMaArr = calculateSMA(volumes, 20);

  const lastIdx = closes.length - 1;
  const fallbackPrice = closes[lastIdx] ?? 0;

  return {
    sma20: sma20Arr[lastIdx] ?? fallbackPrice,
    ema50: ema50Arr[lastIdx] ?? fallbackPrice,
    rsi14: rsiArr[lastIdx] ?? 50,
    macdLine: macd.macdLine,
    macdSignal: macd.signalLine,
    macdHistogram: macd.histogram,
    bollingerUpper: bb.upper[lastIdx] ?? fallbackPrice * 1.04,
    bollingerMiddle: bb.middle[lastIdx] ?? fallbackPrice,
    bollingerLower: bb.lower[lastIdx] ?? fallbackPrice * 0.96,
    atr14,
    volumeMa20: volMaArr[lastIdx] ?? (volumes[lastIdx] ?? 0),
  };
}
