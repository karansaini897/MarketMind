import { Router, type Request, type Response } from 'express';
import { GEMINI_TTL_MS, hashCacheKey, TTLCache } from './cache';
import {
  ANALYST_BASE_SYSTEM_INSTRUCTION,
  callWithSingleRetry,
  extractGroundedSources,
  GEMINI_MODEL,
  getGeminiClient,
  isGeminiConfigured,
  stripEmDashes,
  withTimeout,
  type GroundedSource,
} from './geminiClient';
import {
  CommandActionSchema,
  ExplainMoveSchema,
  MarketBriefSchema,
  MatchExplainSchema,
  NewsSentimentSchema,
  parseAndValidateJson,
  PortfolioSummarySchema,
  ScenarioNarrativeSchema,
  UncertaintySummarySchema,
} from './analystSchemas';

const analystCache = new TTLCache<{ data: unknown; sources?: GroundedSource[]; generatedAt: string }>({
  maxEntries: 250,
});

const AI_TIMEOUT_MS = 22_000;
const GROUNDED_TIMEOUT_MS = 8_000;
const BRIEF_GROUNDED_TIMEOUT_MS = 14_000;

function sendAiError(res: Response, err: unknown): void {
  const maybe = err as { code?: string; status?: number; message?: string };
  if (maybe?.code === 'AI_NOT_CONFIGURED') {
    res.status(503).json({
      error: 'Gemini Analyst is unavailable because GEMINI_API_KEY is not configured on the server.',
      code: 'AI_NOT_CONFIGURED',
    });
    return;
  }
  if (maybe?.code === 'AI_TIMEOUT') {
    res.status(504).json({
      error: maybe.message || 'Gemini Analyst request timed out.',
      code: 'AI_TIMEOUT',
    });
    return;
  }
  if (maybe?.status === 429) {
    res.status(429).json({
      error: 'Gemini API quota reached. Please try again shortly.',
      code: 'AI_RATE_LIMITED',
    });
    return;
  }
  res.status(502).json({
    error: maybe?.message || 'Gemini Analyst could not produce a verified response.',
    code: 'AI_ERROR',
  });
}

function sanitizeUrl(url?: string): string {
  if (!url) return '';
  return /^https?:\/\//i.test(url) ? url : '';
}

const COMMAND_TOOLS = [
  {
    type: 'function' as const,
    name: 'navigate',
    description: 'Navigate the user to one of the MarketPulse AI workspace sections.',
    parameters: {
      type: 'object',
      properties: {
        route: {
          type: 'string',
          enum: [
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
          ],
        },
        explanation: {
          type: 'string',
          description: 'One short sentence explaining the navigation action.',
        },
      },
      required: ['route', 'explanation'],
    },
  },
  {
    type: 'function' as const,
    name: 'openStock',
    description: 'Open details, predictions, models, or risk analysis for a specific NSE stock ticker.',
    parameters: {
      type: 'object',
      properties: {
        symbol: { type: 'string', description: 'NSE ticker symbol such as RELIANCE, INFY, TCS, HDFCBANK.' },
        tab: { type: 'string', enum: ['overview', 'predictions', 'models', 'risk'] },
        explanation: { type: 'string', description: 'Short explanation of what will open.' },
      },
      required: ['symbol', 'explanation'],
    },
  },
  {
    type: 'function' as const,
    name: 'compare',
    description: 'Compare 2 or 3 NSE stocks on normalized returns or realized volatility over a lookback window.',
    parameters: {
      type: 'object',
      properties: {
        symbols: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 3 },
        range: { type: 'string', enum: ['1M', '3M', '6M', '1Y'] },
        metric: { type: 'string', enum: ['returns', 'volatility'] },
        explanation: { type: 'string', description: 'Short summary of the comparison.' },
      },
      required: ['symbols', 'explanation'],
    },
  },
  {
    type: 'function' as const,
    name: 'runScenario',
    description: 'Open the Scenario Simulator prefilled with hypothetical macro shock levers.',
    parameters: {
      type: 'object',
      properties: {
        interestRateBpsDelta: { type: 'number', description: 'Change in RBI repo rate in bps (-150 to 150).' },
        crudeOilDeltaPct: { type: 'number', description: 'Change in Brent crude in % (-30 to 40).' },
        inflationDeltaPct: { type: 'number', description: 'Change in CPI inflation in % (-2 to 3).' },
        niftyShockPct: { type: 'number', description: 'Shock to NIFTY 50 index in % (-15 to 15).' },
        sectorTilt: { type: 'string', description: 'Optional sector tilt such as IT, Banking, Energy, or None.' },
        explanation: { type: 'string', description: 'Short explanation of the scenario.' },
      },
      required: ['explanation'],
    },
  },
  {
    type: 'function' as const,
    name: 'openPortfolioMetric',
    description: 'Open Portfolio Lab focused on a specific risk or concentration metric.',
    parameters: {
      type: 'object',
      properties: {
        focus: { type: 'string', enum: ['xray', 'riskiest', 'concentration', 'stress'] },
        explanation: { type: 'string', description: 'Short explanation of which portfolio view opens.' },
      },
      required: ['focus', 'explanation'],
    },
  },
];

export function createAnalystRouter(): Router {
  const router = Router();

  router.get('/status', (_req: Request, res: Response) => {
    res.json({
      configured: isGeminiConfigured(),
      model: GEMINI_MODEL,
      cacheEntries: analystCache.size(),
    });
  });

  // 1. Explain Move (candle or date range) with Google Search grounding
  router.post('/explain-move', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const symbol = String(body.symbol ?? '').trim().toUpperCase();
    const companyName = String(body.companyName ?? symbol).trim().slice(0, 100);
    const sector = String(body.sector ?? 'Indian Equity').trim().slice(0, 60);
    const date = String(body.date ?? '').trim().slice(0, 30);
    const rangeLabel = String(body.rangeLabel ?? date).trim().slice(0, 60);
    const candle = body.candle as
      | { open?: number; high?: number; low?: number; close?: number; volume?: number; prevClose?: number; changePct?: number }
      | undefined;
    const technicals = body.technicals as Record<string, number> | undefined;

    if (!symbol || !/^[A-Z0-9^._&-]{1,22}$/.test(symbol)) {
      res.status(400).json({ error: 'Valid symbol is required.', code: 'BAD_REQUEST' });
      return;
    }

    const cacheKey = hashCacheKey('explain', { symbol, date, rangeLabel, candle });
    const cached = analystCache.get(cacheKey);
    if (cached) {
      res.json({ ...(cached.data as object), sources: cached.sources ?? [], generatedAt: cached.generatedAt, cached: true });
      return;
    }

    try {
      const ai = getGeminiClient();
      const prompt = [
        `Explain the notable price action for NSE stock ${symbol} (${companyName}, sector: ${sector}) around ${rangeLabel || date || 'the latest session'}.`,
        candle
          ? `Provided OHLCV data (source verified): Open ${candle.open}, High ${candle.high}, Low ${candle.low}, Close ${candle.close}, Prev Close ${candle.prevClose ?? 'N/A'}, Change ${candle.changePct ?? 'N/A'}%, Volume ${candle.volume}.`
          : 'No single-candle OHLCV provided; focus on recent verified session context.',
        technicals ? `Provided technical snapshot: ${JSON.stringify(technicals)}.` : '',
        'Use Google Search grounding to check whether any real news, earnings, RBI policy, or sector events occurred near that date. If no clear event matches, state that explicitly and do not invent one.',
        'Return strict JSON matching the requested schema.',
      ]
        .filter(Boolean)
        .join('\n');

      const runExplainCall = async (useSearch: boolean) => {
        const effectivePrompt = useSearch
          ? prompt
          : [
              prompt.replace(
                /Use Google Search grounding[\s\S]*?invent one\./,
                'External web search is temporarily unavailable. Analyze strictly using the supplied OHLCV and technical indicator data. Do not invent external news, earnings, or dates, and state explicitly in caveats that no live web news lookup was completed.'
              ),
            ].join('\n');
        const interaction = await withTimeout(
          ai.interactions.create({
            model: GEMINI_MODEL,
            input: effectivePrompt,
            system_instruction: ANALYST_BASE_SYSTEM_INSTRUCTION,
            ...(useSearch ? { tools: [{ type: 'google_search' as const }] } : {}),
            generation_config: { thinking_level: 'low' },
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  headline: { type: 'string' },
                  summary: { type: 'string' },
                  drivers: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        factor: { type: 'string' },
                        direction: { type: 'string', enum: ['positive', 'negative', 'mixed', 'neutral'] },
                        evidence: { type: 'string' },
                        sourceUrl: { type: 'string' },
                      },
                      required: ['factor', 'direction', 'evidence'],
                    },
                  },
                  technicalContext: { type: 'string' },
                  sectorContext: { type: 'string' },
                  confidence: { type: 'string', enum: ['Low', 'Moderate', 'High'] },
                  caveats: { type: 'array', items: { type: 'string' } },
                },
                required: ['headline', 'summary', 'drivers', 'technicalContext', 'sectorContext', 'confidence', 'caveats'],
              },
            },
          }),
          useSearch ? GROUNDED_TIMEOUT_MS : AI_TIMEOUT_MS,
          useSearch ? 'Explain Move (Search)' : 'Explain Move'
        );

        const validated = parseAndValidateJson(interaction.output_text, ExplainMoveSchema);
        const sources = useSearch ? extractGroundedSources(interaction) : [];
        return { validated, sources, grounded: useSearch && sources.length > 0 };
      };

      let result: Awaited<ReturnType<typeof runExplainCall>>;
      let usedFallback = false;
      try {
        result = await runExplainCall(true);
      } catch (searchErr) {
        const code = (searchErr as { code?: string })?.code;
        if (code === 'AI_NOT_CONFIGURED') throw searchErr;
        usedFallback = true;
        result = await callWithSingleRetry(() => runExplainCall(false));
      }

      const caveats = result.validated.caveats.map(stripEmDashes);
      if (usedFallback) {
        caveats.unshift(
          'Live web search grounding timed out, so this explanation uses only the supplied OHLCV and technical indicator data with no external news lookup.'
        );
      }

      const cleaned = {
        ...result.validated,
        headline: stripEmDashes(result.validated.headline),
        summary: stripEmDashes(result.validated.summary),
        technicalContext: stripEmDashes(result.validated.technicalContext),
        sectorContext: stripEmDashes(result.validated.sectorContext),
        drivers: result.validated.drivers.map((d) => ({
          ...d,
          factor: stripEmDashes(d.factor),
          evidence: stripEmDashes(d.evidence),
          sourceUrl: sanitizeUrl(d.sourceUrl),
        })),
        caveats,
        grounded: result.grounded,
      };
      const generatedAt = new Date().toISOString();
      analystCache.set(cacheKey, { data: cleaned, sources: result.sources, generatedAt }, GEMINI_TTL_MS);
      res.json({ ...cleaned, sources: result.sources, generatedAt, cached: false });
    } catch (err) {
      sendAiError(res, err);
    }
  });

  // 2. Daily Market Brief (5 bullets "Signals worth watching") with Search grounding
  router.post('/brief', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const indices = Array.isArray(body.indices) ? body.indices.slice(0, 8) : [];
    const sectors = Array.isArray(body.sectors) ? body.sectors.slice(0, 12) : [];
    const breadth = body.breadth ?? {};
    const dataSource = String(body.dataSource ?? 'demo').slice(0, 20);

    const cacheKey = hashCacheKey('brief', {
      day: new Date().toISOString().slice(0, 13), // hourly refresh bucket
      dataSource,
      indices: indices.map((i: { symbol?: string; changePercent?: number }) => `${i.symbol}:${i.changePercent}`),
    });
    const cached = analystCache.get(cacheKey);
    if (cached) {
      res.json({ ...(cached.data as object), sources: cached.sources ?? [], generatedAt: cached.generatedAt, cached: true });
      return;
    }

    try {
      const ai = getGeminiClient();
      const prompt = [
        `Produce a daily NSE market research brief with exactly 5 concise "Signals worth watching".`,
        `Data source flag: ${dataSource}.`,
        `Indices supplied: ${JSON.stringify(indices)}.`,
        `Sector performance supplied: ${JSON.stringify(sectors)}.`,
        `Market breadth supplied: ${JSON.stringify(breadth)}.`,
        'Use Google Search grounding for recent Indian market macro/headline context. Do not invent numeric targets or figures beyond supplied data or verified search snippets.',
        'Return strict JSON.',
      ].join('\n');

      const runBriefCall = async (useSearch: boolean) => {
        const effectivePrompt = useSearch
          ? prompt
          : prompt.replace(
              /Use Google Search grounding[\s\S]*?snippets\./,
              'External web search is temporarily unavailable. Rely strictly on the supplied index, sector, and breadth numbers. Do not invent macro headlines, prices, or events, and note this limitation in caveat.'
            );
        const interaction = await withTimeout(
          ai.interactions.create({
            model: GEMINI_MODEL,
            input: effectivePrompt,
            system_instruction: ANALYST_BASE_SYSTEM_INSTRUCTION,
            ...(useSearch ? { tools: [{ type: 'google_search' as const }] } : {}),
            generation_config: { thinking_level: 'low' },
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  headline: { type: 'string' },
                  regimeLabel: { type: 'string' },
                  summary: { type: 'string' },
                  signals: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        instrument: { type: 'string' },
                        strength: { type: 'string', enum: ['Strong', 'Moderate', 'Weak'] },
                        whatHappened: { type: 'string' },
                        whyItMatters: { type: 'string' },
                      },
                      required: ['instrument', 'strength', 'whatHappened', 'whyItMatters'],
                    },
                  },
                  caveat: { type: 'string' },
                },
                required: ['headline', 'regimeLabel', 'summary', 'signals', 'caveat'],
              },
            },
          }),
          useSearch ? BRIEF_GROUNDED_TIMEOUT_MS : AI_TIMEOUT_MS,
          useSearch ? 'Market Brief (Search)' : 'Market Brief'
        );

        const validated = parseAndValidateJson(interaction.output_text, MarketBriefSchema);
        const sources = useSearch ? extractGroundedSources(interaction) : [];
        return { validated, sources, grounded: useSearch && sources.length > 0 };
      };

      let result: Awaited<ReturnType<typeof runBriefCall>>;
      let usedFallback = false;
      try {
        result = await runBriefCall(true);
      } catch (searchErr) {
        const code = (searchErr as { code?: string })?.code;
        if (code === 'AI_NOT_CONFIGURED') throw searchErr;
        usedFallback = true;
        result = await callWithSingleRetry(() => runBriefCall(false));
      }

      const rawCaveat = stripEmDashes(result.validated.caveat);
      const cleaned = {
        ...result.validated,
        headline: stripEmDashes(result.validated.headline),
        regimeLabel: stripEmDashes(result.validated.regimeLabel),
        summary: stripEmDashes(result.validated.summary),
        caveat: usedFallback
          ? `Web search grounding timed out; brief reflects supplied market data only. ${rawCaveat}`
          : rawCaveat,
        signals: result.validated.signals.map((s) => ({
          ...s,
          instrument: stripEmDashes(s.instrument),
          whatHappened: stripEmDashes(s.whatHappened),
          whyItMatters: stripEmDashes(s.whyItMatters),
        })),
        grounded: result.grounded,
      };
      const generatedAt = new Date().toISOString();
      analystCache.set(cacheKey, { data: cleaned, sources: result.sources, generatedAt }, GEMINI_TTL_MS);
      res.json({ ...cleaned, sources: result.sources, generatedAt, cached: false });
    } catch (err) {
      sendAiError(res, err);
    }
  });

  // 3. News Sentiment scoring (-1 to 1, rationale, entities)
  router.post('/news-sentiment', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const articles: Array<{ id: string; headline: string; summary: string }> = Array.isArray(body.articles)
      ? body.articles.slice(0, 15).map((a: { id?: string; headline?: string; summary?: string }) => ({
          id: String(a?.id ?? '').slice(0, 60),
          headline: String(a?.headline ?? '').slice(0, 240),
          summary: String(a?.summary ?? '').slice(0, 300),
        }))
      : [];

    if (articles.length === 0 || articles.some((a) => !a.id || !a.headline)) {
      res.status(400).json({ error: 'Provide an array of articles with id and headline.', code: 'BAD_REQUEST' });
      return;
    }

    const cacheKey = hashCacheKey('news-sentiment', articles);
    const cached = analystCache.get(cacheKey);
    if (cached) {
      res.json({ ...(cached.data as object), generatedAt: cached.generatedAt, cached: true });
      return;
    }

    try {
      const ai = getGeminiClient();
      const prompt = [
        'Score the market sentiment tone for each Indian equity news item below from -1 (strongly negative) to +1 (strongly positive), with a one-line neutral rationale and extracted entities (companies, sectors, indices, or policy bodies).',
        'Do not give trading advice or invent numbers.',
        `Articles: ${JSON.stringify(articles)}`,
      ].join('\n');

      const validated = await callWithSingleRetry(async () => {
        const interaction = await withTimeout(
          ai.interactions.create({
            model: GEMINI_MODEL,
            input: prompt,
            system_instruction: ANALYST_BASE_SYSTEM_INSTRUCTION,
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
                        id: { type: 'string' },
                        score: { type: 'number' },
                        label: { type: 'string', enum: ['Bullish', 'Neutral', 'Bearish'] },
                        rationale: { type: 'string' },
                        entities: { type: 'array', items: { type: 'string' } },
                      },
                      required: ['id', 'score', 'label', 'rationale', 'entities'],
                    },
                  },
                },
                required: ['items'],
              },
            },
          }),
          AI_TIMEOUT_MS,
          'News Sentiment'
        );

        return parseAndValidateJson(interaction.output_text, NewsSentimentSchema);
      });

      const cleaned = {
        items: validated.items.map((item) => ({
          ...item,
          score: Number(Math.max(-1, Math.min(1, item.score)).toFixed(2)),
          rationale: stripEmDashes(item.rationale),
        })),
      };
      const generatedAt = new Date().toISOString();
      analystCache.set(cacheKey, { data: cleaned, generatedAt }, GEMINI_TTL_MS);
      res.json({ ...cleaned, generatedAt, cached: false });
    } catch (err) {
      sendAiError(res, err);
    }
  });

  // 4. Scenario Narrative (EN / HI toggle, strictly references provided numbers)
  router.post('/scenario-narrative', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const language = body.language === 'hi' ? 'hi' : 'en';
    const inputs = body.inputs;
    const output = body.output;

    if (!inputs || !output || typeof output.portfolioDeltaPct !== 'number') {
      res.status(400).json({ error: 'Scenario inputs and computed output are required.', code: 'BAD_REQUEST' });
      return;
    }

    const cacheKey = hashCacheKey('scenario', { language, inputs, output: {
      baseline: output.baselinePortfolioValue,
      simulated: output.simulatedPortfolioValue,
      delta: output.portfolioDeltaPct,
      benchmark: output.benchmarkDeltaPct,
      topSectors: Array.isArray(output.sectorImpacts) ? output.sectorImpacts.slice(0, 4) : [],
    }});
    const cached = analystCache.get(cacheKey);
    if (cached) {
      res.json({ ...(cached.data as object), generatedAt: cached.generatedAt, cached: true });
      return;
    }

    try {
      const ai = getGeminiClient();
      const langInstruction =
        language === 'hi'
          ? 'Write the narrative, keyTakeaway, and caveat in clear, natural Hindi (Devanagari script) suitable for an Indian retail investor.'
          : 'Write the narrative, keyTakeaway, and caveat in clear, concise English.';
      const prompt = [
        langInstruction,
        'IMPORTANT: Use ONLY the exact numbers provided below. Never invent new numbers, prices, targets, or forecasts.',
        `Hypothetical stress inputs: ${JSON.stringify(inputs)}`,
        `Computed stress results: ${JSON.stringify({
          baselinePortfolioValue: output.baselinePortfolioValue,
          simulatedPortfolioValue: output.simulatedPortfolioValue,
          portfolioDeltaPct: output.portfolioDeltaPct,
          benchmarkDeltaPct: output.benchmarkDeltaPct,
          sectorImpacts: Array.isArray(output.sectorImpacts) ? output.sectorImpacts.slice(0, 8) : [],
        })}`,
        'Return strict JSON with language, narrative (3 to 4 crisp sentences), keyTakeaway (1 sentence), and caveat (1 sentence noting this is a hypothetical factor-beta stress test).',
      ].join('\n');

      const validated = await callWithSingleRetry(async () => {
        const interaction = await withTimeout(
          ai.interactions.create({
            model: GEMINI_MODEL,
            input: prompt,
            system_instruction: ANALYST_BASE_SYSTEM_INSTRUCTION,
            generation_config: { thinking_level: 'low' },
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  language: { type: 'string', enum: ['en', 'hi'] },
                  narrative: { type: 'string' },
                  keyTakeaway: { type: 'string' },
                  caveat: { type: 'string' },
                },
                required: ['language', 'narrative', 'keyTakeaway', 'caveat'],
              },
            },
          }),
          AI_TIMEOUT_MS,
          'Scenario Narrative'
        );

        return parseAndValidateJson(interaction.output_text, ScenarioNarrativeSchema);
      });

      const cleaned = {
        language,
        narrative: stripEmDashes(validated.narrative),
        keyTakeaway: stripEmDashes(validated.keyTakeaway),
        caveat: stripEmDashes(validated.caveat),
      };
      const generatedAt = new Date().toISOString();
      analystCache.set(cacheKey, { data: cleaned, generatedAt }, GEMINI_TTL_MS);
      res.json({ ...cleaned, generatedAt, cached: false });
    } catch (err) {
      sendAiError(res, err);
    }
  });

  // 5. Natural Language Command Bar (function calling declarations)
  router.post('/command', async (req: Request, res: Response) => {
    const query = String(req.body?.query ?? '').trim().slice(0, 260);
    if (query.length < 3) {
      res.status(400).json({ error: 'Command query must be at least 3 characters.', code: 'BAD_REQUEST' });
      return;
    }

    const cacheKey = hashCacheKey('cmd', { q: query.toLowerCase() });
    const cached = analystCache.get(cacheKey);
    if (cached) {
      res.json({ action: cached.data, generatedAt: cached.generatedAt, cached: true });
      return;
    }

    try {
      const ai = getGeminiClient();
      const interaction = await withTimeout(
        ai.interactions.create({
          model: GEMINI_MODEL,
          input: `Translate this user request for the MarketPulse AI NSE research workspace into the single best tool call:\n"${query}"`,
          system_instruction:
            'You are a command router for MarketPulse AI. Always invoke exactly one of the provided function tools matching the user intent. Never give investment advice.',
          tools: COMMAND_TOOLS,
          generation_config: { thinking_level: 'low' },
          store: false,
        }),
        AI_TIMEOUT_MS,
        'Command Interpreter'
      );

      const call = (interaction.steps ?? []).find(
        (step): step is Extract<typeof step, { type: 'function_call' }> =>
          step.type === 'function_call'
      );

      if (!call || !call.name) {
        res.status(422).json({
          error: 'Could not map that request to a workspace action.',
          code: 'NO_ACTION_MATCHED',
        });
        return;
      }

      const rawArgs = (call.arguments ?? {}) as Record<string, unknown>;
      const explanation = stripEmDashes(
        typeof rawArgs.explanation === 'string' && rawArgs.explanation.trim()
          ? rawArgs.explanation
          : `Execute ${call.name}`
      );
      const argsWithoutExplanation = { ...rawArgs };
      delete argsWithoutExplanation.explanation;

      const validated = CommandActionSchema.parse({
        name: call.name,
        args: argsWithoutExplanation,
        explanation,
      });

      const generatedAt = new Date().toISOString();
      analystCache.set(cacheKey, { data: validated, generatedAt }, GEMINI_TTL_MS);
      res.json({ action: validated, generatedAt, cached: false });
    } catch (err) {
      sendAiError(res, err);
    }
  });

  // 6. Portfolio X-Ray 3-sentence summary (strictly using computed metrics)
  router.post('/portfolio-summary', async (req: Request, res: Response) => {
    const metrics = req.body?.metrics;
    if (!metrics || typeof metrics !== 'object') {
      res.status(400).json({ error: 'Computed portfolio X-Ray metrics are required.', code: 'BAD_REQUEST' });
      return;
    }

    const cacheKey = hashCacheKey('pf-xray', metrics);
    const cached = analystCache.get(cacheKey);
    if (cached) {
      res.json({ ...(cached.data as object), generatedAt: cached.generatedAt, cached: true });
      return;
    }

    try {
      const ai = getGeminiClient();
      const prompt = [
        'Summarize these computed Portfolio X-Ray risk metrics in EXACTLY 3 concise plain-language sentences, plus one short observation on the single biggest risk.',
        'Use ONLY the numbers provided below. Do not give buy/sell advice or invent figures.',
        `Metrics: ${JSON.stringify(metrics)}`,
      ].join('\n');

      const validated = await callWithSingleRetry(async () => {
        const interaction = await withTimeout(
          ai.interactions.create({
            model: GEMINI_MODEL,
            input: prompt,
            system_instruction: ANALYST_BASE_SYSTEM_INSTRUCTION,
            generation_config: { thinking_level: 'low' },
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  summary: { type: 'string' },
                  biggestRiskAction: { type: 'string' },
                },
                required: ['summary', 'biggestRiskAction'],
              },
            },
          }),
          AI_TIMEOUT_MS,
          'Portfolio Summary'
        );

        return parseAndValidateJson(interaction.output_text, PortfolioSummarySchema);
      });

      const cleaned = {
        summary: stripEmDashes(validated.summary),
        biggestRiskAction: stripEmDashes(validated.biggestRiskAction),
      };
      const generatedAt = new Date().toISOString();
      analystCache.set(cacheKey, { data: cleaned, generatedAt }, GEMINI_TTL_MS);
      res.json({ ...cleaned, generatedAt, cached: false });
    } catch (err) {
      sendAiError(res, err);
    }
  });

  // 7. StockMatch 2-sentence explanation strictly using supplied numeric factors
  router.post('/match-explain', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const symbol = String(body.symbol ?? '').trim().toUpperCase().slice(0, 20);
    const sector = String(body.sector ?? '').trim().slice(0, 60);
    const matchScore = Number(body.matchScore);
    const riskClass = String(body.riskClass ?? '').trim().slice(0, 24);
    const components = Array.isArray(body.components) ? body.components.slice(0, 8) : [];
    const preferences = body.preferences && typeof body.preferences === 'object' ? body.preferences : {};

    if (!symbol || !Number.isFinite(matchScore) || components.length === 0) {
      res.status(400).json({
        error: 'symbol, matchScore, and numeric components[] are required.',
        code: 'BAD_REQUEST',
      });
      return;
    }

    const buildTemplateFallback = (): string => {
      const sorted = [...components]
        .filter((c): c is { label?: string; score?: number; contribution?: number } => Boolean(c && typeof c === 'object'))
        .sort((a, b) => Number(b.contribution ?? 0) - Number(a.contribution ?? 0));
      const top = sorted[0];
      const second = sorted[1];
      const lowest = sorted[sorted.length - 1];
      const topText = top
        ? `${String(top.label ?? 'top factor')} (score ${Math.round(Number(top.score ?? 0))}/100)`
        : 'overall factor alignment';
      const secondText = second
        ? ` and ${String(second.label ?? 'secondary factor')} (${Math.round(Number(second.score ?? 0))}/100)`
        : '';
      const dragText = lowest
        ? `${String(lowest.label ?? 'remaining factor')} is the lowest component at ${Math.round(Number(lowest.score ?? 0))}/100`
        : 'no single factor dominated';
      return stripEmDashes(
        `${symbol} (${sector || 'NSE'}) scored ${Math.round(matchScore)}/100 in the ${riskClass || 'Moderate'} risk class, led by ${topText}${secondText}. ${dragText}, and this fit score describes preference alignment rather than expected future returns.`
      );
    };

    const cacheKey = hashCacheKey('match-explain', { symbol, matchScore, riskClass, components, preferences });
    const cached = analystCache.get(cacheKey);
    if (cached) {
      res.json({ ...(cached.data as object), generatedAt: cached.generatedAt, cached: true });
      return;
    }

    try {
      const ai = getGeminiClient();
      const systemInstruction = [
        ANALYST_BASE_SYSTEM_INSTRUCTION,
        'Explain why this stock matched the user preference filters in EXACTLY 2 sentences.',
        'Use ONLY the numeric factors and preferences supplied in the prompt. Never invent earnings, news, prices, or percentages.',
        'NEVER use buy, sell, hold, recommend, target, or guaranteed-return language.',
        'Never use em dashes.',
      ].join('\n');

      const prompt = [
        `Stock: ${symbol} (${sector})`,
        `Match Score: ${matchScore}/100, Risk Class: ${riskClass}`,
        `Factor Breakdown: ${JSON.stringify(components)}`,
        `User Preferences: ${JSON.stringify(preferences)}`,
        'Return strict JSON: { "explanation": "<exactly 2 concise sentences>" }',
      ].join('\n');

      const validated = await callWithSingleRetry(async () => {
        const interaction = await withTimeout(
          ai.interactions.create({
            model: GEMINI_MODEL,
            input: prompt,
            system_instruction: systemInstruction,
            generation_config: { thinking_level: 'low' },
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  explanation: { type: 'string' },
                },
                required: ['explanation'],
              },
            },
          }),
          15_000,
          'StockMatch Explanation'
        );
        return parseAndValidateJson(interaction.output_text, MatchExplainSchema);
      });

      const cleaned = {
        explanation: stripEmDashes(validated.explanation),
        source: 'ai' as const,
      };
      const generatedAt = new Date().toISOString();
      analystCache.set(cacheKey, { data: cleaned, generatedAt }, GEMINI_TTL_MS);
      res.json({ ...cleaned, generatedAt, cached: false });
    } catch {
      const fallback = {
        explanation: buildTemplateFallback(),
        source: 'template' as const,
      };
      const generatedAt = new Date().toISOString();
      res.json({ ...fallback, generatedAt, cached: false });
    }
  });

  // 8. Uncertainty summary rewrite (strictly supplied numbers, local fallback)
  router.post('/uncertainty-summary', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const breakdown = body.breakdown;
    const localSentence = String(body.localSentence ?? '').trim().slice(0, 420);
    const symbol = String(body.symbol ?? '').trim().toUpperCase().slice(0, 20);

    if (!breakdown || typeof breakdown !== 'object' || localSentence.length < 10) {
      res.status(400).json({
        error: 'Computed breakdown object and localSentence are required.',
        code: 'BAD_REQUEST',
      });
      return;
    }

    const cacheKey = hashCacheKey('uncertainty-summary', { symbol, localSentence });
    const cached = analystCache.get(cacheKey);
    if (cached) {
      res.json({ ...(cached.data as object), generatedAt: cached.generatedAt, cached: true });
      return;
    }

    try {
      const ai = getGeminiClient();
      const systemInstruction = [
        ANALYST_BASE_SYSTEM_INSTRUCTION,
        'Rewrite the provided uncertainty summary into ONE crisp, neutral, plain-language sentence (max 38 words).',
        'Use ONLY the exact numbers present in the supplied breakdown and localSentence. Never add new figures, prices, forecasts, or trading advice.',
        'Do not use em dashes.',
      ].join('\n');

      const prompt = [
        `Symbol: ${symbol || 'Instrument'}`,
        `Computed breakdown: ${JSON.stringify(breakdown)}`,
        `Local baseline sentence: "${localSentence}"`,
        'Return strict JSON: { "sentence": "<single crisp sentence>" }',
      ].join('\n');

      const validated = await callWithSingleRetry(async () => {
        const interaction = await withTimeout(
          ai.interactions.create({
            model: GEMINI_MODEL,
            input: prompt,
            system_instruction: systemInstruction,
            generation_config: { thinking_level: 'low' },
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  sentence: { type: 'string' },
                },
                required: ['sentence'],
              },
            },
          }),
          12_000,
          'Uncertainty Summary'
        );
        return parseAndValidateJson(interaction.output_text, UncertaintySummarySchema);
      });

      const cleaned = {
        sentence: stripEmDashes(validated.sentence),
        source: 'ai' as const,
      };
      const generatedAt = new Date().toISOString();
      analystCache.set(cacheKey, { data: cleaned, generatedAt }, GEMINI_TTL_MS);
      res.json({ ...cleaned, generatedAt, cached: false });
    } catch {
      res.json({
        sentence: stripEmDashes(localSentence),
        source: 'local' as const,
        generatedAt: new Date().toISOString(),
        cached: false,
      });
    }
  });

  return router;
}
