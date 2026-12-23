import type { SupabaseClient } from '@supabase/supabase-js';

export const GEMINI_DAILY_LIMIT = 30;
export const GEMINI_LOW_QUOTA_WARNING_THRESHOLD = 10;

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

export function getUtcDateIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function getNextUtcMidnightIso(now: Date = new Date()): string {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0)
  ).toISOString();
}

export function formatQuotaResetLocalTime(resetAtIso: string): string {
  const date = new Date(resetAtIso);
  if (Number.isNaN(date.getTime())) return '00:00 UTC';
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    }).format(date);
  } catch {
    return '00:00 UTC';
  }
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
 * Reads the authenticated user's current daily Gemini usage without consuming quota.
 */
export async function getGeminiDailyQuotaStatus(
  supabase: Pick<SupabaseClient, 'from'>,
  userId: string,
  limit: number = GEMINI_DAILY_LIMIT,
  now: Date = new Date()
): Promise<GeminiQuotaResult> {
  const safeLimit = Math.max(1, Math.floor(limit));
  const todayUtc = getUtcDateIso(now);
  const resetAt = getNextUtcMidnightIso(now);

  try {
    const { data, error } = await supabase
      .from('gemini_daily_usage')
      .select('request_count')
      .eq('user_id', userId)
      .eq('usage_date', todayUtc)
      .maybeSingle<{ request_count: number }>();

    if (error) {
      return {
        allowed: true,
        used: 0,
        limit: safeLimit,
        remaining: safeLimit,
        resetAt,
      };
    }

    const used = Math.max(0, Number(data?.request_count ?? 0) || 0);
    const remaining = Math.max(0, safeLimit - used);
    return {
      allowed: remaining > 0,
      used,
      limit: safeLimit,
      remaining,
      resetAt,
    };
  } catch {
    return {
      allowed: true,
      used: 0,
      limit: safeLimit,
      remaining: safeLimit,
      resetAt,
    };
  }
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
