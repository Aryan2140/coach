import { NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuthUser } from '@/lib/apiHelpers';
import {
  buildGeminiRateLimitHeaders,
  GEMINI_DAILY_LIMIT,
  getGeminiDailyQuotaStatus,
} from '@/lib/geminiRateLimit';

export async function GET() {
  try {
    const auth = await requireAuthUser('Please sign in to view AI quota.');
    if (!auth.ok) return auth.response;

    const quota = await getGeminiDailyQuotaStatus(
      auth.supabase,
      auth.user.id,
      GEMINI_DAILY_LIMIT
    );

    return NextResponse.json(
      {
        used: quota.used,
        limit: quota.limit,
        remaining: quota.remaining,
        resetAt: quota.resetAt,
      },
      {
        status: 200,
        headers: {
          ...NO_STORE_HEADERS,
          ...buildGeminiRateLimitHeaders(quota),
        },
      }
    );
  } catch (err) {
    console.error('[api/ai/quota GET]', err);
    return NextResponse.json(
      { error: 'Failed to load AI request quota.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
