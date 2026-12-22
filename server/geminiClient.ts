import { GoogleGenAI } from '@google/genai';

export const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

let cachedClient: GoogleGenAI | null = null;

const PLACEHOLDER_KEY_PATTERNS: RegExp[] = [
  /^(my|your|enter|insert|paste|add|put|set|replace|change|todo|dummy|fake|sample|example|mock|test|placeholder)[_-]?/i,
  /_key$/i,
  /_here$/i,
  /^<.*>$/,
  /^\[.*\]$/,
  /^\.{3,}$/,
  /^(x+|0+|\*+)$/i,
];

export function isGeminiConfigured(apiKey: string | undefined = process.env.GEMINI_API_KEY): boolean {
  const trimmed = apiKey?.trim() ?? '';
  if (trimmed.length < 20 || /\s/.test(trimmed)) {
    return false;
  }
  return !PLACEHOLDER_KEY_PATTERNS.some((pattern) => pattern.test(trimmed));
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured on the server.');
    (err as Error & { code?: string }).code = 'AI_NOT_CONFIGURED';
    throw err;
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

export const ANALYST_BASE_SYSTEM_INSTRUCTION = [
  'You are a disciplined Indian equity market research analyst for MarketPulse AI.',
  'STRICT COMPLIANCE RULES:',
  '1. Never give buy, sell, hold, or price-target investment advice.',
  '2. Never fabricate, guess, or invent market prices, percentages, earnings figures, dates, or URLs.',
  '3. Only cite quantitative figures that were explicitly supplied in the prompt or retrieved from grounded search results.',
  '4. Always express uncertainty clearly using hedged analytical language (e.g., "may reflect", "associated with", "remains sensitive to").',
  '5. Do not use em dashes in your writing. Use commas, colons, or periods instead.',
  '6. Keep prose sharp, neutral, factual, and concise.',
].join('\n');

export interface GroundedSource {
  url: string;
  title?: string;
}

export function extractGroundedSources(interaction: {
  steps?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      annotations?: Array<{ type?: string; url?: string; title?: string }>;
    }>;
  }>;
}): GroundedSource[] {
  const seen = new Set<string>();
  const sources: GroundedSource[] = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
              if (/^https?:\/\//i.test(ann.url)) {
                seen.add(ann.url);
                sources.push({ url: ann.url, title: ann.title });
              }
            }
          }
        }
      }
    }
  }
  return sources.slice(0, 8);
}

export async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`);
          (err as Error & { code?: string }).code = 'AI_TIMEOUT';
          reject(err);
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function callWithSingleRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (firstErr) {
    const code = (firstErr as { code?: string })?.code;
    if (code === 'AI_NOT_CONFIGURED' || code === 'BAD_REQUEST' || code === 'AI_TIMEOUT') {
      throw firstErr;
    }
    return await fn();
  }
}

export function stripEmDashes(text: string): string {
  return text.replace(/\u2014/g, ', ').replace(/\s+--\s+/g, ', ');
}
