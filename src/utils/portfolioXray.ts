import type { CandlePoint, PortfolioHolding, StockSummary } from '../types/market';

export interface CsvImportResult {
  holdings: PortfolioHolding[];
  errors: string[];
  skipped: number;
}

export function generateSamplePortfolioCsv(): string {
  return [
    'symbol,quantity,avg_price',
    'RELIANCE,15,2840',
    'HDFCBANK,25,1690',
    'INFY,20,1795',
    'TCS,10,3980',
    'ICICIBANK,30,1210',
  ].join('\n');
}

export function parseHoldingsCsv(
  rawText: string,
  knownSymbols?: Set<string>
): CsvImportResult {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { holdings: [], errors: ['CSV is empty.'], skipped: 0 };
  }

  const startIdx = /symbol|ticker/i.test(lines[0]) ? 1 : 0;
  const holdings: PortfolioHolding[] = [];
  const errors: string[] = [];
  let skipped = 0;

  for (let i = startIdx; i < lines.length; i++) {
    const parts = lines[i].split(',').map((p) => p.trim().replace(/^["']|["']$/g, ''));
    if (parts.length < 3) {
      errors.push(`Row ${i + 1}: expected "symbol,quantity,avg_price".`);
      skipped += 1;
      continue;
    }
    const symbol = parts[0].toUpperCase().replace(/\.NS$/i, '');
    const quantity = Number(parts[1]);
    const avgBuyPrice = Number(parts[2]);

    if (!/^[A-Z0-9&-]{1,20}$/.test(symbol)) {
      errors.push(`Row ${i + 1}: invalid symbol "${parts[0]}".`);
      skipped += 1;
      continue;
    }
    if (knownSymbols && knownSymbols.size > 0 && !knownSymbols.has(symbol)) {
      errors.push(`Row ${i + 1}: symbol "${symbol}" is not in the loaded NIFTY 50 universe.`);
      skipped += 1;
      continue;
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      errors.push(`Row ${i + 1}: quantity must be a positive number.`);
      skipped += 1;
      continue;
    }
    if (!Number.isFinite(avgBuyPrice) || avgBuyPrice <= 0) {
      errors.push(`Row ${i + 1}: average price must be a positive number.`);
      skipped += 1;
      continue;
    }

    const existing = holdings.find((h) => h.symbol === symbol);
    if (existing) {
      const totalQty = existing.quantity + quantity;
      existing.avgBuyPrice = Number(
        ((existing.quantity * existing.avgBuyPrice + quantity * avgBuyPrice) / totalQty).toFixed(2)
      );
      existing.quantity = totalQty;
    } else {
      holdings.push({ symbol, quantity, avgBuyPrice: Number(avgBuyPrice.toFixed(2)) });
    }
  }

  return { holdings, errors, skipped };
}

export interface VarianceContribution {
  symbol: string;
  sector: string;
  weightPct: number;
  varianceSharePct: number;
  standaloneVolPct: number;
}

export interface CorrelationCluster {
  pair: [string, string];
  correlation: number;
  label: string;
}

export interface ShockReplay {
  id: '2008' | '2020' | '2022';
  name: string;
  period: string;
  approximateNiftyDropPct: number;
  estimatedPortfolioDropPct: number;
  estimatedLossInr: number;
  note: string;
}

export interface PortfolioXrayReport {
  totalEquityValue: number;
  portfolioAnnualVolPct: number;
  effectiveHoldingsCount: number;
  topSector: { sector: string; weightPct: number };
  varianceContributions: VarianceContribution[];
  highCorrelationClusters: CorrelationCluster[];
  shockReplays: ShockReplay[];
  singleBiggestRisk: string;
}

function dailyReturns(candles: CandlePoint[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const prev = candles[i - 1].close;
    const curr = candles[i].close;
    if (prev > 0 && Number.isFinite(curr)) out.push((curr - prev) / prev);
  }
  return out;
}

function mean(arr: number[]): number {
  return arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}

const SHOCK_SCENARIOS: Array<{
  id: '2008' | '2020' | '2022';
  name: string;
  period: string;
  niftyDrop: number;
  sectorMult: Record<string, number>;
  note: string;
}> = [
  {
    id: '2008',
    name: '2008 Global Financial Crisis (Approx.)',
    period: 'Jan 2008 to Oct 2008',
    niftyDrop: -51,
    sectorMult: { Banking: 1.22, 'Financial Services': 1.25, Realty: 1.4, Metals: 1.3, IT: 0.9, FMCG: 0.55, Pharma: 0.6 },
    note: 'Approximate beta-scaled replay of peak systemic equity drawdown.',
  },
  {
    id: '2020',
    name: '2020 COVID Liquidity Shock (Approx.)',
    period: 'Feb 2020 to Mar 2020',
    niftyDrop: -38,
    sectorMult: { Banking: 1.18, Auto: 1.15, Energy: 1.1, IT: 0.78, Pharma: 0.45, FMCG: 0.65 },
    note: 'Approximate rapid drawdown replay with defensive pharma/FMCG cushioning.',
  },
  {
    id: '2022',
    name: '2022 Rate-Tightening Pullback (Approx.)',
    period: 'Jan 2022 to Jun 2022',
    niftyDrop: -17,
    sectorMult: { IT: 1.65, Consumer: 1.1, Banking: 0.85, Energy: 0.7, Auto: 0.8, Pharma: 0.9 },
    note: 'Approximate growth-multiple compression scenario led by rate-sensitive IT.',
  },
];

export function computePortfolioXray(
  holdings: PortfolioHolding[],
  stockMap: Record<string, StockSummary>,
  candleMap: Record<string, CandlePoint[]>
): PortfolioXrayReport {
  const enriched = holdings
    .map((h) => {
      const stk = stockMap[h.symbol.toUpperCase()];
      if (!stk) return null;
      const value = h.quantity * stk.price;
      const rets = dailyReturns(candleMap[h.symbol.toUpperCase()] ?? []).slice(-90);
      return { holding: h, stock: stk, value, rets };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const totalEquityValue = enriched.reduce((acc, x) => acc + x.value, 0);
  if (enriched.length === 0 || totalEquityValue <= 0) {
    return {
      totalEquityValue: 0,
      portfolioAnnualVolPct: 0,
      effectiveHoldingsCount: 0,
      topSector: { sector: 'None', weightPct: 0 },
      varianceContributions: [],
      highCorrelationClusters: [],
      shockReplays: [],
      singleBiggestRisk: 'Add holdings to analyze variance contribution and concentration risks.',
    };
  }

  const weights = enriched.map((x) => x.value / totalEquityValue);
  const hhi = weights.reduce((acc, w) => acc + w * w, 0);
  const effectiveHoldingsCount = Number((hhi > 0 ? 1 / hhi : 0).toFixed(1));

  // Build covariance matrix across aligned trailing window
  const n = enriched.length;
  const minLen = Math.min(...enriched.map((x) => x.rets.length));
  const cov: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  const corr: number[][] = Array.from({ length: n }, () => Array(n).fill(0));

  for (let i = 0; i < n; i++) {
    const ri = enriched[i].rets.slice(-Math.max(10, minLen));
    const mi = mean(ri);
    for (let j = i; j < n; j++) {
      const rj = enriched[j].rets.slice(-Math.max(10, minLen));
      const len = Math.min(ri.length, rj.length);
      const mj = mean(rj);
      let sum = 0;
      let vi = 0;
      let vj = 0;
      for (let k = 0; k < len; k++) {
        const di = ri[k] - mi;
        const dj = rj[k] - mj;
        sum += di * dj;
        vi += di * di;
        vj += dj * dj;
      }
      const c = len > 1 ? sum / (len - 1) : 0;
      cov[i][j] = c;
      cov[j][i] = c;
      const r = vi > 0 && vj > 0 ? c / Math.sqrt((vi / Math.max(1, len - 1)) * (vj / Math.max(1, len - 1))) : i === j ? 1 : 0;
      corr[i][j] = Number(Math.max(-1, Math.min(1, r)).toFixed(2));
      corr[j][i] = corr[i][j];
    }
  }

  let portVar = 0;
  const marginal = Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    let rowSum = 0;
    for (let j = 0; j < n; j++) {
      rowSum += cov[i][j] * weights[j];
    }
    marginal[i] = rowSum;
    portVar += weights[i] * rowSum;
  }

  const portfolioAnnualVolPct = Number((Math.sqrt(Math.max(0, portVar)) * Math.sqrt(252) * 100).toFixed(2));

  const varianceContributions: VarianceContribution[] = enriched
    .map((x, i) => {
      const rawShare = portVar > 0 ? ((weights[i] * marginal[i]) / portVar) * 100 : weights[i] * 100;
      return {
        symbol: x.stock.symbol,
        sector: x.stock.sector,
        weightPct: Number((weights[i] * 100).toFixed(1)),
        varianceSharePct: Number(Math.max(0, rawShare).toFixed(1)),
        standaloneVolPct: Number((Math.sqrt(Math.max(0, cov[i][i])) * Math.sqrt(252) * 100).toFixed(1)),
      };
    })
    .sort((a, b) => b.varianceSharePct - a.varianceSharePct);

  // High correlation pairs (|r| >= 0.45)
  const highCorrelationClusters: CorrelationCluster[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const c = corr[i][j];
      if (Math.abs(c) >= 0.45) {
        highCorrelationClusters.push({
          pair: [enriched[i].stock.symbol, enriched[j].stock.symbol],
          correlation: c,
          label:
            c >= 0.7 ? 'Tightly coupled' : c >= 0.45 ? 'Moderately correlated' : 'Inverse hedge',
        });
      }
    }
  }
  highCorrelationClusters.sort((a, b) => Math.abs(b.correlation) - Math.abs(a.correlation));

  // Sector concentration
  const sectorTotals: Record<string, number> = {};
  for (const x of enriched) {
    sectorTotals[x.stock.sector] = (sectorTotals[x.stock.sector] ?? 0) + x.value;
  }
  const topSectorEntry = Object.entries(sectorTotals).sort((a, b) => b[1] - a[1])[0] ?? ['None', 0];
  const topSector = {
    sector: topSectorEntry[0],
    weightPct: Number(((topSectorEntry[1] / totalEquityValue) * 100).toFixed(1)),
  };

  // Approximate historical shock replays
  const shockReplays: ShockReplay[] = SHOCK_SCENARIOS.map((sc) => {
    let weightedDrop = 0;
    for (let i = 0; i < n; i++) {
      const stk = enriched[i].stock;
      const mult = sc.sectorMult[stk.sector] ?? stk.beta ?? 1;
      const stockDrop = Math.max(-78, Math.min(-4, sc.niftyDrop * mult));
      weightedDrop += weights[i] * stockDrop;
    }
    const roundedDrop = Number(weightedDrop.toFixed(1));
    return {
      id: sc.id,
      name: sc.name,
      period: sc.period,
      approximateNiftyDropPct: sc.niftyDrop,
      estimatedPortfolioDropPct: roundedDrop,
      estimatedLossInr: Math.round((totalEquityValue * roundedDrop) / 100),
      note: sc.note,
    };
  });

  // Plain-language single biggest risk
  const topVar = varianceContributions[0];
  let singleBiggestRisk = `Portfolio concentration is relatively balanced (${effectiveHoldingsCount} effective positions).`;
  if (topVar && topVar.varianceSharePct >= 35) {
    singleBiggestRisk = `${topVar.symbol} drives ${topVar.varianceSharePct}% of total portfolio variance despite holding ${topVar.weightPct}% of equity capital.`;
  } else if (topSector.weightPct >= 40) {
    singleBiggestRisk = `${topSector.sector} accounts for ${topSector.weightPct}% of equity exposure, creating single-sector drawdown sensitivity.`;
  } else if (highCorrelationClusters.length > 0) {
    const topPair = highCorrelationClusters[0];
    singleBiggestRisk = `${topPair.pair[0]} and ${topPair.pair[1]} show ${topPair.correlation.toFixed(2)} realized correlation, reducing diversification during selloffs.`;
  }

  return {
    totalEquityValue,
    portfolioAnnualVolPct,
    effectiveHoldingsCount,
    topSector,
    varianceContributions,
    highCorrelationClusters: highCorrelationClusters.slice(0, 6),
    shockReplays,
    singleBiggestRisk,
  };
}
