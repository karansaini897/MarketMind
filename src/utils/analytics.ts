import type {
  CandlePoint,
  MarketOverviewData,
  ModelForecast,
  PortfolioHolding,
  RiskMetrics,
  ScenarioInputs,
  ScenarioOutput,
  SimulatedPortfolio,
  StockSummary,
} from '../types/market';

export interface PortfolioAnalyticsResult {
  holdingsValue: number;
  cashReserve: number;
  totalValue: number;
  investedCost: number;
  totalReturnAbs: number;
  totalReturnPct: number;
  dailyChangeAbs: number;
  dailyChangePct: number;
  diversificationScore: number; // 0-100
  weightedBeta: number;
  estimatedAnnualVol: number;
  assetAllocations: {
    symbol: string;
    name: string;
    sector: string;
    value: number;
    weightPct: number;
    returnPct: number;
    dailyChangePct: number;
  }[];
  sectorAllocations: {
    sector: string;
    value: number;
    weightPct: number;
  }[];
}

export function analyzePortfolio(
  portfolio: SimulatedPortfolio,
  stockMap: Record<string, StockSummary>
): PortfolioAnalyticsResult {
  let holdingsValue = 0;
  let investedCost = 0;
  let dailyChangeAbs = 0;

  const assetRaw: {
    symbol: string;
    name: string;
    sector: string;
    value: number;
    cost: number;
    dailyChangeAbs: number;
    dailyChangePct: number;
    beta: number;
    vol: number;
  }[] = [];

  const sectorValueMap: Record<string, number> = {};

  for (const h of portfolio.holdings) {
    const stock = stockMap[h.symbol];
    if (!stock || h.quantity <= 0) continue;
    const value = h.quantity * stock.price;
    const cost = h.quantity * h.avgBuyPrice;
    const dayAbs = h.quantity * stock.change;

    holdingsValue += value;
    investedCost += cost;
    dailyChangeAbs += dayAbs;

    assetRaw.push({
      symbol: stock.symbol,
      name: stock.name,
      sector: stock.sector,
      value,
      cost,
      dailyChangeAbs: dayAbs,
      dailyChangePct: stock.changePercent,
      beta: stock.beta,
      vol: stock.volatilityAnnualized,
    });

    sectorValueMap[stock.sector] = (sectorValueMap[stock.sector] ?? 0) + value;
  }

  const totalValue = holdingsValue + portfolio.cashReserve;
  const totalReturnAbs = holdingsValue - investedCost;
  const totalReturnPct = investedCost > 0 ? (totalReturnAbs / investedCost) * 100 : 0;
  const prevHoldingsValue = holdingsValue - dailyChangeAbs;
  const dailyChangePct = prevHoldingsValue > 0 ? (dailyChangeAbs / prevHoldingsValue) * 100 : 0;

  const assetAllocations = assetRaw
    .map((item) => ({
      symbol: item.symbol,
      name: item.name,
      sector: item.sector,
      value: Number(item.value.toFixed(2)),
      weightPct: totalValue > 0 ? Number(((item.value / totalValue) * 100).toFixed(2)) : 0,
      returnPct: item.cost > 0 ? Number((((item.value - item.cost) / item.cost) * 100).toFixed(2)) : 0,
      dailyChangePct: item.dailyChangePct,
    }))
    .sort((a, b) => b.value - a.value);

  const sectorAllocations = Object.entries(sectorValueMap)
    .map(([sector, value]) => ({
      sector,
      value: Number(value.toFixed(2)),
      weightPct: holdingsValue > 0 ? Number(((value / holdingsValue) * 100).toFixed(2)) : 0,
    }))
    .sort((a, b) => b.value - a.value);

  const sectorWeights = sectorAllocations.map((s) => s.weightPct / 100);
  const hhi = sectorWeights.reduce((acc, w) => acc + w * w, 0);
  const rawDiversification = sectorAllocations.length === 0 ? 0 : (1 - hhi) * 100;
  const countBonus = Math.min(20, assetAllocations.length * 3.5);
  const diversificationScore =
    assetAllocations.length === 0
      ? 0
      : Math.round(Math.min(98, Math.max(12, rawDiversification * 0.9 + countBonus)));

  const weightedBeta =
    holdingsValue > 0
      ? Number(
          assetRaw.reduce((acc, a) => acc + a.beta * (a.value / holdingsValue), 0).toFixed(2)
        )
      : 0;

  const estimatedAnnualVol =
    holdingsValue > 0
      ? Number(
          (
            assetRaw.reduce((acc, a) => acc + a.vol * (a.value / holdingsValue), 0) *
            (1 - Math.min(0.28, sectorAllocations.length * 0.04))
          ).toFixed(2)
        )
      : 0;

  return {
    holdingsValue: Number(holdingsValue.toFixed(2)),
    cashReserve: Number(portfolio.cashReserve.toFixed(2)),
    totalValue: Number(totalValue.toFixed(2)),
    investedCost: Number(investedCost.toFixed(2)),
    totalReturnAbs: Number(totalReturnAbs.toFixed(2)),
    totalReturnPct: Number(totalReturnPct.toFixed(2)),
    dailyChangeAbs: Number(dailyChangeAbs.toFixed(2)),
    dailyChangePct: Number(dailyChangePct.toFixed(2)),
    diversificationScore,
    weightedBeta,
    estimatedAnnualVol,
    assetAllocations,
    sectorAllocations,
  };
}

export function detectModelDisagreement(models: ModelForecast[]): {
  hasDisagreement: boolean;
  spreadPct: number;
  bullishCount: number;
  bearishCount: number;
  neutralCount: number;
  summary: string;
} {
  if (models.length === 0) {
    return {
      hasDisagreement: false,
      spreadPct: 0,
      bullishCount: 0,
      bearishCount: 0,
      neutralCount: 0,
      summary: 'No models loaded.',
    };
  }
  const estimates = models.map((m) => m.centralEstimate);
  const minEst = Math.min(...estimates);
  const maxEst = Math.max(...estimates);
  const avgEst = estimates.reduce((a, b) => a + b, 0) / estimates.length;
  const spreadPct = avgEst > 0 ? Number((((maxEst - minEst) / avgEst) * 100).toFixed(2)) : 0;

  const bullishCount = models.filter((m) => m.predictedDirection === 'Bullish').length;
  const bearishCount = models.filter((m) => m.predictedDirection === 'Bearish').length;
  const neutralCount = models.filter((m) => m.predictedDirection === 'Neutral').length;

  const mixedDirections = bullishCount > 0 && bearishCount > 0;
  const hasDisagreement = mixedDirections || spreadPct >= 2.8;

  const summary = hasDisagreement
    ? `Model disagreement detected: forecasts span ${spreadPct.toFixed(1)}% across architectures (${bullishCount} bullish, ${neutralCount} neutral, ${bearishCount} bearish), signaling elevated sensitivity to regime assumptions.`
    : `Models show directional alignment (${bullishCount} bullish, ${neutralCount} neutral, ${bearishCount} bearish) with a contained ${spreadPct.toFixed(1)}% target dispersion.`;

  return {
    hasDisagreement,
    spreadPct,
    bullishCount,
    bearishCount,
    neutralCount,
    summary,
  };
}

const SECTOR_SENSITIVITIES: Record<
  string,
  { rateBeta: number; inflationBeta: number; oilBeta: number; fxBeta: number; volBeta: number }
> = {
  Banking: { rateBeta: -0.028, inflationBeta: -0.75, oilBeta: -0.08, fxBeta: -0.25, volBeta: -0.14 },
  IT: { rateBeta: -0.014, inflationBeta: -0.35, oilBeta: -0.02, fxBeta: 0.68, volBeta: -0.09 },
  Energy: { rateBeta: -0.012, inflationBeta: 0.25, oilBeta: 0.26, fxBeta: 0.12, volBeta: -0.08 },
  Auto: { rateBeta: -0.032, inflationBeta: -0.85, oilBeta: -0.22, fxBeta: -0.15, volBeta: -0.15 },
  FMCG: { rateBeta: -0.008, inflationBeta: -0.55, oilBeta: -0.11, fxBeta: -0.05, volBeta: -0.04 },
  Infrastructure: { rateBeta: -0.026, inflationBeta: -0.45, oilBeta: -0.12, fxBeta: -0.1, volBeta: -0.12 },
  Telecom: { rateBeta: -0.018, inflationBeta: -0.3, oilBeta: -0.04, fxBeta: -0.15, volBeta: -0.07 },
  Pharma: { rateBeta: -0.006, inflationBeta: -0.2, oilBeta: -0.03, fxBeta: 0.45, volBeta: -0.03 },
};

export function runHypotheticalScenario(
  inputs: ScenarioInputs,
  stocks: StockSummary[],
  holdings: PortfolioHolding[],
  cashReserve: number
): ScenarioOutput {
  const sectorMap: Record<string, number[]> = {};
  const stockImpacts = stocks.map((stock) => {
    const sens = SECTOR_SENSITIVITIES[stock.sector] ?? {
      rateBeta: -0.018,
      inflationBeta: -0.45,
      oilBeta: -0.08,
      fxBeta: 0.0,
      volBeta: -0.1,
    };

    const rateImpact = (inputs.interestRateBpsDelta / 25) * sens.rateBeta * 25;
    const inflationImpact = inputs.inflationDeltaPct * sens.inflationBeta;
    const oilImpact = (inputs.crudeOilDeltaPct / 10) * sens.oilBeta * 10;
    const fxImpact = inputs.usdInrDeltaPct * sens.fxBeta;
    const volImpact = (inputs.volatilityShockPct / 10) * sens.volBeta * 10;
    const marketImpact = inputs.niftyShockPct * stock.beta;
    const tiltBoost = inputs.sectorTilt === stock.sector ? 2.4 : 0;

    const rawDelta =
      rateImpact + inflationImpact + oilImpact + fxImpact + volImpact + marketImpact + tiltBoost;
    const clampedDelta = Number(Math.max(-42, Math.min(42, rawDelta)).toFixed(2));
    const simulatedPrice = Number((stock.price * (1 + clampedDelta / 100)).toFixed(2));

    if (!sectorMap[stock.sector]) sectorMap[stock.sector] = [];
    sectorMap[stock.sector].push(clampedDelta);

    return {
      symbol: stock.symbol,
      name: stock.name,
      sector: stock.sector,
      baselinePrice: stock.price,
      simulatedPrice,
      deltaPct: clampedDelta,
    };
  });

  const impactBySymbol = Object.fromEntries(stockImpacts.map((s) => [s.symbol, s]));
  let baselineHoldings = 0;
  let simulatedHoldings = 0;

  for (const h of holdings) {
    const imp = impactBySymbol[h.symbol];
    if (!imp) continue;
    baselineHoldings += h.quantity * imp.baselinePrice;
    simulatedHoldings += h.quantity * imp.simulatedPrice;
  }

  const baselinePortfolioValue = Number((baselineHoldings + cashReserve).toFixed(2));
  const simulatedPortfolioValue = Number((simulatedHoldings + cashReserve).toFixed(2));
  const portfolioDeltaPct =
    baselinePortfolioValue > 0
      ? Number(
          (((simulatedPortfolioValue - baselinePortfolioValue) / baselinePortfolioValue) * 100).toFixed(
            2
          )
        )
      : 0;

  const benchmarkDeltaPct = Number(
    (
      inputs.niftyShockPct -
      inputs.interestRateBpsDelta * 0.012 -
      inputs.inflationDeltaPct * 0.65 -
      inputs.crudeOilDeltaPct * 0.05 -
      inputs.volatilityShockPct * 0.04
    ).toFixed(2)
  );

  const sectorImpacts = Object.entries(sectorMap)
    .map(([sector, deltas]) => ({
      sector,
      deltaPct: Number((deltas.reduce((a, b) => a + b, 0) / deltas.length).toFixed(2)),
    }))
    .sort((a, b) => b.deltaPct - a.deltaPct);

  const bestSector = sectorImpacts[0];
  const worstSector = sectorImpacts[sectorImpacts.length - 1];

  const narrative = `Under this hypothetical shock (Rates ${inputs.interestRateBpsDelta >= 0 ? '+' : ''}${inputs.interestRateBpsDelta} bps, Crude ${inputs.crudeOilDeltaPct >= 0 ? '+' : ''}${inputs.crudeOilDeltaPct}%, NIFTY ${inputs.niftyShockPct >= 0 ? '+' : ''}${inputs.niftyShockPct}%), the simulated portfolio shifts by ${portfolioDeltaPct >= 0 ? '+' : ''}${portfolioDeltaPct}%. ${bestSector ? `${bestSector.sector} shows the highest resilience (${bestSector.deltaPct >= 0 ? '+' : ''}${bestSector.deltaPct}%)` : ''}${worstSector ? ` while ${worstSector.sector} experiences the steepest pressure (${worstSector.deltaPct >= 0 ? '+' : ''}${worstSector.deltaPct}%)` : ''}.`;

  return {
    baselinePortfolioValue,
    simulatedPortfolioValue,
    portfolioDeltaPct,
    benchmarkDeltaPct,
    stockImpacts,
    sectorImpacts,
    narrative,
  };
}

/* ============================================================================
 * NORMALIZED COMPARISON SERIES (Base 100)
 * ========================================================================== */
export interface NormalizedSeriesItem {
  id: string;
  label: string;
  points: { date: string; value: number; rawClose: number }[];
  totalReturnPct: number;
}

export function buildNormalizedSeries(
  entries: { id: string; label: string; candles: CandlePoint[] }[],
  pointsCount = 65
): NormalizedSeriesItem[] {
  return entries
    .map((entry) => {
      const sliced = entry.candles.slice(-pointsCount);
      if (sliced.length === 0) {
        return { id: entry.id, label: entry.label, points: [], totalReturnPct: 0 };
      }
      const base = sliced[0].close || 1;
      const points = sliced.map((c) => ({
        date: c.time,
        value: Number(((c.close / base) * 100).toFixed(2)),
        rawClose: c.close,
      }));
      const totalReturnPct = Number(
        (((sliced[sliced.length - 1].close - base) / base) * 100).toFixed(2)
      );
      return { id: entry.id, label: entry.label, points, totalReturnPct };
    })
    .filter((item) => item.points.length > 0);
}

/* ============================================================================
 * SIGNALS WORTH WATCHING (Deterministic Market Intelligence Insights)
 * ========================================================================== */
export interface MarketSignalObservation {
  id: string;
  instrument: string;
  route: string;
  strength: 'Strong' | 'Moderate' | 'Weak';
  whatHappened: string;
  whyItMatters: string;
}

export function deriveSignalsWorthWatching(
  overview: MarketOverviewData,
  stocks: StockSummary[]
): MarketSignalObservation[] {
  const sortedByMove = [...stocks].sort(
    (a, b) => Math.abs(b.changePercent) - Math.abs(a.changePercent)
  );
  const topUnusual =
    stocks.find((s) => s.isUnusualVolume) ?? sortedByMove[0] ?? stocks[0];
  const leadingSector = [...overview.sectors].sort(
    (a, b) => b.changePercent - a.changePercent
  )[0];
  const laggingSector = [...overview.sectors].sort(
    (a, b) => a.changePercent - b.changePercent
  )[0];
  const highVolStock = [...stocks].sort(
    (a, b) => b.volatilityAnnualized - a.volatilityAnnualized
  )[0];

  const adRatio = (
    overview.breadth.advancing / Math.max(1, overview.breadth.declining)
  ).toFixed(2);

  return [
    {
      id: 'sig-unusual-vol',
      instrument: topUnusual.symbol,
      route: `/stocks/${topUnusual.symbol}`,
      strength: topUnusual.isUnusualVolume ? 'Strong' : 'Moderate',
      whatHappened: `${topUnusual.symbol} moved ${topUnusual.changePercent >= 0 ? '+' : ''}${topUnusual.changePercent}% on ${(topUnusual.volume / topUnusual.avgVolume).toFixed(2)}x average volume.`,
      whyItMatters:
        'Elevated volume participation often indicates institutional repositioning rather than thin intraday noise.',
    },
    {
      id: 'sig-sector-rot',
      instrument: `${leadingSector.name} vs ${laggingSector.name}`,
      route: `/explorer?sector=${encodeURIComponent(leadingSector.name)}`,
      strength: 'Strong',
      whatHappened: `${leadingSector.name} (+${leadingSector.changePercent}%) outperformed ${laggingSector.name} (${laggingSector.changePercent}%) by ${(leadingSector.changePercent - laggingSector.changePercent).toFixed(2)}%.`,
      whyItMatters:
        'Cross-sector dispersion remains elevated, favoring selective sector factor exposure over broad beta.',
    },
    {
      id: 'sig-breadth',
      instrument: 'NIFTY 50 Breadth',
      route: '/markets?index=nifty50',
      strength: Number(adRatio) > 1.25 ? 'Moderate' : 'Weak',
      whatHappened: `Advance-to-decline ratio holds at ${adRatio}x (${overview.breadth.advancing} advancing vs ${overview.breadth.declining} declining).`,
      whyItMatters:
        'Constructive breadth indicates index gains are supported by broad constituent participation.',
    },
    {
      id: 'sig-vol-disp',
      instrument: highVolStock.symbol,
      route: `/models?symbol=${highVolStock.symbol}`,
      strength: 'Moderate',
      whatHappened: `${highVolStock.symbol} exhibits ${highVolStock.volatilityAnnualized}% annualized volatility with model target dispersion.`,
      whyItMatters:
        'Higher volatility widens prediction uncertainty cones and increases sensitivity to macro assumptions.',
    },
  ];
}

/* ============================================================================
 * PORTFOLIO RISK PROFILE & CONTEXTUAL ALERTS
 * ========================================================================== */
export interface ContextualRiskAlert {
  id: string;
  asset: string;
  severity: 'High' | 'Moderate' | 'Low';
  whatChanged: string;
  whyItMatters: string;
  evidence: string;
}

export function computePortfolioRiskProfile(
  portfolio: SimulatedPortfolio,
  stockMap: Record<string, StockSummary>,
  candleMap: Record<string, CandlePoint[]>
): { metrics: RiskMetrics; alerts: ContextualRiskAlert[] } {
  const analytics = analyzePortfolio(portfolio, stockMap);
  const holdings = portfolio.holdings.filter((h) => stockMap[h.symbol] && h.quantity > 0);

  if (holdings.length === 0) {
    return {
      metrics: {
        symbol: portfolio.name,
        historicalVolatility: 0,
        maxDrawdown: 0,
        beta: 0,
        var95Daily: 0,
        cvar95Daily: 0,
        sharpeRatio: 0,
        sortinoRatio: 0,
        marketSensitivity: 'All-Cash Defensive Position',
        drawdownSeries: [
          { date: '2026-10-01', drawdown: 0 },
          { date: '2026-12-16', drawdown: 0 },
        ],
        returnDistribution: [{ bucket: '0..1%', frequency: 1, isTail: false }],
        riskContributions: [{ factor: 'Cash Reserve (Uninvested)', sharePercent: 100 }],
        interpretation:
          'Active simulated portfolio holds 100% cash with zero equity market drawdown exposure.',
      },
      alerts: [],
    };
  }

  const refLen = Math.min(...holdings.map((h) => (candleMap[h.symbol] ?? []).length));
  const portfolioValues: { date: string; value: number }[] = [];

  for (let i = 0; i < refLen; i++) {
    let val = portfolio.cashReserve;
    let date = '';
    for (const h of holdings) {
      const c = candleMap[h.symbol][i];
      date = c.time;
      val += h.quantity * c.close;
    }
    portfolioValues.push({ date, value: val });
  }

  const returns: number[] = [];
  for (let i = 1; i < portfolioValues.length; i++) {
    returns.push(
      (portfolioValues[i].value - portfolioValues[i - 1].value) / portfolioValues[i - 1].value
    );
  }

  let peak = portfolioValues[0].value;
  let maxDd = 0;
  const drawdownSeries: { date: string; drawdown: number }[] = [];
  for (let i = 0; i < portfolioValues.length; i++) {
    if (portfolioValues[i].value > peak) peak = portfolioValues[i].value;
    const dd = ((portfolioValues[i].value - peak) / peak) * 100;
    if (dd < maxDd) maxDd = dd;
    if (i % 5 === 0 || i === portfolioValues.length - 1) {
      drawdownSeries.push({ date: portfolioValues[i].date, drawdown: Number(dd.toFixed(2)) });
    }
  }

  const meanRet = returns.reduce((a, b) => a + b, 0) / Math.max(1, returns.length);
  const variance =
    returns.reduce((acc, r) => acc + Math.pow(r - meanRet, 2), 0) / Math.max(1, returns.length);
  const dailyStd = Math.sqrt(variance);
  const annVol = Number((dailyStd * Math.sqrt(252) * 100).toFixed(2));
  const annRet = meanRet * 252;
  const sharpeRatio = Number(((annRet - 0.065) / Math.max(0.04, dailyStd * Math.sqrt(252))).toFixed(2));
  const downside = returns.filter((r) => r < 0);
  const downsideStd = Math.sqrt(
    downside.reduce((acc, r) => acc + r * r, 0) / Math.max(1, downside.length)
  );
  const sortinoRatio = Number(
    ((annRet - 0.065) / Math.max(0.04, downsideStd * Math.sqrt(252))).toFixed(2)
  );

  const sortedReturns = [...returns].sort((a, b) => a - b);
  const varIdx = Math.max(0, Math.floor(sortedReturns.length * 0.05));
  const var95Daily = Number((Math.abs(sortedReturns[varIdx] ?? 0) * 100).toFixed(2));
  const tailSlice = sortedReturns.slice(0, Math.max(1, varIdx));
  const cvar95Daily = Number(
    ((Math.abs(tailSlice.reduce((a, b) => a + b, 0) / tailSlice.length)) * 100).toFixed(2)
  );

  const buckets = [
    { label: '<-3%', min: -1, max: -0.03, isTail: true },
    { label: '-3..-2%', min: -0.03, max: -0.02, isTail: true },
    { label: '-2..-1%', min: -0.02, max: -0.01, isTail: false },
    { label: '-1..0%', min: -0.01, max: 0, isTail: false },
    { label: '0..1%', min: 0, max: 0.01, isTail: false },
    { label: '1..2%', min: 0.01, max: 0.02, isTail: false },
    { label: '2..3%', min: 0.02, max: 0.03, isTail: false },
    { label: '>3%', min: 0.03, max: 1, isTail: false },
  ];
  const returnDistribution = buckets.map((b) => ({
    bucket: b.label,
    frequency: returns.filter((r) => r >= b.min && r < b.max).length,
    isTail: b.isTail,
  }));

  const riskContributions = analytics.sectorAllocations.slice(0, 4).map((s) => ({
    factor: `${s.sector} Sector Exposure`,
    sharePercent: Math.round(s.weightPct),
  }));

  const alerts: ContextualRiskAlert[] = [];
  const topSector = analytics.sectorAllocations[0];
  if (topSector && topSector.weightPct >= 35) {
    alerts.push({
      id: 'alert-sector-conc',
      asset: topSector.sector,
      severity: topSector.weightPct >= 48 ? 'High' : 'Moderate',
      whatChanged: `${topSector.sector} represents ${topSector.weightPct.toFixed(1)}% of invested equity value.`,
      whyItMatters:
        'Single-sector concentration amplifies sensitivity to regulatory or macro shocks specific to that industry.',
      evidence: `Diversification score: ${analytics.diversificationScore}/100 across ${analytics.sectorAllocations.length} sectors.`,
    });
  }
  if (analytics.weightedBeta >= 1.1) {
    alerts.push({
      id: 'alert-beta',
      asset: portfolio.name,
      severity: 'Moderate',
      whatChanged: `Weighted equity beta stands at ${analytics.weightedBeta.toFixed(2)} vs NIFTY 50.`,
      whyItMatters:
        'Portfolio swings are projected to exceed broad index moves during risk-off sessions.',
      evidence: `Estimated 1Y portfolio volatility: ${annVol}% · 1D VaR (95%): -${var95Daily}%.`,
    });
  }
  const highVolHolding = holdings
    .map((h) => stockMap[h.symbol])
    .sort((a, b) => b.volatilityAnnualized - a.volatilityAnnualized)[0];
  if (highVolHolding && highVolHolding.volatilityAnnualized >= 24) {
    alerts.push({
      id: 'alert-vol-holding',
      asset: highVolHolding.symbol,
      severity: 'High',
      whatChanged: `${highVolHolding.symbol} carries ${highVolHolding.volatilityAnnualized}% annualized simulated volatility.`,
      whyItMatters:
        'High-volatility constituents contribute disproportionately to portfolio tail drawdown.',
      evidence: `Latest session move: ${highVolHolding.changePercent >= 0 ? '+' : ''}${highVolHolding.changePercent}%.`,
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      id: 'alert-balanced',
      asset: portfolio.name,
      severity: 'Low',
      whatChanged: 'Portfolio factor exposure remains within balanced thresholds.',
      whyItMatters: 'Cross-sector allocation limits single-theme drawdown vulnerability.',
      evidence: `Diversification score ${analytics.diversificationScore}/100 · Beta ${analytics.weightedBeta.toFixed(2)}.`,
    });
  }

  return {
    metrics: {
      symbol: portfolio.name,
      historicalVolatility: annVol,
      maxDrawdown: Number(maxDd.toFixed(2)),
      beta: analytics.weightedBeta,
      var95Daily,
      cvar95Daily,
      sharpeRatio,
      sortinoRatio,
      marketSensitivity:
        analytics.weightedBeta >= 1.15
          ? 'High Market Sensitivity (Pro-cyclical)'
          : analytics.weightedBeta <= 0.85
            ? 'Defensive Portfolio Posture'
            : 'Balanced Benchmark Sensitivity',
      drawdownSeries,
      returnDistribution,
      riskContributions,
      interpretation: `Weighted simulated volatility of ${annVol}% with ${analytics.sectorAllocations.length} active sectors and ${analytics.diversificationScore}/100 diversification score.`,
    },
    alerts,
  };
}

/* ============================================================================
 * DETERMINISTIC WHAT-IF TRAJECTORY CONE (Scenario Simulator)
 * ========================================================================== */
export interface ScenarioPathPoint {
  step: string;
  base: number;
  bull: number;
  bear: number;
  shocked: number;
}

export function buildWhatIfTrajectory(
  baseValue: number,
  annualVolPct: number,
  shockDeltaPct: number,
  horizonDays: number
): ScenarioPathPoint[] {
  const steps = 12;
  const volScale = (annualVolPct / 100) * Math.sqrt(horizonDays / 252);
  const points: ScenarioPathPoint[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const sqrtT = Math.sqrt(t);
    const base = Number((baseValue * (1 + 0.04 * (horizonDays / 252) * t)).toFixed(0));
    const bull = Number((base * (1 + volScale * 1.15 * sqrtT)).toFixed(0));
    const bear = Number((base * (1 - volScale * 1.15 * sqrtT)).toFixed(0));
    const shocked = Number((baseValue * (1 + (shockDeltaPct / 100) * t)).toFixed(0));

    points.push({
      step: i === 0 ? 'T0' : `T+${Math.round((horizonDays * i) / steps)}d`,
      base,
      bull,
      bear,
      shocked,
    });
  }
  return points;
}
