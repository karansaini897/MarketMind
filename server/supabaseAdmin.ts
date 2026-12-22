import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const PLACEHOLDER_PATTERNS: RegExp[] = [
  /^(my|your|enter|insert|replace|change|todo|dummy|fake|sample|example|mock|test|placeholder)[_-]?/i,
  /^<.*>$/,
  /^\[.*\]$/,
];

function isRealValue(val: string | undefined, minLen = 16): boolean {
  const trimmed = val?.trim() ?? '';
  if (trimmed.length < minLen || /\s/.test(trimmed)) return false;
  return !PLACEHOLDER_PATTERNS.some((p) => p.test(trimmed));
}

export function getSupabaseUrl(): string | null {
  const raw = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  if (!raw || !/^https:\/\/.+\.supabase\.co$/i.test(raw)) return null;
  return raw;
}

export function isSupabaseServerConfigured(): boolean {
  return Boolean(getSupabaseUrl() && isRealValue(process.env.SUPABASE_SECRET_KEY, 20));
}

let cachedAdmin: SupabaseClient | null = null;

/**
 * Server-only Supabase client using SUPABASE_SECRET_KEY (`service_role`).
 * NEVER send this key or client to the browser.
 */
export function getSupabaseAdmin(): SupabaseClient {
  const url = getSupabaseUrl();
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !isRealValue(secretKey, 20)) {
    const err = new Error('Supabase server credentials are not configured.');
    (err as Error & { code?: string }).code = 'DB_NOT_CONFIGURED';
    throw err;
  }
  if (!cachedAdmin) {
    cachedAdmin = createClient(url, secretKey!, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return cachedAdmin;
}

/**
 * Creates a request-scoped Supabase client authenticated with the user's JWT
 * so PostgreSQL Row Level Security (RLS) is enforced on every query.
 */
export function createSupabaseUserClient(accessToken: string): SupabaseClient {
  const url = getSupabaseUrl();
  const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !isRealValue(publishableKey, 20)) {
    const err = new Error('Supabase URL or publishable key is not configured.');
    (err as Error & { code?: string }).code = 'DB_NOT_CONFIGURED';
    throw err;
  }
  return createClient(url, publishableKey!, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
