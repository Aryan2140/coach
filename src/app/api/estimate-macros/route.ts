import { NextResponse } from 'next/server';
import {
  readServerMacroEstimateCache,
  writeServerMacroEstimateCache,
} from '@/lib/macroEstimateCache';
import { estimateMealMacrosWithFallback } from '@/lib/macroEstimator';
import { createClient } from '@/lib/supabase/server';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Please sign in to estimate meal macros.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json(
        { error: 'Invalid request body.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const description =
      typeof (body as Record<string, unknown>).description === 'string'
        ? ((body as Record<string, unknown>).description as string).trim()
        : '';

    if (!description) {
      return NextResponse.json(
        { error: 'Enter a meal description to estimate macros.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (description.length >= 500) {
      return NextResponse.json(
        { error: 'Meal description must be under 500 characters.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const cached = readServerMacroEstimateCache(description);
    if (cached) {
      return NextResponse.json(cached, { status: 200, headers: NO_STORE_HEADERS });
    }

    const apiKey = (
      process.env.GEMINI_API_KEY ?? process.env.GOOGLE_GENERATIVE_AI_API_KEY
    )?.trim();
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            'AI macro estimation is not configured on this server. You can still log macros manually.',
        },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    try {
      const result = await estimateMealMacrosWithFallback(description, apiKey);
      writeServerMacroEstimateCache(description, result);
      return NextResponse.json(result, { status: 200, headers: NO_STORE_HEADERS });
    } catch (err) {
      const status =
        (err as Error & { status?: number }).status === 429 ? 429 : 503;
      return NextResponse.json(
        {
          error:
            status === 429
              ? 'AI estimation quota reached. Please try again shortly or log macros manually.'
              : 'Meal estimation service is temporarily unavailable. Please try again shortly or log macros manually.',
        },
        { status, headers: NO_STORE_HEADERS }
      );
    }
  } catch {
    return NextResponse.json(
      {
        error:
          'Meal estimation service is temporarily unavailable. Please try again shortly or log macros manually.',
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
