import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createAnalystRouter } from './server/analystRoutes';
import { optionalAuth } from './server/authMiddleware';
import { isGeminiConfigured, GEMINI_MODEL } from './server/geminiClient';
import { createLedgerRouter } from './server/ledgerStore';
import { createMarketRouter } from './server/marketRoutes';
import { createNewsRouter } from './server/newsRoutes';
import { createRateLimiter } from './server/rateLimiter';
import { isSupabaseServerConfigured } from './server/supabaseAdmin';
import { createUserRouter } from './server/userRoutes';
import { createTradingRouter } from './server/tradingRoutes';


const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function bootstrap() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline security headers
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.use(express.json({ limit: '256kb' }));

  // Health & capabilities probe
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      app: 'marketpulse-ai',
      mode: IS_PROD ? 'production' : 'development',
      geminiConfigured: isGeminiConfigured(),
      geminiModel: GEMINI_MODEL,
      supabaseConfigured: isSupabaseServerConfigured(),
      timestamp: new Date().toISOString(),
    });
  });

  // Per-user (authenticated) or strict demo (unauthenticated) rate limits
  app.use(
    '/api/market',
    createRateLimiter({ windowMs: 60_000, maxRequests: 120, keyPrefix: 'market' }),
    createMarketRouter()
  );

  app.use(
    '/api/analyst',
    optionalAuth,
    createRateLimiter({ windowMs: 60_000, maxRequests: 25, demoMaxRequests: 3, keyPrefix: 'analyst' }),
    createAnalystRouter()
  );

  app.use(
    '/api/ledger',
    optionalAuth,
    createRateLimiter({ windowMs: 60_000, maxRequests: 40, demoMaxRequests: 15, keyPrefix: 'ledger' }),
    createLedgerRouter()
  );

  app.use(
    '/api/news',
    optionalAuth,
    createRateLimiter({ windowMs: 60_000, maxRequests: 30, demoMaxRequests: 4, keyPrefix: 'news' }),
    createNewsRouter()
  );

  app.use(
    '/api/user',
    createRateLimiter({ windowMs: 60_000, maxRequests: 60, keyPrefix: 'user' }),
    createUserRouter()
  );
app.use(
  '/api/trading',
  createRateLimiter({
    windowMs: 60_000,
    maxRequests: 20,
    keyPrefix: 'trading',
  }),
  createTradingRouter()
);

  // Unknown API route returns consistent JSON error shape
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.', code: 'NOT_FOUND' });
  });

  // Error middleware for malformed JSON or uncaught Express errors
  app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON request body.', code: 'INVALID_JSON' });
      return;
    }
    res.status(err.status ?? 500).json({
      error: IS_PROD ? 'Internal server error.' : err.message || 'Internal server error.',
      code: 'INTERNAL_ERROR',
    });
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));
    app.use((req: Request, res: Response) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(503).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[marketpulse-ai] server running on http://0.0.0.0:${PORT} (${IS_PROD ? 'prod' : 'dev'}, gemini=${isGeminiConfigured() ? 'ready' : 'unconfigured'})`
    );
  });
}

bootstrap().catch((err) => {
  console.error('[marketpulse-ai] fatal boot error:', err);
  process.exit(1);
});
