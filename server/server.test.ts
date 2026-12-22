import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hashCacheKey, TTLCache } from './cache';
import { isGeminiConfigured } from './geminiClient';
import {
  CommandActionSchema,
  ExplainMoveSchema,
  MarketBriefSchema,
  NewsSentimentSchema,
  parseAndValidateJson,
  ScenarioNarrativeSchema,
} from './analystSchemas';

describe('TTLCache expiry and key hashing', () => {
  it('returns cached values within TTL and expires after TTL elapses', async () => {
    const cache = new TTLCache<string>({ maxEntries: 5 });
    cache.set('k1', 'value1', 40);
    assert.equal(cache.get('k1'), 'value1');
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(cache.get('k1'), undefined);
  });

  it('produces identical deterministic hashes for identical inputs', () => {
    const a = hashCacheKey('explain', { symbol: 'INFY', date: '2026-12-01' });
    const b = hashCacheKey('explain', { symbol: 'INFY', date: '2026-12-01' });
    const c = hashCacheKey('explain', { symbol: 'TCS', date: '2026-12-01' });
    assert.equal(a, b);
    assert.notEqual(a, c);
  });
});

describe('Gemini Zod response schema validation (mocked payloads)', () => {
  it('validates ExplainMoveSchema including fenced JSON cleanup', () => {
    const raw = '```json\n' + JSON.stringify({
      headline: 'INFY gained on sector strength',
      summary: 'Shares rose modestly alongside IT peers during the session.',
      drivers: [
        { factor: 'IT Sector Flow', direction: 'positive', evidence: 'Peers traded higher on export demand.' },
      ],
      technicalContext: 'Price remained above SMA 20.',
      sectorContext: 'IT outperformed broader NIFTY 50.',
      confidence: 'Moderate',
      caveats: ['No single decisive filing identified.'],
    }) + '\n```';
    const parsed = parseAndValidateJson(raw, ExplainMoveSchema);
    assert.equal(parsed.confidence, 'Moderate');
  });

  it('validates MarketBriefSchema, NewsSentimentSchema, and ScenarioNarrativeSchema', () => {
    const brief = parseAndValidateJson(
      JSON.stringify({
        headline: 'Balanced session across large caps',
        regimeLabel: 'Moderate Bullish',
        summary: 'Indices showed mixed dispersion with banking steady.',
        signals: [
          { instrument: 'NIFTY 50', strength: 'Moderate', whatHappened: 'Flat close', whyItMatters: 'Low volatility' },
          { instrument: 'IT', strength: 'Strong', whatHappened: 'Broad bids', whyItMatters: 'Export sensitivity' },
          { instrument: 'Banking', strength: 'Weak', whatHappened: 'Mild profit taking', whyItMatters: 'Rate path focus' },
        ],
        caveat: 'Research brief only.',
      }),
      MarketBriefSchema
    );
    assert.equal(brief.signals.length, 3);

    const sent = parseAndValidateJson(
      JSON.stringify({
        items: [
          { id: 'n1', score: 0.45, label: 'Bullish', rationale: 'Constructive margin outlook.', entities: ['TCS', 'IT'] },
        ],
      }),
      NewsSentimentSchema
    );
    assert.equal(sent.items[0].score, 0.45);

    const scen = parseAndValidateJson(
      JSON.stringify({
        language: 'en',
        narrative: 'Under a 50 bps rate hike, the portfolio falls 2.1% relative to baseline.',
        keyTakeaway: 'Rate-sensitive holdings drive the move.',
        caveat: 'Hypothetical factor-beta simulation only.',
      }),
      ScenarioNarrativeSchema
    );
    assert.equal(scen.language, 'en');
  });

  it('validates CommandActionSchema mapping for compare and runScenario', () => {
    const compare = CommandActionSchema.parse({
      name: 'compare',
      args: { symbols: ['INFY', 'TCS'], range: '6M', metric: 'returns' },
      explanation: 'Compare INFY and TCS over 6 months.',
    });
    assert.equal(compare.name, 'compare');

    const scenario = CommandActionSchema.parse({
      name: 'runScenario',
      args: { crudeOilDeltaPct: 20 },
      explanation: 'Stress test a 20% Brent crude jump.',
    });
    assert.equal(scenario.name, 'runScenario');

    assert.throws(() =>
      CommandActionSchema.parse({
        name: 'navigate',
        args: { route: '/evil-route' },
        explanation: 'Should fail validation.',
      })
    );
  });
});

describe('isGeminiConfigured placeholder key rejection', () => {
  it('rejects empty, short, whitespace, and placeholder API keys', () => {
    assert.equal(isGeminiConfigured(undefined), false);
    assert.equal(isGeminiConfigured(''), false);
    assert.equal(isGeminiConfigured('   '), false);
    assert.equal(isGeminiConfigured('short-key'), false);
    assert.equal(isGeminiConfigured('MY_GEMINI_API_KEY'), false);
    assert.equal(isGeminiConfigured('MY_GEMINI_API_KEY_123456'), false);
    assert.equal(isGeminiConfigured('YOUR_GEMINI_API_KEY_HERE'), false);
    assert.equal(isGeminiConfigured('REPLACE_WITH_YOUR_API_KEY'), false);
    assert.equal(isGeminiConfigured('<YOUR_ACTUAL_GEMINI_KEY>'), false);
    assert.equal(isGeminiConfigured('[INSERT_GEMINI_API_KEY]'), false);
    assert.equal(isGeminiConfigured('placeholder-api-key-value'), false);
    assert.equal(isGeminiConfigured('XXXXXXXXXXXXXXXXXXXXXXXX'), false);
    assert.equal(isGeminiConfigured('AIzaSyWith Space Inside 1234567890'), false);
  });

  it('accepts realistic API key shapes', () => {
    assert.equal(isGeminiConfigured('AIzaSyAbCdEfGhIjKlMnOpQrStUvWxYz1234567'), true);
    assert.equal(isGeminiConfigured('sk-gem-9f8e7d6c5b4a3210abcdef1234567890abcdef12345678'), true);
  });
});
