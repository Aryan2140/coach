import type { SupabaseClient } from '@supabase/supabase-js';

export const GEMINI_DAILY_LIMIT = 30;

export interface GeminiQuotaResult {
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
  resetAt: string;
}

interface ConsumeQuotaRow {
  allowed: boolean;
  current_count: number;
  remaining: number;
  reset_at: string;
}

export function getNextUtcMidnightIso(now: Date = new Date()): string {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0)
  ).toISOString();
}

export function buildGeminiRateLimitHeaders(
  quota: GeminiQuotaResult
): Record<string, string> {
  return {
    'X-RateLimit-Limit': String(quota.limit),
    'X-RateLimit-Remaining': String(quota.remaining),
    'X-RateLimit-Reset': quota.resetAt,
  };
}

/**
 * Atomically checks and increments the authenticated user's daily Gemini API quota
 * via Postgres RPC (`consume_gemini_daily_quota`).
 */
export async function consumeGeminiDailyQuota(
  supabase: Pick<SupabaseClient, 'rpc'>,
  limit: number = GEMINI_DAILY_LIMIT
): Promise<GeminiQuotaResult> {
  const safeLimit = Math.max(1, Math.floor(limit));
  const { data, error } = await supabase.rpc('consume_gemini_daily_quota', {
    p_limit: safeLimit,
  });

  if (error) {
    // Gracefully fail open only if the migration has not been applied yet.
    const msg = (error.message ?? '').toLowerCase();
    if (
      error.code === '42883' ||
      error.code === 'PGRST202' ||
      msg.includes('could not find the function') ||
      msg.includes('consume_gemini_daily_quota')
    ) {
      console.warn(
        '[geminiRateLimit] consume_gemini_daily_quota RPC missing; run migration 20261218000003_gemini_rate_limits.sql.'
      );
      return {
        allowed: true,
        used: 0,
        limit: safeLimit,
        remaining: safeLimit,
        resetAt: getNextUtcMidnightIso(),
      };
    }

    throw new Error(`Failed to check Gemini daily quota: ${error.message}`);
  }

  const row = (Array.isArray(data) ? data[0] : data) as ConsumeQuotaRow | undefined;
  if (!row) {
    throw new Error('Empty response from consume_gemini_daily_quota RPC.');
  }

  return {
    allowed: Boolean(row.allowed),
    used: Math.max(0, Number(row.current_count) || 0),
    limit: safeLimit,
    remaining: Math.max(0, Number(row.remaining) || 0),
    resetAt: typeof row.reset_at === 'string' && row.reset_at ? row.reset_at : getNextUtcMidnightIso(),
  };
}
