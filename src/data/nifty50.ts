import type { CandlePoint, Direction, StockSummary } from '../types/market';

export interface Nifty50Meta {
  seed: number;
  symbol: string;
  name: string;
  sector: string;
  industry: string;
  marketCapCr: number;
  refPrice: number;
  annualVol: number;
  avgVolume: number;
  beta: number;
  peRatio: number;
  description: string;
}

/**
 * Additional 36 NIFTY 50 constituents (paired with the 14 core stocks in seed.ts = 50 total).
 * Metadata and fallback reference prices are used ONLY when the live market feed is unavailable.
 */
export const ADDITIONAL_NIFTY50_META: Nifty50Meta[] = [
  { seed: 201, symbol: 'KOTAKBANK', name: 'Kotak Mahindra Bank Ltd.', sector: 'Banking', industry: 'Private Sector Banking', marketCapCr: 356000, refPrice: 1790, annualVol: 0.19, avgVolume: 4800000, beta: 0.98, peRatio: 20.1, description: 'Full-service Indian private bank covering retail banking, corporate credit, and asset management.' },
  { seed: 202, symbol: 'INDUSINDBK', name: 'IndusInd Bank Ltd.', sector: 'Banking', industry: 'Private Sector Banking', marketCapCr: 108000, refPrice: 1380, annualVol: 0.27, avgVolume: 5100000, beta: 1.28, peRatio: 12.6, description: 'Private sector lender with commercial vehicle financing, microfinance, and consumer banking.' },
  { seed: 203, symbol: 'BAJFINANCE', name: 'Bajaj Finance Ltd.', sector: 'Banking', industry: 'Consumer Finance NBFC', marketCapCr: 432000, refPrice: 7020, annualVol: 0.25, avgVolume: 1400000, beta: 1.18, peRatio: 28.4, description: 'Large deposit-taking NBFC focused on consumer durables, SME lending, and digital credit.' },
  { seed: 204, symbol: 'BAJAJFINSV', name: 'Bajaj Finserv Ltd.', sector: 'Banking', industry: 'Financial Services Holding', marketCapCr: 268000, refPrice: 1680, annualVol: 0.23, avgVolume: 1600000, beta: 1.14, peRatio: 31.2, description: 'Holding company spanning general insurance, life insurance, and consumer finance.' },
  { seed: 205, symbol: 'HDFCLIFE', name: 'HDFC Life Insurance Co.', sector: 'Banking', industry: 'Life Insurance', marketCapCr: 148000, refPrice: 690, annualVol: 0.21, avgVolume: 3100000, beta: 0.88, peRatio: 82.0, description: 'Private life insurer offering protection, annuity, and savings products.' },
  { seed: 206, symbol: 'SBILIFE', name: 'SBI Life Insurance Co.', sector: 'Banking', industry: 'Life Insurance', marketCapCr: 162000, refPrice: 1610, annualVol: 0.2, avgVolume: 1600000, beta: 0.82, peRatio: 74.5, description: 'Life insurance franchise leveraging the extensive State Bank of India distribution network.' },
  { seed: 207, symbol: 'SHRIRAMFIN', name: 'Shriram Finance Ltd.', sector: 'Banking', industry: 'Vehicle & Retail NBFC', marketCapCr: 112000, refPrice: 2980, annualVol: 0.26, avgVolume: 1850000, beta: 1.15, peRatio: 14.3, description: 'Commercial vehicle and MSME finance specialist across semi-urban and rural India.' },
  { seed: 208, symbol: 'JIOFIN', name: 'Jio Financial Services Ltd.', sector: 'Banking', industry: 'Digital Financial Services', marketCapCr: 205000, refPrice: 322, annualVol: 0.29, avgVolume: 19000000, beta: 1.24, peRatio: 120.0, description: 'Demerged financial services platform expanding into lending, AMC, and insurance.' },
  { seed: 209, symbol: 'HCLTECH', name: 'HCL Technologies Ltd.', sector: 'IT', industry: 'IT Services & ER&D', marketCapCr: 486000, refPrice: 1790, annualVol: 0.19, avgVolume: 2900000, beta: 0.86, peRatio: 28.9, description: 'Global technology services firm focused on cloud, engineering R&D, and enterprise software.' },
  { seed: 210, symbol: 'WIPRO', name: 'Wipro Ltd.', sector: 'IT', industry: 'IT Services', marketCapCr: 292000, refPrice: 560, annualVol: 0.22, avgVolume: 8200000, beta: 0.94, peRatio: 24.1, description: 'Multinational IT consulting and business process services company.' },
  { seed: 211, symbol: 'TECHM', name: 'Tech Mahindra Ltd.', sector: 'IT', industry: 'Telecom & IT Services', marketCapCr: 162000, refPrice: 1650, annualVol: 0.24, avgVolume: 2400000, beta: 0.96, peRatio: 44.0, description: 'Digital transformation and network services partner serving global telecom and enterprise clients.' },
  { seed: 212, symbol: 'LTIM', name: 'LTIMindtree Ltd.', sector: 'IT', industry: 'IT Consulting', marketCapCr: 178000, refPrice: 5990, annualVol: 0.23, avgVolume: 480000, beta: 1.02, peRatio: 37.5, description: 'Merged digital consulting and cloud modernization firm within the Larsen & Toubro group.' },
  { seed: 213, symbol: 'M&M', name: 'Mahindra & Mahindra Ltd.', sector: 'Auto', industry: 'SUVs & Tractors', marketCapCr: 372000, refPrice: 2990, annualVol: 0.23, avgVolume: 2700000, beta: 0.96, peRatio: 31.4, description: 'Leader in utility vehicles, farm tractors, and electric mobility across India.' },
  { seed: 214, symbol: 'BAJAJ-AUTO', name: 'Bajaj Auto Ltd.', sector: 'Auto', industry: 'Two & Three Wheelers', marketCapCr: 274000, refPrice: 9810, annualVol: 0.22, avgVolume: 510000, beta: 0.84, peRatio: 34.0, description: 'Two-wheeler and three-wheeler manufacturer with strong export footprint and EV scooter portfolio.' },
  { seed: 215, symbol: 'EICHERMOT', name: 'Eicher Motors Ltd.', sector: 'Auto', industry: 'Motorcycles & CVs', marketCapCr: 134000, refPrice: 4890, annualVol: 0.22, avgVolume: 640000, beta: 0.89, peRatio: 31.8, description: 'Maker of Royal Enfield motorcycles and commercial vehicle JV partner with Volvo.' },
  { seed: 216, symbol: 'HEROMOTOCO', name: 'Hero MotoCorp Ltd.', sector: 'Auto', industry: 'Two Wheelers', marketCapCr: 98000, refPrice: 4920, annualVol: 0.23, avgVolume: 720000, beta: 0.88, peRatio: 23.1, description: 'Volume leader in commuter motorcycles and scooters across domestic markets.' },
  { seed: 217, symbol: 'CIPLA', name: 'Cipla Ltd.', sector: 'Pharma', industry: 'Generic Pharmaceuticals', marketCapCr: 124000, refPrice: 1530, annualVol: 0.19, avgVolume: 2100000, beta: 0.64, peRatio: 28.2, description: 'Pharmaceutical company known for respiratory, chronic care, and US generic formulations.' },
  { seed: 218, symbol: 'DRREDDY', name: "Dr. Reddy's Laboratories", sector: 'Pharma', industry: 'Pharmaceuticals', marketCapCr: 112000, refPrice: 1340, annualVol: 0.2, avgVolume: 1850000, beta: 0.66, peRatio: 20.5, description: 'Integrated pharma company operating across North America, India, and emerging markets.' },
  { seed: 219, symbol: 'APOLLOHOSP', name: 'Apollo Hospitals Enterprise', sector: 'Pharma', industry: 'Hospitals & Diagnostics', marketCapCr: 102000, refPrice: 7090, annualVol: 0.22, avgVolume: 460000, beta: 0.78, peRatio: 88.0, description: 'Integrated healthcare network spanning multi-specialty hospitals, pharmacies, and diagnostics.' },
  { seed: 220, symbol: 'ONGC', name: 'Oil & Natural Gas Corp.', sector: 'Energy', industry: 'Upstream Oil & Gas', marketCapCr: 342000, refPrice: 272, annualVol: 0.28, avgVolume: 18500000, beta: 1.22, peRatio: 7.4, description: 'India’s largest crude oil and natural gas exploration and production enterprise.' },
  { seed: 221, symbol: 'BPCL', name: 'Bharat Petroleum Corp.', sector: 'Energy', industry: 'Refining & Marketing', marketCapCr: 138000, refPrice: 318, annualVol: 0.27, avgVolume: 12400000, beta: 1.15, peRatio: 8.6, description: 'State-run refining and fuel marketing company with nationwide retail stations.' },
  { seed: 222, symbol: 'COALINDIA', name: 'Coal India Ltd.', sector: 'Energy', industry: 'Mining & Thermal Energy', marketCapCr: 268000, refPrice: 435, annualVol: 0.24, avgVolume: 11000000, beta: 0.92, peRatio: 7.8, description: 'World’s largest coal producer supplying domestic power generation and industry.' },
  { seed: 223, symbol: 'NTPC', name: 'NTPC Ltd.', sector: 'Energy', industry: 'Power Generation', marketCapCr: 378000, refPrice: 390, annualVol: 0.22, avgVolume: 16200000, beta: 0.98, peRatio: 18.2, description: 'Integrated utility expanding across thermal baseload and utility-scale renewable capacity.' },
  { seed: 224, symbol: 'POWERGRID', name: 'Power Grid Corp. of India', sector: 'Energy', industry: 'Power Transmission', marketCapCr: 304000, refPrice: 327, annualVol: 0.21, avgVolume: 14500000, beta: 0.85, peRatio: 19.6, description: 'Central electric power transmission utility operating India’s inter-state grid.' },
  { seed: 225, symbol: 'NESTLEIND', name: 'Nestle India Ltd.', sector: 'FMCG', industry: 'Packaged Foods', marketCapCr: 228000, refPrice: 2360, annualVol: 0.16, avgVolume: 1100000, beta: 0.56, peRatio: 70.4, description: 'Packaged nutrition, dairy, confectionery, and beverage company.' },
  { seed: 226, symbol: 'BRITANNIA', name: 'Britannia Industries Ltd.', sector: 'FMCG', industry: 'Bakery & Dairy', marketCapCr: 126000, refPrice: 5230, annualVol: 0.17, avgVolume: 460000, beta: 0.58, peRatio: 56.2, description: 'Leading Indian bakery, biscuit, and adjacent dairy consumer brand.' },
  { seed: 227, symbol: 'TATACONSUM', name: 'Tata Consumer Products Ltd.', sector: 'FMCG', industry: 'Food & Beverages', marketCapCr: 108000, refPrice: 1090, annualVol: 0.19, avgVolume: 2100000, beta: 0.68, peRatio: 72.1, description: 'Consumer products firm housing tea, coffee, salt, pulses, and ready-to-drink brands.' },
  { seed: 228, symbol: 'TITAN', name: 'Titan Company Ltd.', sector: 'FMCG', industry: 'Jewellery & Watches', marketCapCr: 308000, refPrice: 3470, annualVol: 0.21, avgVolume: 1450000, beta: 0.82, peRatio: 91.0, description: 'Tata Group lifestyle retailer anchored by Tanishq jewellery, watches, and eyewear.' },
  { seed: 229, symbol: 'ASIANPAINT', name: 'Asian Paints Ltd.', sector: 'FMCG', industry: 'Decorative Paints', marketCapCr: 256000, refPrice: 2670, annualVol: 0.2, avgVolume: 2050000, beta: 0.72, peRatio: 52.8, description: 'India’s largest decorative and industrial coatings company.' },
  { seed: 230, symbol: 'TRENT', name: 'Trent Ltd.', sector: 'FMCG', industry: 'Apparel Retail', marketCapCr: 248000, refPrice: 6980, annualVol: 0.31, avgVolume: 1120000, beta: 1.08, peRatio: 162.0, description: 'High-growth Tata apparel retail operator running Zudio and Westside chains.' },
  { seed: 231, symbol: 'ADANIENT', name: 'Adani Enterprises Ltd.', sector: 'Infrastructure', industry: 'Infrastructure Incubator', marketCapCr: 326000, refPrice: 2860, annualVol: 0.36, avgVolume: 2400000, beta: 1.48, peRatio: 64.0, description: 'Flagship incubator spanning airports, roads, green hydrogen, and data centers.' },
  { seed: 232, symbol: 'ADANIPORTS', name: 'Adani Ports & SEZ Ltd.', sector: 'Infrastructure', industry: 'Ports & Logistics', marketCapCr: 292000, refPrice: 1350, annualVol: 0.29, avgVolume: 3900000, beta: 1.29, peRatio: 29.4, description: 'Largest private port operator and integrated logistics provider in India.' },
  { seed: 233, symbol: 'ULTRATECHCO', name: 'UltraTech Cement Ltd.', sector: 'Infrastructure', industry: 'Cement & Building Materials', marketCapCr: 324000, refPrice: 11220, annualVol: 0.2, avgVolume: 390000, beta: 0.88, peRatio: 44.5, description: 'India’s largest grey cement, ready-mix concrete, and white cement producer.' },
  { seed: 234, symbol: 'GRASIM', name: 'Grasim Industries Ltd.', sector: 'Infrastructure', industry: 'Materials & Paints', marketCapCr: 176000, refPrice: 2630, annualVol: 0.22, avgVolume: 920000, beta: 0.94, peRatio: 32.0, description: 'Diversified materials player across viscose, chemicals, paints, and cement holdings.' },
  { seed: 235, symbol: 'TATASTEEL', name: 'Tata Steel Ltd.', sector: 'Infrastructure', industry: 'Integrated Steel', marketCapCr: 186000, refPrice: 149, annualVol: 0.29, avgVolume: 39000000, beta: 1.32, peRatio: 36.2, description: 'Global integrated steel producer with core Indian mining and flat-steel operations.' },
  { seed: 236, symbol: 'JSWSTEEL', name: 'JSW Steel Ltd.', sector: 'Infrastructure', industry: 'Steel & Alloys', marketCapCr: 236000, refPrice: 965, annualVol: 0.25, avgVolume: 2600000, beta: 1.18, peRatio: 28.8, description: 'Leading domestic flat and long steel manufacturer serving auto and infra demand.' },
];

// Normalize the Yahoo symbol for UltraTech (NSE ticker is ULTRACEMCO)
export const SYMBOL_ALIAS_MAP: Record<string, string> = {
  ULTRATECHCO: 'ULTRACEMCO',
};

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function generateTradingDates(count: number, endDateStr = '2026-12-16'): string[] {
  const dates: string[] = [];
  const cursor = new Date(`${endDateStr}T00:00:00Z`);
  while (dates.length < count) {
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) {
      dates.push(cursor.toISOString().slice(0, 10));
    }
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return dates.reverse();
}

const DATES_CACHE = generateTradingDates(260, '2026-12-16');
const LAZY_CANDLE_CACHE = new Map<string, CandlePoint[]>();

export function getOrGenerateExtraCandles(symbol: string): CandlePoint[] {
  const upper = symbol.toUpperCase();
  const cached = LAZY_CANDLE_CACHE.get(upper);
  if (cached) return cached;

  const meta = ADDITIONAL_NIFTY50_META.find((m) => m.symbol === upper);
  if (!meta) return [];

  const rand = mulberry32(meta.seed);
  const dt = 1 / 252;
  const dailyVol = meta.annualVol * Math.sqrt(dt);
  const dailyDrift = (0.06 + (rand() - 0.35) * 0.14) * dt;

  // Walk backward-consistent starting price so end close sits near meta.refPrice
  const candles: CandlePoint[] = [];
  let price = meta.refPrice * (0.86 + rand() * 0.18);
  for (let i = 0; i < DATES_CACHE.length; i++) {
    const u1 = Math.max(1e-6, rand());
    const u2 = rand();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    const ret = dailyDrift + dailyVol * z;
    const open = Number((price * (1 + (rand() - 0.5) * 0.005)).toFixed(2));
    const close = Number(Math.max(10, price * (1 + ret)).toFixed(2));
    const rangeFactor = Math.max(0.004, Math.abs(ret) + rand() * dailyVol * 0.8);
    const high = Number((Math.max(open, close) * (1 + rangeFactor * 0.5)).toFixed(2));
    const low = Number((Math.min(open, close) * (1 - rangeFactor * 0.5)).toFixed(2));
    const volume = Math.round(meta.avgVolume * (0.7 + rand() * 0.7));
    candles.push({ time: DATES_CACHE[i], open, high, low, close, volume });
    price = close;
  }

  LAZY_CANDLE_CACHE.set(upper, candles);
  return candles;
}

export function buildExtraStockSummaries(): StockSummary[] {
  return ADDITIONAL_NIFTY50_META.map((m) => {
    const rand = mulberry32(m.seed + 999);
    const dayPct = Number(((rand() - 0.46) * 3.1).toFixed(2));
    const price = Number(m.refPrice.toFixed(2));
    const prev = Number((price / (1 + dayPct / 100)).toFixed(2));
    const change = Number((price - prev).toFixed(2));
    const volRatio = 0.78 + rand() * 0.95;
    const vol = Math.round(m.avgVolume * volRatio);
    const sparkline = Array.from({ length: 18 }, (_, i) =>
      Number((prev * (0.97 + (i / 17) * 0.03 + (rand() - 0.5) * 0.014)).toFixed(2))
    );
    sparkline[sparkline.length - 1] = price;
    const dir: Direction = dayPct > 0.35 ? 'Bullish' : dayPct < -0.35 ? 'Bearish' : 'Neutral';

    return {
      symbol: m.symbol === 'ULTRATECHCO' ? 'ULTRACEMCO' : m.symbol,
      name: m.name,
      sector: m.sector,
      industry: m.industry,
      marketCapCr: m.marketCapCr,
      marketCapTier: m.marketCapCr >= 450000 ? 'Large Cap' : m.marketCapCr >= 150000 ? 'Large Cap' : 'Mid Cap',
      price,
      previousClose: prev,
      change,
      changePercent: dayPct,
      volume: vol,
      avgVolume: m.avgVolume,
      volatilityAnnualized: Number((m.annualVol * 100).toFixed(1)),
      beta: m.beta,
      peRatio: m.peRatio,
      week52High: Number((price * (1.06 + rand() * 0.14)).toFixed(2)),
      week52Low: Number((price * (0.72 + rand() * 0.16)).toFixed(2)),
      aiSentiment: dir,
      aiConfidenceScore: Math.round(52 + rand() * 24),
      predictionDirection: dir,
      sparkline,
      description: m.description,
      isUnusualVolume: volRatio >= 1.55,
    };
  });
}
