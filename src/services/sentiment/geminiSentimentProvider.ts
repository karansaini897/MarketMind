import type {
  HeadlineInput,
  ScoredSentiment,
  SentimentBatchError,
  SentimentBatchResult,
  SentimentProvider,
} from './types';
import { normalizeDateKey } from './sentimentStore';

interface RawSentimentItem {
  id: string;
  score: number;
  label: 'Bullish' | 'Neutral' | 'Bearish';
  rationale: string;
  entities: string[];
}

/**
 * Gemini-backed sentiment provider wrapping the existing server endpoint
 * POST /api/analyst/news-sentiment.
 */
export class GeminiSentimentProvider implements SentimentProvider {
  readonly name = 'gemini';

  async scoreBatch(
    articles: HeadlineInput[],
    options?: { signal?: AbortSignal }
  ): Promise<SentimentBatchResult | SentimentBatchError> {
    if (articles.length === 0) {
      return { ok: true, items: [] };
    }

    try {
      const res = await fetch('/api/analyst/news-sentiment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: options?.signal,
        body: JSON.stringify({
          articles: articles.map((a) => ({
            id: a.id,
            headline: a.headline,
            summary: a.summary ?? '',
          })),
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        items?: RawSentimentItem[];
        error?: string;
        code?: string;
        generatedAt?: string;
      };

      if (!res.ok || !Array.isArray(payload.items)) {
        return {
          ok: false,
          error: payload.error ?? `Sentiment service returned status ${res.status}.`,
          code: payload.code ?? 'AI_HTTP_ERROR',
        };
      }

      const byId = new Map(articles.map((a) => [a.id, a]));
      const scoredAt = payload.generatedAt ?? new Date().toISOString();
      const items: ScoredSentiment[] = [];

      for (const raw of payload.items) {
        const src = byId.get(raw.id);
        if (!src) continue;
        items.push({
          id: raw.id,
          symbol: src.symbol.trim().toUpperCase(),
          sector: src.sector,
          date: normalizeDateKey(src.date),
          headline: src.headline,
          score: Number(Math.max(-1, Math.min(1, raw.score)).toFixed(2)),
          label: raw.label,
          rationale: raw.rationale,
          entities: Array.isArray(raw.entities) ? raw.entities : [],
          provider: this.name,
          scoredAt,
        });
      }

      return { ok: true, items };
    } catch (err) {
      const aborted = err instanceof Error && err.name === 'AbortError';
      return {
        ok: false,
        error: aborted
          ? 'Sentiment scoring canceled.'
          : 'Unable to reach sentiment scoring endpoint.',
        code: aborted ? 'ABORTED' : 'AI_NETWORK_ERROR',
      };
    }
  }
}

export const defaultSentimentProvider = new GeminiSentimentProvider();
