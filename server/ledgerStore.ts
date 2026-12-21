import fs from 'node:fs';
import path from 'node:path';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';

const LedgerEntrySchema = z.object({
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

  router.get('/', (_req: Request, res: Response) => {
    try {
      res.json({ entries: readLedger() });
    } catch {
      res.status(500).json({ error: 'Unable to read prediction ledger store.', code: 'STORE_ERROR' });
    }
  });

  router.post('/', (req: Request, res: Response) => {
    const parsed = LedgerEntrySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid ledger entry payload.', code: 'BAD_REQUEST' });
      return;
    }
    try {
      const entries = readLedger();
      // Immutable after creation: reject duplicate id/hash mutations
      if (entries.some((e) => e.id === parsed.data.id || e.hash === parsed.data.hash)) {
        res.status(409).json({ error: 'Ledger entry already exists and is immutable.', code: 'IMMUTABLE_ENTRY' });
        return;
      }
      const next = [parsed.data, ...entries];
      writeLedger(next);
      res.status(201).json({ entry: parsed.data });
    } catch {
      res.status(500).json({ error: 'Unable to persist prediction ledger entry.', code: 'STORE_ERROR' });
    }
  });

  return router;
}
