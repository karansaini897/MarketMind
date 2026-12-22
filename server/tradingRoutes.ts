
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth } from './authMiddleware';
import { createSupabaseUserClient } from './supabaseAdmin';
import { resolveServerPrice } from './marketPrice';

const ExecuteTradeSchema = z.object({
  clientOrderId: z.string().trim().min(1).max(80),
  symbol: z.string().trim().toUpperCase().regex(/^[A-Z0-9^._&-]{1,22}$/),
  side: z.enum(['BUY', 'SELL']),
  quantity: z.number().positive().max(1_000_000),
}).strict();

export function createTradingRouter(): Router {
  const router = Router();

  // All trading endpoints require a signed-in user.
  router.use(requireAuth);

  // Execute a paper trade using a server-resolved market price.
  router.post('/execute', async (req: Request, res: Response) => {
    const parsed = ExecuteTradeSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid trade details.',
        code: 'BAD_REQUEST',
      });
      return;
    }

    try {
      const { symbol, side, quantity, clientOrderId } = parsed.data;

      // Never trust a price submitted by the frontend.
      const market = await resolveServerPrice(symbol);

      if (!market) {
        res.status(404).json({
          error: 'Unable to resolve a market price for this symbol.',
          code: 'PRICE_UNAVAILABLE',
        });
        return;
      }

      const db = createSupabaseUserClient(req.authUser!.accessToken);

      // PostgreSQL performs validation, balance updates and trade insertion
      // atomically, preventing simultaneous orders from overspending.
      const { data, error } = await db.rpc('execute_paper_trade', {
        p_client_order_id: clientOrderId,
        p_symbol: symbol,
        p_side: side,
        p_quantity: quantity,
        p_fill_price: market.price,
        p_fees: 0,
        p_slippage_bps: 0,
        p_source: market.source,
      });

      if (error) {
        const message = error.message || '';

        if (
          message.includes('INSUFFICIENT_CASH') ||
          message.includes('INSUFFICIENT_HOLDINGS') ||
          message.includes('INVALID_TRADE') ||
          message.includes('INVALID_ORDER')
        ) {
          res.status(400).json({
            error: message,
            code: 'TRADE_REJECTED',
          });
          return;
        }

        if (message.includes('DUPLICATE_ORDER')) {
          res.status(409).json({
            error: 'This order ID has already been used.',
            code: 'DUPLICATE_ORDER',
          });
          return;
        }

        console.error('Paper trade execution failed:', error);
        res.status(502).json({
          error: 'Could not execute paper trade.',
          code: 'DB_ERROR',
        });
        return;
      }

      const result = data as Record<string, unknown> | null;

      res.status(result?.idempotent === true ? 200 : 201).json({
        ok: true,
        ...result,
        market: {
          symbol: market.symbol,
          price: market.price,
          source: market.source,
          asOf: market.asOf,
        },
      });
    } catch (error) {
      console.error('Trading route error:', error);
      res.status(500).json({
        error: 'Unexpected error while executing trade.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  return router;
}
