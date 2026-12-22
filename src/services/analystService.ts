import type { ScenarioInputs, ScenarioOutput } from '../types/market';
import { getAuthHeaders } from '../lib/supabaseClient';

export interface GroundedSource {
  title: string;
  url: string;
}

export interface AnalystResult<T> {
  ok: true;
  data: T;
  sources?: GroundedSource[];
  generatedAt?: string;
  cached?: boolean;
}

export interface AnalystFailure {
  ok: false;
  error: string;
  code: string;
}

export type AnalystResponse<T> = AnalystResult<T> | AnalystFailure;

export interface ExplainMoveData {
  headline: string;
  summary: string;
  drivers: Array<{
    factor: string;
    direction: 'positive' | 'negative' | 'mixed' | 'neutral';
    evidence: string;
    sourceUrl?: string;
  }>;
  technicalContext: string;
  sectorContext: string;
  confidence: 'Low' | 'Moderate' | 'High';
  caveats: string[];
}

export interface MarketBriefData {
  headline: string;
  regimeLabel: string;
  summary: string;
  signals: Array<{
    instrument: string;
    strength: 'Strong' | 'Moderate' | 'Weak';
    whatHappened: string;
    whyItMatters: string;
  }>;
  caveat: string;
}

export interface NewsSentimentItem {
  id: string;
  score: number;
  label: 'Bullish' | 'Neutral' | 'Bearish';
  rationale: string;
  entities: string[];
}

export interface ScenarioNarrativeData {
  language: 'en' | 'hi';
  narrative: string;
  keyTakeaway: string;
  caveat: string;
}

export interface PortfolioSummaryData {
  summary: string;
  biggestRiskAction: string;
}

export type CommandAction =
  | {
      name: 'navigate';
      args: { route: string };
      explanation: string;
    }
  | {
      name: 'openStock';
      args: { symbol: string; tab?: 'overview' | 'predictions' | 'models' | 'risk' };
      explanation: string;
    }
  | {
      name: 'compare';
      args: { symbols: string[]; range?: '1M' | '3M' | '6M' | '1Y'; metric?: 'returns' | 'volatility' };
      explanation: string;
    }
  | {
      name: 'runScenario';
      args: {
        interestRateBpsDelta?: number;
        crudeOilDeltaPct?: number;
        inflationDeltaPct?: number;
        niftyShockPct?: number;
        sectorTilt?: string;
      };
      explanation: string;
    }
  | {
      name: 'openPortfolioMetric';
      args: { focus: 'xray' | 'riskiest' | 'concentration' | 'stress' };
      explanation: string;
    };

async function postJson<T>(url: string, body: unknown, timeoutMs = 24_000): Promise<AnalystResponse<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const authHeaders = await getAuthHeaders();
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        ok: false,
        error:
          typeof payload.error === 'string'
            ? payload.error
            : `AI service returned status ${res.status}.`,
        code: typeof payload.code === 'string' ? payload.code : 'AI_HTTP_ERROR',
      };
    }
    return {
      ok: true,
      data: payload as unknown as T,
      sources: Array.isArray(payload.sources) ? (payload.sources as GroundedSource[]) : undefined,
      generatedAt: typeof payload.generatedAt === 'string' ? payload.generatedAt : undefined,
      cached: Boolean(payload.cached),
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      error: isAbort
        ? 'AI request timed out. Please try again.'
        : 'AI unavailable. Unable to reach the analyst server endpoint.',
      code: isAbort ? 'AI_TIMEOUT' : 'AI_NETWORK_ERROR',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function getAnalystStatus(): Promise<{
  configured: boolean;
  model: string;
  cacheEntries: number;
} | null> {
  try {
    const res = await fetch('/api/analyst/status');
    if (!res.ok) return null;
    return (await res.json()) as { configured: boolean; model: string; cacheEntries: number };
  } catch {
    return null;
  }
}

export function requestExplainMove(payload: {
  symbol: string;
  companyName: string;
  sector: string;
  date: string;
  rangeLabel: string;
  candle?: {
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
    prevClose?: number;
    changePct?: number;
  };
  technicals?: Record<string, number>;
}): Promise<AnalystResponse<ExplainMoveData>> {
  return postJson<ExplainMoveData>('/api/analyst/explain-move', payload);
}

export function requestMarketBrief(payload: {
  indices: Array<{ symbol: string; value: number; changePercent: number }>;
  sectors: Array<{ name: string; changePercent: number; advancing: number; declining: number }>;
  breadth: { advancing: number; declining: number; unchanged: number };
  dataSource: string;
}): Promise<AnalystResponse<MarketBriefData>> {
  return postJson<MarketBriefData>('/api/analyst/brief', payload);
}

export function requestNewsSentiment(
  articles: Array<{ id: string; headline: string; summary: string }>
): Promise<AnalystResponse<{ items: NewsSentimentItem[] }>> {
  return postJson<{ items: NewsSentimentItem[] }>('/api/analyst/news-sentiment', { articles });
}

export function requestScenarioNarrative(payload: {
  language: 'en' | 'hi';
  inputs: ScenarioInputs;
  output: ScenarioOutput;
}): Promise<AnalystResponse<ScenarioNarrativeData>> {
  return postJson<ScenarioNarrativeData>('/api/analyst/scenario-narrative', payload);
}

export async function requestCommandInterpretation(
  query: string
): Promise<AnalystResponse<CommandAction>> {
  const res = await postJson<{ action: CommandAction; generatedAt?: string; cached?: boolean }>(
    '/api/analyst/command',
    { query },
    16_000
  );
  if (!res.ok) return res;
  if (!res.data?.action) {
    return { ok: false, error: 'No command action returned.', code: 'NO_ACTION_MATCHED' };
  }
  return {
    ok: true,
    data: res.data.action,
    generatedAt: res.generatedAt,
    cached: res.cached,
  };
}

export function requestPortfolioSummary(
  metrics: Record<string, unknown>
): Promise<AnalystResponse<PortfolioSummaryData>> {
  return postJson<PortfolioSummaryData>('/api/analyst/portfolio-summary', { metrics });
}

export interface MatchExplainData {
  explanation: string;
  source: 'ai' | 'template';
}

export function requestMatchExplain(payload: {
  symbol: string;
  sector: string;
  matchScore: number;
  riskClass: string;
  components: Array<{
    key: string;
    label: string;
    score: number;
    weight: number;
    contribution: number;
  }>;
  preferences: {
    sectors: string[];
    riskTolerance: string;
    horizon: string;
    styles: string[];
    capTiers: string[];
  };
}): Promise<AnalystResponse<MatchExplainData>> {
  return postJson<MatchExplainData>('/api/analyst/match-explain', payload, 18_000);
}

export interface UncertaintyRewriteData {
  sentence: string;
  source: 'ai' | 'local';
}

export function requestUncertaintySummary(payload: {
  symbol: string;
  breakdown: Record<string, unknown>;
  localSentence: string;
}): Promise<AnalystResponse<UncertaintyRewriteData>> {
  return postJson<UncertaintyRewriteData>('/api/analyst/uncertainty-summary', payload, 14_000);
}

export interface GroundedNewsArticle {
  title: string;
  source: string;
  url: string;
  publishedAt: string;
}

export interface GroundedNewsResponse {
  items: GroundedNewsArticle[];
  source: 'live' | 'sample';
  symbol: string | null;
  fetchedAt: string;
  reason?: string;
  cached?: boolean;
}

export async function fetchGroundedNews(symbol?: string): Promise<GroundedNewsResponse> {
  const qs = symbol ? `?symbol=${encodeURIComponent(symbol.trim().toUpperCase())}` : '';
  try {
    const res = await fetch(`/api/news${qs}`);
    const payload = (await res.json().catch(() => null)) as GroundedNewsResponse | null;
    if (!res.ok || !payload || !Array.isArray(payload.items)) {
      return {
        items: [],
        source: 'sample',
        symbol: symbol ?? null,
        fetchedAt: new Date().toISOString(),
        reason: 'News endpoint unavailable. Showing Sample feed.',
      };
    }
    return payload;
  } catch {
    return {
      items: [],
      source: 'sample',
      symbol: symbol ?? null,
      fetchedAt: new Date().toISOString(),
      reason: 'Unable to reach /api/news. Showing Sample feed.',
    };
  }
}

