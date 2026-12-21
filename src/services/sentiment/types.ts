export interface HeadlineInput {
  id: string;
  symbol: string;
  sector?: string;
  /** ISO calendar date YYYY-MM-DD */
  date: string;
  headline: string;
  summary?: string;
  url?: string;
  source?: string;
}

export interface ScoredSentiment {
  id: string;
  symbol: string;
  sector?: string;
  date: string;
  headline: string;
  score: number; // -1 to +1
  label: 'Bullish' | 'Neutral' | 'Bearish';
  rationale: string;
  entities: string[];
  provider: string;
  scoredAt: string;
}

export interface SentimentBatchResult {
  ok: true;
  items: ScoredSentiment[];
}

export interface SentimentBatchError {
  ok: false;
  error: string;
  code: string;
}

export interface SentimentProvider {
  readonly name: string;
  scoreBatch(
    articles: HeadlineInput[],
    options?: { signal?: AbortSignal }
  ): Promise<SentimentBatchResult | SentimentBatchError>;
}
