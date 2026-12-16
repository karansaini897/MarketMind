import type {
  ModelForecast,
  PortfolioHolding,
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

  // Diversification score based on Herfindahl-Hirschman Index (HHI) across sectors + holdings count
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
