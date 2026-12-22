import fs from 'node:fs';
import path from 'node:path';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { resolveServerPrice } from './marketPrice';
import { createSupabaseUserClient, isSupabaseServerConfigured } from './supabaseAdmin';

export const LedgerEntrySchema = z.object({
  id: z.string().min(4).max(80),
  symbol: z.string().min(1).max(22),
  horizon: z.enum(['1D', '1W', '1M', '3M']),
  createdAt: z.string().min(8).max(40),
  priceAtCreation: z.number().positive(),
  direction: z.enum(['Bullish', 'Bearish', 'Neutral']),
  rangeLow: z.number().positive(),
  rangeHigh: z.number().positive(),
  statedConfidence: z.number().min(1).max(100),
  modelId: z.string().min(1).max(60),
  hash: z.string().min(6).max(128),
  source: z.enum(['live', 'delayed', 'demo']),
  // Scoring fields populated once matured
  maturedAt: z.string().optional(),
  actualPrice: z.number().positive().optional(),
  outcome: z.enum(['Pending', 'Hit', 'Directional Hit', 'Missed']).optional(),
  errorPct: z.number().optional(),
  inRange: z.boolean().optional(),
});

const DATA_DIR = path.resolve(process.cwd(), '.data');
const LEDGER_FILE = path.resolve(DATA_DIR, 'prediction-ledger.json');

function ensureSafePath(target: string): void {
  const resolved = path.resolve(target);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Unsafe ledger file path rejected.');
  }
}

function readLedger(): z.infer<typeof LedgerEntrySchema>[] {
  ensureSafePath(LEDGER_FILE);
  if (!fs.existsSync(LEDGER_FILE)) return [];
  try {
    const raw = fs.readFileSync(LEDGER_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => LedgerEntrySchema.safeParse(item).success);
  } catch {
    return [];
  }
}

function writeLedger(entries: z.infer<typeof LedgerEntrySchema>[]): void {
  ensureSafePath(LEDGER_FILE);
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(LEDGER_FILE, JSON.stringify(entries.slice(0, 500), null, 2), 'utf8');
}

export function createLedgerRouter(): Router {
  const router = Router();

  router.get('/', async (req: Request, res: Response) => {
    if (req.authUser && isSupabaseServerConfigured()) {
      try {
        const db = createSupabaseUserClient(req.authUser.accessToken);
        const { data: rows, error } = await db
          .from('prediction_ledger')
          .select(
            'id, symbol, horizon, created_at, price_at_creation, direction, range_low, range_high, stated_confidence, model_id, entry_hash, source, payload'
          )
          .order('created_at', { ascending: false })
          .limit(500);

        if (error) {
          res.status(502).json({ error: 'Unable to load prediction ledger from database.', code: 'DB_ERROR' });
          return;
        }

        const { data: outcomes } = await db
          .from('prediction_outcomes')
          .select('ledger_id, matured_at, actual_price, outcome, error_pct, in_range');

        const outcomeMap = new Map<
          string,
          { matured_at: string; actual_price: number; outcome: string; error_pct: number | null; in_range: boolean | null }
        >();
        for (const o of outcomes ?? []) {
          outcomeMap.set(o.ledger_id, o);
        }

        const entries = (rows ?? []).map((r) => {
          const out = outcomeMap.get(r.id);
          return {
            id: r.id,
            symbol: r.symbol,
            horizon: r.horizon,
            createdAt: r.created_at,
            priceAtCreation: Number(r.price_at_creation),
            direction: r.direction,
            rangeLow: Number(r.range_low),
            rangeHigh: Number(r.range_high),
            statedConfidence: Number(r.stated_confidence),
            modelId: r.model_id,
            hash: r.entry_hash,
            source: r.source,
            serverVerified: true,
            ...(out
              ? {
                  maturedAt: out.matured_at,
                  actualPrice: Number(out.actual_price),
                  outcome: out.outcome,
                  errorPct: out.error_pct !== null ? Number(out.error_pct) : undefined,
                  inRange: out.in_range ?? undefined,
                }
              : { outcome: 'Pending' }),
          };
        });

        res.json({ entries, storage: 'supabase' });
        return;
      } catch {
        res.status(502).json({ error: 'Unable to read prediction ledger from database.', code: 'DB_ERROR' });
        return;
      }
    }

    try {
      res.json({ entries: readLedger(), storage: 'demo-local' });
    } catch {
      res.status(500).json({ error: 'Unable to read prediction ledger store.', code: 'STORE_ERROR' });
    }
  });

  router.post('/', async (req: Request, res: Response) => {
    const parsed = LedgerEntrySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid ledger entry payload.', code: 'BAD_REQUEST' });
      return;
    }

    // Rule 1: The server always sets the prediction entry price from its own market data.
    const serverQuote = await resolveServerPrice(parsed.data.symbol);
    if (!serverQuote) {
      res.status(400).json({
        error: `Could not resolve a verified server price for symbol "${parsed.data.symbol}".`,
        code: 'UNKNOWN_SYMBOL',
      });
      return;
    }

    if (req.authUser && isSupabaseServerConfigured()) {
      try {
        const db = createSupabaseUserClient(req.authUser.accessToken);
        const { data: inserted, error } = await db
          .from('prediction_ledger')
          .insert({
            user_id: req.authUser.id,
            id: parsed.data.id,
            symbol: serverQuote.symbol,
            horizon: parsed.data.horizon,
            price_at_creation: serverQuote.price,
            direction: parsed.data.direction,
            range_low: parsed.data.rangeLow,
            range_high: parsed.data.rangeHigh,
            stated_confidence: parsed.data.statedConfidence,
            model_id: parsed.data.modelId,
            entry_hash: parsed.data.hash,
            source: serverQuote.source,
            payload: {
              clientPriceIgnored: parsed.data.priceAtCreation,
              priceResolvedAt: serverQuote.asOf,
            },
          })
          .select(
            'id, symbol, horizon, created_at, price_at_creation, direction, range_low, range_high, stated_confidence, model_id, entry_hash, source'
          )
          .single();

        if (error) {
          if (error.code === '23505') {
            res.status(409).json({
              error: 'Ledger entry already exists and is immutable.',
              code: 'IMMUTABLE_ENTRY',
            });
            return;
          }
          res.status(502).json({ error: 'Unable to save ledger entry to database.', code: 'DB_ERROR' });
          return;
        }

        res.status(201).json({
          storage: 'supabase',
          entry: {
            id: inserted.id,
            symbol: inserted.symbol,
            horizon: inserted.horizon,
            createdAt: inserted.created_at,
            priceAtCreation: Number(inserted.price_at_creation),
            direction: inserted.direction,
            rangeLow: Number(inserted.range_low),
            rangeHigh: Number(inserted.range_high),
            statedConfidence: Number(inserted.stated_confidence),
            modelId: inserted.model_id,
            hash: inserted.entry_hash,
            source: inserted.source,
            outcome: 'Pending',
            serverVerified: true,
          },
        });
        return;
      } catch {
        res.status(502).json({ error: 'Unable to persist prediction ledger entry.', code: 'DB_ERROR' });
        return;
      }
    }

    // Demo fallback (unauthenticated): keep JSON file working without login.
    try {
      const entries = readLedger();
      if (entries.some((e) => e.id === parsed.data.id || e.hash === parsed.data.hash)) {
        res.status(409).json({ error: 'Ledger entry already exists and is immutable.', code: 'IMMUTABLE_ENTRY' });
        return;
      }
      const authoritative = {
        ...parsed.data,
        symbol: serverQuote.symbol,
        priceAtCreation: serverQuote.price,
        source: serverQuote.source,
        createdAt: new Date().toISOString(),
      };
      writeLedger([authoritative, ...entries]);
      res.status(201).json({ entry: authoritative, storage: 'demo-local' });
    } catch {
      res.status(500).json({ error: 'Unable to persist prediction ledger entry.', code: 'STORE_ERROR' });
    }
  });

  return router;
}
