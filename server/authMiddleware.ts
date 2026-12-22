import type { NextFunction, Request, Response } from 'express';
import { getSupabaseAdmin, isSupabaseServerConfigured } from './supabaseAdmin';

export interface AuthUser {
  id: string;
  email: string | null;
  accessToken: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      authUser?: AuthUser;
    }
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

/**
 * Verifies a Bearer JWT if present and attaches `req.authUser`.
 * Missing token is allowed (demo mode). Invalid/expired token returns 401.
 */
export async function optionalAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    next();
    return;
  }

  if (!isSupabaseServerConfigured()) {
    res.status(503).json({
      error: 'Authentication is unavailable because Supabase is not configured on the server.',
      code: 'DB_NOT_CONFIGURED',
    });
    return;
  }

  try {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data?.user) {
      res.status(401).json({
        error: 'Invalid or expired session token. Please sign in again.',
        code: 'INVALID_TOKEN',
      });
      return;
    }
    req.authUser = {
      id: data.user.id,
      email: data.user.email ?? null,
      accessToken: token,
    };
    next();
  } catch {
    res.status(502).json({
      error: 'Could not verify authentication token right now.',
      code: 'AUTH_CHECK_FAILED',
    });
  }
}

/**
 * Requires a valid verified Supabase user session.
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  await optionalAuth(req, res, () => {
    if (!req.authUser) {
      res.status(401).json({
        error: 'Authentication required. Please sign in with your email account.',
        code: 'UNAUTHENTICATED',
      });
      return;
    }
    next();
  });
}
