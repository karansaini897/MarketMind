import type { NextFunction, Request, Response } from 'express';

interface Bucket {
  timestamps: number[];
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyPrefix?: string;
}) {
  const buckets = new Map<string, Bucket>();
  const prefix = options.keyPrefix ?? 'rl';

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const cutoff = now - options.windowMs;
    const rawIp = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${prefix}:${rawIp}`;

    const existing = buckets.get(key) ?? { timestamps: [] };
    const recent = existing.timestamps.filter((t) => t > cutoff);

    if (recent.length >= options.maxRequests) {
      res.setHeader('Retry-After', String(Math.ceil(options.windowMs / 1000)));
      res.status(429).json({
        error: 'Too many requests. Please wait a moment before trying again.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    recent.push(now);
    buckets.set(key, { timestamps: recent });

    // Light cleanup to prevent unbounded growth
    if (buckets.size > 2000) {
      for (const [k, b] of buckets.entries()) {
        const alive = b.timestamps.filter((t) => t > cutoff);
        if (alive.length === 0) buckets.delete(k);
        else buckets.set(k, { timestamps: alive });
      }
    }

    next();
  };
}
