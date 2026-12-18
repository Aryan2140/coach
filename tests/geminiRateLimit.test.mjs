import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGeminiRateLimitHeaders,
  consumeGeminiDailyQuota,
  GEMINI_DAILY_LIMIT,
  getNextUtcMidnightIso,
} from '../src/lib/geminiRateLimit.ts';

test('GEMINI_DAILY_LIMIT is set to 30 calls per day', () => {
  assert.equal(GEMINI_DAILY_LIMIT, 30);
});

test('getNextUtcMidnightIso returns next UTC midnight ISO timestamp', () => {
  const iso = getNextUtcMidnightIso(new Date('2026-12-18T15:42:10.500Z'));
  assert.equal(iso, '2026-12-19T00:00:00.000Z');
});

test('buildGeminiRateLimitHeaders exposes standard X-RateLimit headers', () => {
  const headers = buildGeminiRateLimitHeaders({
    allowed: true,
    used: 5,
    limit: 30,
    remaining: 25,
    resetAt: '2026-12-19T00:00:00.000Z',
  });
  assert.deepEqual(headers, {
    'X-RateLimit-Limit': '30',
    'X-RateLimit-Remaining': '25',
    'X-RateLimit-Reset': '2026-12-19T00:00:00.000Z',
  });
});

test('consumeGeminiDailyQuota allows requests under the limit and blocks at 30', async () => {
  const calls = [];
  const supabaseAllow = {
    async rpc(fn, args) {
      calls.push({ fn, args });
      return {
        data: [
          {
            allowed: true,
            current_count: 12,
            remaining: 18,
            reset_at: '2026-12-19T00:00:00.000Z',
          },
        ],
        error: null,
      };
    },
  };

  const allowedRes = await consumeGeminiDailyQuota(supabaseAllow);
  assert.equal(allowedRes.allowed, true);
  assert.equal(allowedRes.used, 12);
  assert.equal(allowedRes.limit, 30);
  assert.equal(allowedRes.remaining, 18);
  assert.equal(calls[0].fn, 'consume_gemini_daily_quota');
  assert.equal(calls[0].args.p_limit, 30);

  const supabaseBlock = {
    async rpc() {
      return {
        data: [
          {
            allowed: false,
            current_count: 30,
            remaining: 0,
            reset_at: '2026-12-19T00:00:00.000Z',
          },
        ],
        error: null,
      };
    },
  };

  const blockedRes = await consumeGeminiDailyQuota(supabaseBlock);
  assert.equal(blockedRes.allowed, false);
  assert.equal(blockedRes.used, 30);
  assert.equal(blockedRes.remaining, 0);
});

test('consumeGeminiDailyQuota fails open gracefully if RPC migration is not applied', async () => {
  const supabaseMissing = {
    async rpc() {
      return {
        data: null,
        error: {
          code: 'PGRST202',
          message: 'Could not find the function public.consume_gemini_daily_quota(p_limit)',
        },
      };
    },
  };

  const res = await consumeGeminiDailyQuota(supabaseMissing);
  assert.equal(res.allowed, true);
  assert.equal(res.limit, 30);
  assert.equal(res.remaining, 30);
});
