import { z } from 'zod';

/**
 * Shared Zod schemas for validating Gemini structured JSON responses server-side
 * and inside unit tests.
 */
export const ExplainMoveSchema = z.object({
  headline: z.string().min(4).max(200),
  summary: z.string().min(10).max(1200),
  drivers: z
    .array(
      z.object({
        factor: z.string().min(2).max(120),
        direction: z.enum(['positive', 'negative', 'mixed', 'neutral']),
        evidence: z.string().min(4).max(400),
        sourceUrl: z.string().optional().default(''),
      })
    )
    .min(1)
    .max(6),
  technicalContext: z.string().min(4).max(600),
  sectorContext: z.string().min(4).max(600),
  confidence: z.enum(['Low', 'Moderate', 'High']),
  caveats: z.array(z.string().min(3).max(300)).min(1).max(5),
});

export type ExplainMoveResponse = z.infer<typeof ExplainMoveSchema>;

export const MarketBriefSchema = z.object({
  headline: z.string().min(4).max(180),
  regimeLabel: z.string().min(3).max(80),
  summary: z.string().min(10).max(800),
  signals: z
    .array(
      z.object({
        instrument: z.string().min(1).max(60),
        strength: z.enum(['Strong', 'Moderate', 'Weak']),
        whatHappened: z.string().min(4).max(320),
        whyItMatters: z.string().min(4).max(320),
      })
    )
    .min(3)
    .max(5),
  caveat: z.string().min(4).max(260),
});

export type MarketBriefResponse = z.infer<typeof MarketBriefSchema>;

export const NewsSentimentSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(1),
        score: z.number().min(-1).max(1),
        label: z.enum(['Bullish', 'Neutral', 'Bearish']),
        rationale: z.string().min(4).max(260),
        entities: z.array(z.string().min(1).max(40)).max(6),
      })
    )
    .min(1),
});

export type NewsSentimentResponse = z.infer<typeof NewsSentimentSchema>;

export const ScenarioNarrativeSchema = z.object({
  language: z.enum(['en', 'hi']),
  narrative: z.string().min(12).max(1400),
  keyTakeaway: z.string().min(4).max(280),
  caveat: z.string().min(4).max(260),
});

export type ScenarioNarrativeResponse = z.infer<typeof ScenarioNarrativeSchema>;

export const PortfolioSummarySchema = z.object({
  summary: z.string().min(15).max(800),
  biggestRiskAction: z.string().min(6).max(260),
});

export type PortfolioSummaryResponse = z.infer<typeof PortfolioSummarySchema>;

export const MatchExplainSchema = z.object({
  explanation: z.string().min(20).max(520),
});

export type MatchExplainResponse = z.infer<typeof MatchExplainSchema>;

export const CommandActionSchema = z.discriminatedUnion('name', [
  z.object({
    name: z.literal('navigate'),
    args: z.object({
      route: z.enum([
        '/overview',
        '/markets',
        '/explorer',
        '/stockmatch',
        '/predictions',
        '/news',
        '/models',
        '/risk',
        '/simulator',
        '/portfolio',
        '/history',
        '/settings',
      ]),
    }),
    explanation: z.string().min(3).max(200),
  }),
  z.object({
    name: z.literal('openStock'),
    args: z.object({
      symbol: z.string().min(1).max(20),
      tab: z.enum(['overview', 'predictions', 'models', 'risk']).optional().default('overview'),
    }),
    explanation: z.string().min(3).max(200),
  }),
  z.object({
    name: z.literal('compare'),
    args: z.object({
      symbols: z.array(z.string().min(1).max(20)).min(2).max(3),
      range: z.enum(['1M', '3M', '6M', '1Y']).optional().default('3M'),
      metric: z.enum(['returns', 'volatility']).optional().default('returns'),
    }),
    explanation: z.string().min(3).max(200),
  }),
  z.object({
    name: z.literal('runScenario'),
    args: z.object({
      interestRateBpsDelta: z.number().min(-150).max(150).optional().default(0),
      crudeOilDeltaPct: z.number().min(-30).max(40).optional().default(0),
      inflationDeltaPct: z.number().min(-2).max(3).optional().default(0),
      niftyShockPct: z.number().min(-15).max(15).optional().default(0),
      sectorTilt: z.string().max(40).optional().default('None'),
    }),
    explanation: z.string().min(3).max(200),
  }),
  z.object({
    name: z.literal('openPortfolioMetric'),
    args: z.object({
      focus: z.enum(['xray', 'riskiest', 'concentration', 'stress']),
    }),
    explanation: z.string().min(3).max(200),
  }),
]);

export type CommandAction = z.infer<typeof CommandActionSchema>;

export const UncertaintySummarySchema = z.object({
  sentence: z.string().min(12).max(420),
});

export type UncertaintySummaryResponse = z.infer<typeof UncertaintySummarySchema>;

export const GroundedNewsItemSchema = z.object({
  title: z.string().min(4).max(240),
  source: z.string().min(1).max(80),
  url: z
    .string()
    .min(10)
    .max(500)
    .refine((val) => {
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    }, 'URL must be a valid http(s) address'),
  publishedAt: z.string().min(4).max(60),
});

export const GroundedNewsListSchema = z.object({
  items: z.array(GroundedNewsItemSchema).max(25),
});

export type GroundedNewsItem = z.infer<typeof GroundedNewsItemSchema>;

/**
 * Strictly validates news items and drops any entry missing a valid http(s) URL.
 * When `allowedCitationUrls` is provided and non-empty, entries whose URL does
 * not match a verified citation URL from Google Search grounding are dropped to
 * prevent fabricated links.
 */
export function filterValidGroundedNews(
  rawItems: unknown,
  allowedCitationUrls?: Set<string>
): GroundedNewsItem[] {
  if (!Array.isArray(rawItems)) return [];
  const seen = new Set<string>();
  const valid: GroundedNewsItem[] = [];
  for (const candidate of rawItems) {
    const parsed = GroundedNewsItemSchema.safeParse(candidate);
    if (!parsed.success) continue;
    const item = parsed.data;
    if (seen.has(item.url)) continue;
    if (allowedCitationUrls && allowedCitationUrls.size > 0 && !allowedCitationUrls.has(item.url)) {
      continue;
    }
    seen.add(item.url);
    valid.push(item);
  }
  return valid;
}

export function parseAndValidateJson<T>(raw: string | undefined, schema: z.ZodType<T>): T {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    throw new Error('Empty response received from AI model.');
  }
  const cleaned = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const parsed: unknown = JSON.parse(cleaned);
  return schema.parse(parsed);
}

