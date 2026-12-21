import { Router, type Request, type Response } from 'express';
import { hashCacheKey, TTLCache } from './cache';
import {
  ANALYST_BASE_SYSTEM_INSTRUCTION,
  extractGroundedSources,
  GEMINI_MODEL,
  getGeminiClient,
  isGeminiConfigured,
  stripEmDashes,
  withTimeout,
} from './geminiClient';
import {
  filterValidGroundedNews,
  GroundedNewsListSchema,
  parseAndValidateJson,
  type GroundedNewsItem,
} from './analystSchemas';

const NEWS_TTL_MS = 30 * 60 * 1000; // 30 minutes
const NEWS_TIMEOUT_MS = 16_000;

interface CachedNewsPayload {
  items: GroundedNewsItem[];
  source: 'live' | 'sample';
  symbol: string | null;
  fetchedAt: string;
  reason?: string;
}

const newsCache = new TTLCache<CachedNewsPayload>({ maxEntries: 120 });

export function createNewsRouter(): Router {
  const router = Router();

  router.get('/', async (req: Request, res: Response) => {
    const rawSymbol = String(req.query.symbol ?? '').trim().toUpperCase();
    if (rawSymbol && !/^[A-Z0-9^._&-]{1,22}$/.test(rawSymbol)) {
      res.status(400).json({ error: 'Invalid symbol parameter.', code: 'BAD_REQUEST' });
      return;
    }

    const symbol = rawSymbol || null;
    const cacheKey = hashCacheKey('grounded-news', { symbol: symbol ?? 'MARKET' });
    const cached = newsCache.get(cacheKey);
    if (cached) {
      res.json({ ...cached, cached: true });
      return;
    }

    if (!isGeminiConfigured()) {
      const payload: CachedNewsPayload = {
        items: [],
        source: 'sample',
        symbol,
        fetchedAt: new Date().toISOString(),
        reason: 'GEMINI_API_KEY is not configured on the server. Showing Sample feed.',
      };
      res.json({ ...payload, cached: false });
      return;
    }

    try {
      const ai = getGeminiClient();
      const scope = symbol
        ? `Indian NSE stock ${symbol}`
        : 'Indian equity markets (NIFTY 50, SENSEX, RBI policy, earnings)';

      const prompt = [
        `Search for up to 10 recent, verifiable news headlines about ${scope}.`,
        'Return strict JSON: { "items": [{ "title": string, "source": string, "url": string, "publishedAt": string }] }.',
        'STRICT RULES:',
        '1. Use ONLY real URLs returned directly by Google Search results.',
        '2. Never invent, guess, shorten, or fabricate any URL, headline, source name, or publication date.',
        '3. Omit any item for which you do not have an exact verified https:// URL.',
        '4. publishedAt must be an ISO date string (YYYY-MM-DD) or exact date from the source.',
      ].join('\n');

      const interaction = await withTimeout(
        ai.interactions.create({
          model: GEMINI_MODEL,
          input: prompt,
          system_instruction: ANALYST_BASE_SYSTEM_INSTRUCTION,
          tools: [{ type: 'google_search' as const }],
          generation_config: { thinking_level: 'low' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                items: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      title: { type: 'string' },
                      source: { type: 'string' },
                      url: { type: 'string' },
                      publishedAt: { type: 'string' },
                    },
                    required: ['title', 'source', 'url', 'publishedAt'],
                  },
                },
              },
              required: ['items'],
            },
          },
        }),
        NEWS_TIMEOUT_MS,
        'Grounded News Lookup'
      );

      const groundedSources = extractGroundedSources(interaction);
      const allowedUrls = new Set(groundedSources.map((s) => s.url));
      const parsed = parseAndValidateJson(interaction.output_text, GroundedNewsListSchema);
      const filtered = filterValidGroundedNews(
        parsed.items.map((item) => ({
          ...item,
          title: stripEmDashes(item.title),
          source: stripEmDashes(item.source),
        })),
        allowedUrls.size > 0 ? allowedUrls : undefined
      );

      // If strict citation matching filtered out every item, fall back cleanly to verified annotation links
      const items: GroundedNewsItem[] =
        filtered.length > 0
          ? filtered
          : groundedSources
              .filter((s) => s.title && s.title.trim().length >= 4 && /^https?:\/\//i.test(s.url))
              .map((s) => {
                let hostname = 'Web Source';
                try {
                  hostname = new URL(s.url).hostname.replace(/^www\./, '');
                } catch {
                  // ignore
                }
                return {
                  title: stripEmDashes(s.title!.trim().slice(0, 220)),
                  source: hostname,
                  url: s.url,
                  publishedAt: new Date().toISOString().slice(0, 10),
                };
              })
              .slice(0, 10);

      if (items.length === 0) {
        const fallbackPayload: CachedNewsPayload = {
          items: [],
          source: 'sample',
          symbol,
          fetchedAt: new Date().toISOString(),
          reason: 'No verified grounded URLs were returned. Showing Sample feed.',
        };
        newsCache.set(cacheKey, fallbackPayload, 5 * 60 * 1000);
        res.json({ ...fallbackPayload, cached: false });
        return;
      }

      const livePayload: CachedNewsPayload = {
        items,
        source: 'live',
        symbol,
        fetchedAt: new Date().toISOString(),
      };
      newsCache.set(cacheKey, livePayload, NEWS_TTL_MS);
      res.json({ ...livePayload, cached: false });
    } catch (err) {
      const msg = (err instanceof Error ? err.message : 'Unable to fetch grounded headlines.').replace(/\.$/, '');
      res.json({
        items: [],
        source: 'sample',
        symbol,
        fetchedAt: new Date().toISOString(),
        reason: `${msg}. Showing Sample feed.`,
        cached: false,
      });
    }
  });

  return router;
}
