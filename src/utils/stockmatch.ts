export type MatchRiskTolerance = 'Low' | 'Moderate' | 'High';
export type MatchHorizon = '1W' | '1M' | '3M' | '6M+';
export type MatchStyle = 'Growth' | 'Stable' | 'Dividend';
export type MatchCapTier = 'Large Cap' | 'Mid Cap' | 'Small Cap';
export type MatchRiskClass = 'Low' | 'Moderate' | 'Elevated' | 'High';
export type MatchComponentKey = 'sector' | 'risk' | 'horizon' | 'style' | 'capTier';

export interface StockMatchWeights {
  sector: number;
  risk: number;
  horizon: number;
  style: number;
  capTier: number;
}

export interface StockMatchPreferences {
  sectors: string[];
  riskTolerance: MatchRiskTolerance;
  horizon: MatchHorizon;
  styles: MatchStyle[];
  capTiers: MatchCapTier[];
  weights: StockMatchWeights;
}

export interface StockMatchFeatures {
  symbol: string;
  name: string;
  sector: string;
  capTier: MatchCapTier;
  price: number;
  avgVolume20d: number | null;
  trailingReturn1M: number | null;
  trailingReturn3M: number | null;
  trailingReturn6M: number | null;
  trailingReturn1Y: number | null;
  realizedVol60d: number | null;
  beta: number | null;
  maxDrawdown1Y: number | null;
  trailingDividendYield: number | null; // percentage e.g. 1.5 => 1.5%, null when unavailable
  source: 'live' | 'delayed' | 'seed';
}

export interface StockMatchComponent {
  key: MatchComponentKey;
  label: string;
  score: number; // 0..100 raw component alignment
  weight: number; // normalized 0..1 across active components
  weightedPoints: number; // score * weight (sums to matchScore)
  contribution: number; // signed deviation from neutral 50: (score - 50) * weight
  detail: string;
}

export interface StockMatchAlternative {
  kind: 'same_sector_diff_risk' | 'same_risk_diff_sector' | 'dividend_or_low_vol';
  label: string;
  symbol: string;
  sector: string;
  riskClass: MatchRiskClass;
  matchScore: number;
  metricLabel: string;
}

export interface StockMatchResult {
  symbol: string;
  name: string;
  sector: string;
  capTier: MatchCapTier;
  price: number;
  source: 'live' | 'delayed' | 'seed';
  matchScore: number; // rounded 0..100
  rawScore: number; // float for deterministic tie-breaking
  components: StockMatchComponent[];
  riskClass: MatchRiskClass;
  growthProxy: number; // 0..100
  stabilityProxy: number; // 0..100
  dividendFit: number | null; // null when trailing yield unavailable
  trailingDividendYield: number | null;
  realizedVol60d: number | null;
  beta: number | null;
  maxDrawdown1Y: number | null;
  trailingReturn3M: number | null;
  trailingReturn6M: number | null;
  trailingReturn1Y: number | null;
  exclusions: string[];
  excluded: boolean;
}

export const DEFAULT_STOCKMATCH_WEIGHTS: StockMatchWeights = {
  sector: 0.25,
  risk: 0.25,
  horizon: 0.15,
  style: 0.25,
  capTier: 0.1,
};

export const DEFAULT_STOCKMATCH_PREFERENCES: StockMatchPreferences = {
  sectors: [],
  riskTolerance: 'Moderate',
  horizon: '3M',
  styles: ['Growth', 'Stable'],
  capTiers: ['Large Cap', 'Mid Cap'],
  weights: { ...DEFAULT_STOCKMATCH_WEIGHTS },
};

function clamp(v: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, v));
}

export function normalizeWeights(
  weights: StockMatchWeights,
  excludedKeys: MatchComponentKey[] = []
): Record<MatchComponentKey, number> {
  const keys: MatchComponentKey[] = ['sector', 'risk', 'horizon', 'style', 'capTier'];
  const excludedSet = new Set(excludedKeys);
  const sanitized: Record<MatchComponentKey, number> = {
    sector: 0,
    risk: 0,
    horizon: 0,
    style: 0,
    capTier: 0,
  };

  let sum = 0;
  for (const k of keys) {
    if (excludedSet.has(k)) {
      sanitized[k] = 0;
      continue;
    }
    const raw = Number(weights[k]);
    const val = Number.isFinite(raw) && raw > 0 ? raw : 0;
    sanitized[k] = val;
    sum += val;
  }

  if (sum <= 0) {
    const active = keys.filter((k) => !excludedSet.has(k));
    const share = active.length > 0 ? 1 / active.length : 0;
    for (const k of active) sanitized[k] = share;
    return sanitized;
  }

  for (const k of keys) {
    sanitized[k] = sanitized[k] / sum;
  }
  return sanitized;
}

export function classifyRisk(
  realizedVol60d: number | null,
  beta: number | null
): MatchRiskClass {
  const vol = realizedVol60d ?? 22;
  const b = beta ?? 1.0;
  const riskIndex = vol * 0.72 + b * 14;
  if (riskIndex < 27) return 'Low';
  if (riskIndex < 35) return 'Moderate';
  if (riskIndex < 44) return 'Elevated';
  return 'High';
}

export function computeGrowthProxy(features: StockMatchFeatures): number {
  const r3 = features.trailingReturn3M;
  const r6 = features.trailingReturn6M;
  const r1y = features.trailingReturn1Y;
  const r1 = features.trailingReturn1M;

  const parts: Array<{ val: number; w: number }> = [];
  if (r1y !== null && Number.isFinite(r1y)) parts.push({ val: clamp(50 + r1y * 1.4), w: 0.4 });
  if (r6 !== null && Number.isFinite(r6)) parts.push({ val: clamp(50 + r6 * 1.9), w: 0.35 });
  if (r3 !== null && Number.isFinite(r3)) parts.push({ val: clamp(50 + r3 * 2.4), w: 0.2 });
  if (r1 !== null && Number.isFinite(r1)) parts.push({ val: clamp(50 + r1 * 3.0), w: 0.05 });

  if (parts.length === 0) return 50;
  const wSum = parts.reduce((a, p) => a + p.w, 0);
  const score = parts.reduce((a, p) => a + p.val * p.w, 0) / wSum;
  return Number(clamp(score).toFixed(1));
}

export function computeStabilityProxy(features: StockMatchFeatures): number {
  const vol = features.realizedVol60d;
  const dd = features.maxDrawdown1Y;
  const volScore = vol !== null && Number.isFinite(vol) ? clamp(100 - (vol - 10) * 2.6) : 50;
  const ddScore = dd !== null && Number.isFinite(dd) ? clamp(100 - dd * 2.1) : 50;
  return Number(clamp(volScore * 0.58 + ddScore * 0.42).toFixed(1));
}

export function computeDividendFit(trailingDividendYield: number | null): number | null {
  if (trailingDividendYield === null || !Number.isFinite(trailingDividendYield)) {
    return null;
  }
  // 0% -> 15, 1.5% -> 52.5, 3.0% -> 90, >=3.5% -> 100
  return Number(clamp(15 + trailingDividendYield * 25).toFixed(1));
}

function scoreRiskFit(
  tolerance: MatchRiskTolerance,
  vol: number | null,
  beta: number | null
): { score: number; detail: string } {
  const v = vol ?? 22;
  const b = beta ?? 1.0;

  if (tolerance === 'Low') {
    const volFit = clamp(100 - Math.max(0, v - 16) * 4.2);
    const betaFit = clamp(100 - Math.max(0, b - 0.9) * 65);
    return {
      score: Number((volFit * 0.6 + betaFit * 0.4).toFixed(1)),
      detail: `Vol ${v.toFixed(1)}%, beta ${b.toFixed(2)} vs Low target (vol <= 18%)`,
    };
  }
  if (tolerance === 'Moderate') {
    const volDist = Math.abs(v - 22);
    const betaDist = Math.abs(b - 1.0);
    const volFit = clamp(100 - volDist * 3.6);
    const betaFit = clamp(100 - betaDist * 55);
    return {
      score: Number((volFit * 0.6 + betaFit * 0.4).toFixed(1)),
      detail: `Vol ${v.toFixed(1)}%, beta ${b.toFixed(2)} vs Moderate band (~22% vol)`,
    };
  }
  // High tolerance accepts higher volatility and beta without heavy penalty
  const volFit = v >= 18 ? clamp(88 + (Math.min(v, 38) - 18) * 0.6) : clamp(65 + v * 1.1);
  const betaFit = clamp(72 + Math.min(b, 1.6) * 16);
  return {
    score: Number(clamp(volFit * 0.6 + betaFit * 0.4).toFixed(1)),
    detail: `Vol ${v.toFixed(1)}%, beta ${b.toFixed(2)} vs High tolerance band`,
  };
}

function scoreHorizonFit(
  horizon: MatchHorizon,
  vol: number | null,
  avgVolume20d: number | null
): { score: number; detail: string } {
  const v = vol ?? 22;
  const volRaw = avgVolume20d ?? 0;
  // Log liquidity score: 100k shares -> ~45, 1M -> ~72, 5M+ -> ~96
  const liqScore =
    volRaw > 0 ? clamp(20 + Math.log10(Math.max(1000, volRaw)) * 18 - 42) : 55;

  if (horizon === '1W') {
    const lowVol = clamp(100 - Math.max(0, v - 14) * 3.5);
    return {
      score: Number((liqScore * 0.55 + lowVol * 0.45).toFixed(1)),
      detail: `Short 1W favors liquidity & lower vol (${v.toFixed(1)}%)`,
    };
  }
  if (horizon === '1M') {
    const lowVol = clamp(100 - Math.max(0, v - 16) * 2.8);
    return {
      score: Number((liqScore * 0.4 + lowVol * 0.6).toFixed(1)),
      detail: `1M horizon balances liquidity & volatility (${v.toFixed(1)}%)`,
    };
  }
  if (horizon === '3M') {
    const modVol = clamp(100 - Math.max(0, v - 22) * 2.1);
    return {
      score: Number((liqScore * 0.25 + modVol * 0.75).toFixed(1)),
      detail: `3M horizon tolerates moderate vol (${v.toFixed(1)}%)`,
    };
  }
  // 6M+ tolerates higher realized volatility well
  const longVol = clamp(96 - Math.max(0, v - 32) * 1.8);
  return {
    score: Number((liqScore * 0.15 + longVol * 0.85).toFixed(1)),
    detail: `6M+ horizon absorbs swing vol (${v.toFixed(1)}%)`,
  };
}

export function scoreStockMatch(
  features: StockMatchFeatures,
  prefs: StockMatchPreferences
): StockMatchResult {
  const exclusions: string[] = [];
  if (prefs.sectors.length > 0 && !prefs.sectors.includes(features.sector)) {
    exclusions.push(`Sector "${features.sector}" is outside your selected sectors.`);
  }
  if (prefs.capTiers.length > 0 && !prefs.capTiers.includes(features.capTier)) {
    exclusions.push(`Cap tier "${features.capTier}" is outside your selected cap tiers.`);
  }

  const growthProxy = computeGrowthProxy(features);
  const stabilityProxy = computeStabilityProxy(features);
  const dividendFit = computeDividendFit(features.trailingDividendYield);
  const riskClass = classifyRisk(features.realizedVol60d, features.beta);

  // Sector score
  const sectorScore =
    prefs.sectors.length === 0 ? 75 : prefs.sectors.includes(features.sector) ? 100 : 10;
  const sectorDetail =
    prefs.sectors.length === 0
      ? `All sectors open (${features.sector})`
      : prefs.sectors.includes(features.sector)
        ? `Matches selected sector ${features.sector}`
        : `${features.sector} not selected`;

  // Cap tier score
  const capScore =
    prefs.capTiers.length === 0 ? 75 : prefs.capTiers.includes(features.capTier) ? 100 : 10;
  const capDetail =
    prefs.capTiers.length === 0
      ? `All cap tiers open (${features.capTier})`
      : prefs.capTiers.includes(features.capTier)
        ? `Matches ${features.capTier}`
        : `${features.capTier} not selected`;

  // Risk & Horizon scores
  const riskEval = scoreRiskFit(prefs.riskTolerance, features.realizedVol60d, features.beta);
  const horizonEval = scoreHorizonFit(prefs.horizon, features.realizedVol60d, features.avgVolume20d);

  // Style fit: exclude Dividend sub-score when trailingDividendYield is null (never score zero!)
  const activeStyles = prefs.styles.length > 0 ? prefs.styles : (['Growth', 'Stable'] as MatchStyle[]);
  const styleScores: Array<{ label: string; score: number }> = [];
  for (const st of activeStyles) {
    if (st === 'Growth') styleScores.push({ label: 'Growth', score: growthProxy });
    if (st === 'Stable') styleScores.push({ label: 'Stable', score: stabilityProxy });
    if (st === 'Dividend' && dividendFit !== null) {
      styleScores.push({ label: 'Dividend', score: dividendFit });
    }
  }

  const excludedComponentKeys: MatchComponentKey[] = [];
  let styleScore = 50;
  let styleDetail = 'Dividend yield unavailable; style excluded from weighting';

  if (styleScores.length === 0) {
    // Only Dividend was selected and yield is unknown -> exclude style component entirely and renormalize
    excludedComponentKeys.push('style');
  } else {
    styleScore = Number(
      (styleScores.reduce((a, s) => a + s.score, 0) / styleScores.length).toFixed(1)
    );
    const omittedDiv = activeStyles.includes('Dividend') && dividendFit === null;
    styleDetail =
      styleScores.map((s) => `${s.label} ${Math.round(s.score)}`).join(' · ') +
      (omittedDiv ? ' (Dividend yield N/A, excluded)' : '');
  }

  const normWeights = normalizeWeights(prefs.weights, excludedComponentKeys);

  const rawComponents: Array<{
    key: MatchComponentKey;
    label: string;
    score: number;
    detail: string;
  }> = [
    { key: 'sector', label: 'Sector Fit', score: sectorScore, detail: sectorDetail },
    { key: 'risk', label: 'Risk Fit', score: riskEval.score, detail: riskEval.detail },
    { key: 'horizon', label: 'Horizon Fit', score: horizonEval.score, detail: horizonEval.detail },
    { key: 'style', label: 'Style Fit', score: styleScore, detail: styleDetail },
    { key: 'capTier', label: 'Cap Tier Fit', score: capScore, detail: capDetail },
  ];

  const components: StockMatchComponent[] = rawComponents
    .filter((c) => !excludedComponentKeys.includes(c.key))
    .map((c) => {
      const w = normWeights[c.key];
      const weightedPoints = Number((c.score * w).toFixed(2));
      const contribution = Number(((c.score - 50) * w).toFixed(1));
      return {
        key: c.key,
        label: c.label,
        score: c.score,
        weight: Number(w.toFixed(4)),
        weightedPoints,
        contribution,
        detail: c.detail,
      };
    });

  const rawScore = Number(components.reduce((acc, c) => acc + c.weightedPoints, 0).toFixed(4));
  const matchScore = Math.round(clamp(rawScore, 0, 100));

  return {
    symbol: features.symbol,
    name: features.name,
    sector: features.sector,
    capTier: features.capTier,
    price: features.price,
    source: features.source,
    matchScore,
    rawScore,
    components,
    riskClass,
    growthProxy,
    stabilityProxy,
    dividendFit,
    trailingDividendYield: features.trailingDividendYield,
    realizedVol60d: features.realizedVol60d,
    beta: features.beta,
    maxDrawdown1Y: features.maxDrawdown1Y,
    trailingReturn3M: features.trailingReturn3M,
    trailingReturn6M: features.trailingReturn6M,
    trailingReturn1Y: features.trailingReturn1Y,
    exclusions,
    excluded: exclusions.length > 0,
  };
}

export function rankStockMatches(
  featureList: StockMatchFeatures[],
  prefs: StockMatchPreferences
): {
  matches: StockMatchResult[];
  excluded: StockMatchResult[];
  all: StockMatchResult[];
} {
  const all = featureList.map((f) => scoreStockMatch(f, prefs));
  const sorter = (a: StockMatchResult, b: StockMatchResult) => {
    if (b.rawScore !== a.rawScore) return b.rawScore - a.rawScore;
    return a.symbol.localeCompare(b.symbol);
  };
  const matches = all.filter((r) => !r.excluded).sort(sorter);
  const excluded = all.filter((r) => r.excluded).sort(sorter);
  return { matches, excluded, all: [...matches, ...excluded] };
}

export function diagnoseBlockingFilter(
  featureList: StockMatchFeatures[],
  prefs: StockMatchPreferences
): { filterName: string; message: string } | null {
  if (featureList.length === 0) {
    return { filterName: 'universe', message: 'No stock data available to rank.' };
  }
  const hasSector = prefs.sectors.length > 0;
  const hasCap = prefs.capTiers.length > 0;
  if (!hasSector && !hasCap) return null;

  const sectorMatches = hasSector
    ? featureList.filter((f) => prefs.sectors.includes(f.sector)).length
    : featureList.length;
  const capMatches = hasCap
    ? featureList.filter((f) => prefs.capTiers.includes(f.capTier)).length
    : featureList.length;

  if (capMatches === 0) {
    return {
      filterName: 'Cap Tier',
      message: `No stock matches: relax Cap Tier (${prefs.capTiers.join(', ')}).`,
    };
  }
  if (sectorMatches === 0) {
    return {
      filterName: 'Sectors',
      message: `No stock matches: relax Sectors (${prefs.sectors.join(', ')}).`,
    };
  }
  // Both pass individually, so the combination blocks all matches
  return {
    filterName: 'Sectors + Cap Tier',
    message: `No stock matches: relax Sectors (${prefs.sectors.join(', ')}) or Cap Tier (${prefs.capTiers.join(', ')}).`,
  };
}

export function findMatchAlternatives(
  target: StockMatchResult,
  pool: StockMatchResult[]
): StockMatchAlternative[] {
  const others = pool.filter((r) => r.symbol !== target.symbol);
  const alts: StockMatchAlternative[] = [];
  const used = new Set<string>();

  // 1. Same sector, different risk class (fallback: different risk class)
  const sameSectorDiffRisk =
    others.find((r) => r.sector === target.sector && r.riskClass !== target.riskClass) ??
    others.find((r) => r.riskClass !== target.riskClass);
  if (sameSectorDiffRisk) {
    used.add(sameSectorDiffRisk.symbol);
    const exact = sameSectorDiffRisk.sector === target.sector;
    alts.push({
      kind: 'same_sector_diff_risk',
      label: exact ? 'Same sector, different risk' : 'Different risk profile',
      symbol: sameSectorDiffRisk.symbol,
      sector: sameSectorDiffRisk.sector,
      riskClass: sameSectorDiffRisk.riskClass,
      matchScore: sameSectorDiffRisk.matchScore,
      metricLabel: `${sameSectorDiffRisk.riskClass} risk`,
    });
  }

  // 2. Same risk class, different sector (fallback: different sector)
  const sameRiskDiffSector =
    others.find(
      (r) => !used.has(r.symbol) && r.riskClass === target.riskClass && r.sector !== target.sector
    ) ?? others.find((r) => !used.has(r.symbol) && r.sector !== target.sector);
  if (sameRiskDiffSector) {
    used.add(sameRiskDiffSector.symbol);
    const exact = sameRiskDiffSector.riskClass === target.riskClass;
    alts.push({
      kind: 'same_risk_diff_sector',
      label: exact ? 'Same risk, other sector' : 'Other sector option',
      symbol: sameRiskDiffSector.symbol,
      sector: sameRiskDiffSector.sector,
      riskClass: sameRiskDiffSector.riskClass,
      matchScore: sameRiskDiffSector.matchScore,
      metricLabel: sameRiskDiffSector.sector,
    });
  }

  // 3. Higher dividend (if known) or lower volatility variant
  const divCandidates = others
    .filter(
      (r) =>
        !used.has(r.symbol) &&
        r.trailingDividendYield !== null &&
        r.trailingDividendYield > (target.trailingDividendYield ?? 0)
    )
    .sort((a, b) => (b.trailingDividendYield ?? 0) - (a.trailingDividendYield ?? 0));

  if (divCandidates[0]) {
    const pick = divCandidates[0];
    used.add(pick.symbol);
    alts.push({
      kind: 'dividend_or_low_vol',
      label: 'Higher dividend yield',
      symbol: pick.symbol,
      sector: pick.sector,
      riskClass: pick.riskClass,
      matchScore: pick.matchScore,
      metricLabel: `Yield ${pick.trailingDividendYield?.toFixed(2)}%`,
    });
  } else {
    const lowVolPick = [...others]
      .filter((r) => !used.has(r.symbol) && r.realizedVol60d !== null)
      .sort((a, b) => (a.realizedVol60d ?? 999) - (b.realizedVol60d ?? 999))[0];
    if (lowVolPick) {
      used.add(lowVolPick.symbol);
      alts.push({
        kind: 'dividend_or_low_vol',
        label: 'Lower volatility variant',
        symbol: lowVolPick.symbol,
        sector: lowVolPick.sector,
        riskClass: lowVolPick.riskClass,
        matchScore: lowVolPick.matchScore,
        metricLabel: `Vol ${lowVolPick.realizedVol60d?.toFixed(1)}%`,
      });
    }
  }

  return alts;
}
