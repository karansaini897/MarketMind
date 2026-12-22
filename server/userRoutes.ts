import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth } from './authMiddleware';
import { createSupabaseUserClient } from './supabaseAdmin';

const SymbolSchema = z.string().trim().toUpperCase().regex(/^[A-Z0-9^._&-]{1,22}$/);

const ProfilePatchSchema = z.object({
  displayName: z.string().trim().max(80).optional(),
  preferences: z.record(z.string(), z.unknown()).optional(),
});

const PortfolioCreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  holdings: z.array(z.record(z.string(), z.unknown())).default([]),
});

const PaperAccountPatchSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  startingCash: z.number().min(0).max(1_000_000_000).optional(),
  cashBalance: z.number().min(0).max(1_000_000_000).optional(),
  settings: z.record(z.string(), z.unknown()).optional(),
});

const PaperTradeSchema = z.object({
  clientOrderId: z.string().trim().min(1).max(80),
  symbol: SymbolSchema,
  side: z.enum(['BUY', 'SELL']),
  quantity: z.number().positive(),
  fillPrice: z.number().positive(),
  fees: z.number().min(0).default(0),
  slippageBps: z.number().min(0).default(0),
  source: z.enum(['live', 'delayed', 'demo']).default('demo'),
  executedAt: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).default({}),
});

const SafeImportSchema = z.object({
  watchlists: z.array(SymbolSchema).max(200).optional(),
  portfolios: z.array(PortfolioCreateSchema).max(20).optional(),
  paperTrades: z.array(PaperTradeSchema).max(500).optional(),
});

export function createUserRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  // Profile
  router.get('/profile', async (req: Request, res: Response) => {
    const db = createSupabaseUserClient(req.authUser!.accessToken);
    const { data, error } = await db
      .from('profiles')
      .select('id, display_name, preferences, created_at, updated_at')
      .eq('id', req.authUser!.id)
      .maybeSingle();
    if (error) {
      res.status(502).json({ error: 'Failed to load profile.', code: 'DB_ERROR' });
      return;
    }
    res.json({ profile: data, email: req.authUser!.email });
  });

  router.patch('/profile', async (req: Request, res: Response) => {
    const parsed = ProfilePatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile update payload.', code: 'BAD_REQUEST' });
      return;
    }
    const db = createSupabaseUserClient(req.authUser!.accessToken);
    const patch: Record<string, unknown> = {};
    if (parsed.data.displayName !== undefined) patch.display_name = parsed.data.displayName;
    if (parsed.data.preferences !== undefined) patch.preferences = parsed.data.preferences;
    const { data, error } = await db
      .from('profiles')
      .upsert({ id: req.authUser!.id, ...patch })
      .select('id, display_name, preferences, updated_at')
      .single();
    if (error) {
      res.status(502).json({ error: 'Failed to update profile.', code: 'DB_ERROR' });
      return;
    }
    res.json({ profile: data });
  });

  // Watchlists
  router.get('/watchlists', async (req: Request, res: Response) => {
    const db = createSupabaseUserClient(req.authUser!.accessToken);
    const { data, error } = await db
      .from('watchlists')
      .select('id, symbol, created_at')
      .order('created_at', { ascending: true });
    if (error) {
      res.status(502).json({ error: 'Failed to load watchlist.', code: 'DB_ERROR' });
      return;
    }
    res.json({ items: data ?? [] });
  });

  router.post('/watchlists', async (req: Request, res: Response) => {
    const parsed = z.object({ symbol: SymbolSchema }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid symbol is required.', code: 'BAD_REQUEST' });
      return;
    }
    const db = createSupabaseUserClient(req.authUser!.accessToken);
    const { data, error } = await db
      .from('watchlists')
      .upsert(
        { user_id: req.authUser!.id, symbol: parsed.data.symbol },
        { onConflict: 'user_id,symbol' }
      )
      .select('id, symbol, created_at')
      .single();
    if (error) {
      res.status(502).json({ error: 'Failed to add symbol to watchlist.', code: 'DB_ERROR' });
      return;
    }
    res.status(201).json({ item: data });
  });

  router.delete('/watchlists/:symbol', async (req: Request, res: Response) => {
    const parsed = SymbolSchema.safeParse(req.params.symbol);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid symbol.', code: 'BAD_REQUEST' });
      return;
    }
    const db = createSupabaseUserClient(req.authUser!.accessToken);
    const { error } = await db
      .from('watchlists')
      .delete()
      .eq('user_id', req.authUser!.id)
      .eq('symbol', parsed.data);
    if (error) {
      res.status(502).json({ error: 'Failed to remove symbol from watchlist.', code: 'DB_ERROR' });
      return;
    }
    res.json({ ok: true });
  });

  // Portfolios
  router.get('/portfolios', async (req: Request, res: Response) => {
    const db = createSupabaseUserClient(req.authUser!.accessToken);
    const { data, error } = await db
      .from('portfolios')
      .select('id, name, holdings, created_at, updated_at')
      .order('created_at', { ascending: true });
    if (error) {
      res.status(502).json({ error: 'Failed to load portfolios.', code: 'DB_ERROR' });
      return;
    }
    res.json({ portfolios: data ?? [] });
  });

  router.post('/portfolios', async (req: Request, res: Response) => {
    const parsed = PortfolioCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid portfolio payload.', code: 'BAD_REQUEST' });
      return;
    }
    const db = createSupabaseUserClient(req.authUser!.accessToken);
    const { data, error } = await db
      .from('portfolios')
      .insert({ user_id: req.authUser!.id, name: parsed.data.name, holdings: parsed.data.holdings })
      .select('id, name, holdings, created_at, updated_at')
      .single();
    if (error) {
      res.status(502).json({ error: 'Failed to create portfolio.', code: 'DB_ERROR' });
      return;
    }
    res.status(201).json({ portfolio: data });
  });

  router.delete('/portfolios/:id', async (req: Request, res: Response) => {
    const db = createSupabaseUserClient(req.authUser!.accessToken);
    const { error } = await db
      .from('portfolios')
      .delete()
      .eq('id', req.params.id)
      .eq('user_id', req.authUser!.id);
    if (error) {
      res.status(502).json({ error: 'Failed to delete portfolio.', code: 'DB_ERROR' });
      return;
    }
    res.json({ ok: true });
  });

  // Paper account
  router.get('/paper-account', async (req: Request, res: Response) => {
    const db = createSupabaseUserClient(req.authUser!.accessToken);
    const { data, error } = await db
      .from('paper_accounts')
      .select('id, name, starting_cash, cash_balance, settings, updated_at')
      .eq('user_id', req.authUser!.id)
      .maybeSingle();
    if (error) {
      res.status(502).json({ error: 'Failed to load paper account.', code: 'DB_ERROR' });
      return;
    }
    res.json({ account: data });
  });

  router.patch('/paper-account', async (req: Request, res: Response) => {
    const parsed = PaperAccountPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid paper account payload.', code: 'BAD_REQUEST' });
      return;
    }
    const db = createSupabaseUserClient(req.authUser!.accessToken);
    const patch: Record<string, unknown> = { user_id: req.authUser!.id };
    if (parsed.data.name !== undefined) patch.name = parsed.data.name;
    if (parsed.data.startingCash !== undefined) patch.starting_cash = parsed.data.startingCash;
    if (parsed.data.cashBalance !== undefined) patch.cash_balance = parsed.data.cashBalance;
    if (parsed.data.settings !== undefined) patch.settings = parsed.data.settings;
    const { data, error } = await db
      .from('paper_accounts')
      .upsert(patch, { onConflict: 'user_id' })
      .select('id, name, starting_cash, cash_balance, settings, updated_at')
      .single();
    if (error) {
      res.status(502).json({ error: 'Failed to update paper account.', code: 'DB_ERROR' });
      return;
    }
    res.json({ account: data });
  });

  // Paper trades
  router.get('/paper-trades', async (req: Request, res: Response) => {
    const db = createSupabaseUserClient(req.authUser!.accessToken);
    const { data, error } = await db
      .from('paper_trades')
      .select('id, account_id, client_order_id, symbol, side, quantity, fill_price, fees, slippage_bps, source, executed_at, metadata')
      .order('executed_at', { ascending: false })
      .limit(500);
    if (error) {
      res.status(502).json({ error: 'Failed to load paper trades.', code: 'DB_ERROR' });
      return;
    }
    res.json({ trades: data ?? [] });
  });

  router.post('/paper-trades', async (req: Request, res: Response) => {
    const parsed = PaperTradeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid paper trade payload.', code: 'BAD_REQUEST' });
      return;
    }
    const db = createSupabaseUserClient(req.authUser!.accessToken);
    const { data: account } = await db
      .from('paper_accounts')
      .select('id')
      .eq('user_id', req.authUser!.id)
      .maybeSingle();
    if (!account) {
      res.status(400).json({ error: 'Paper account not found.', code: 'ACCOUNT_MISSING' });
      return;
    }
    const { data, error } = await db
      .from('paper_trades')
      .upsert(
        {
          user_id: req.authUser!.id,
          account_id: account.id,
          client_order_id: parsed.data.clientOrderId,
          symbol: parsed.data.symbol,
          side: parsed.data.side,
          quantity: parsed.data.quantity,
          fill_price: parsed.data.fillPrice,
          fees: parsed.data.fees,
          slippage_bps: parsed.data.slippageBps,
          source: parsed.data.source,
          ...(parsed.data.executedAt ? { executed_at: parsed.data.executedAt } : {}),
          metadata: parsed.data.metadata,
        },
        { onConflict: 'user_id,client_order_id' }
      )
      .select('id, account_id, client_order_id, symbol, side, quantity, fill_price, fees, slippage_bps, source, executed_at, metadata')
      .single();
    if (error) {
      res.status(502).json({ error: 'Failed to save paper trade.', code: 'DB_ERROR' });
      return;
    }
    res.status(201).json({ trade: data });
  });

  // Reset Paper Account: deletes only the authenticated user's own trades
  router.delete('/paper-trades', async (req: Request, res: Response) => {
    const db = createSupabaseUserClient(req.authUser!.accessToken);
    const { error } = await db.from('paper_trades').delete().eq('user_id', req.authUser!.id);
    if (error) {
      res.status(502).json({ error: 'Failed to clear paper trades.', code: 'DB_ERROR' });
      return;
    }
    res.json({ ok: true });
  });

  // Safe import of non-ledger localStorage data (explicitly EXCLUDES old local predictions!)
  router.post('/import', async (req: Request, res: Response) => {
    const parsed = SafeImportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid import payload.', code: 'BAD_REQUEST' });
      return;
    }
    const db = createSupabaseUserClient(req.authUser!.accessToken);
    const summary = { watchlists: 0, portfolios: 0, paperTrades: 0, predictionsSkipped: true };

    if (parsed.data.watchlists?.length) {
      const rows = parsed.data.watchlists.map((symbol) => ({ user_id: req.authUser!.id, symbol }));
      const { error } = await db.from('watchlists').upsert(rows, { onConflict: 'user_id,symbol' });
      if (!error) summary.watchlists = rows.length;
    }

    if (parsed.data.portfolios?.length) {
      const rows = parsed.data.portfolios.map((p) => ({
        user_id: req.authUser!.id,
        name: p.name,
        holdings: p.holdings,
      }));
      const { error } = await db.from('portfolios').insert(rows);
      if (!error) summary.portfolios = rows.length;
    }

    if (parsed.data.paperTrades?.length) {
      const { data: account } = await db
        .from('paper_accounts')
        .select('id')
        .eq('user_id', req.authUser!.id)
        .maybeSingle();
      if (account) {
        const rows = parsed.data.paperTrades.map((t) => ({
          user_id: req.authUser!.id,
          account_id: account.id,
          client_order_id: t.clientOrderId,
          symbol: t.symbol,
          side: t.side,
          quantity: t.quantity,
          fill_price: t.fillPrice,
          fees: t.fees,
          slippage_bps: t.slippageBps,
          source: t.source,
          ...(t.executedAt ? { executed_at: t.executedAt } : {}),
          metadata: t.metadata,
        }));
        const { error } = await db
          .from('paper_trades')
          .upsert(rows, { onConflict: 'user_id,client_order_id' });
        if (!error) summary.paperTrades = rows.length;
      }
    }

    res.json({ ok: true, summary });
  });

  return router;
}
