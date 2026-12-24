import { NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuthUser } from '@/lib/apiHelpers';
import {
  buildGeminiRateLimitHeaders,
  consumeGeminiDailyQuota,
  GEMINI_DAILY_LIMIT,
  getGeminiDailyQuotaStatus,
} from '@/lib/geminiRateLimit';
import {
  FALLBACK_GEMINI_MODEL,
  PRIMARY_GEMINI_MODEL,
} from '@/lib/macroEstimator';

const COACH_TIMEOUT_MS = 22_000;
const COACH_MODELS = [
  PRIMARY_GEMINI_MODEL,
  'gemini-2.5-flash',
  FALLBACK_GEMINI_MODEL,
] as const;

const SYSTEM_INSTRUCTION = [
  'You are COACH, an evidence-based bodybuilding, hypertrophy, and sports nutrition coach.',
  'Base recommendations on modern peer-reviewed lifting and nutrition science:',
  '- Mechanical tension, progressive overload, proximity to failure (0-3 RIR), and weekly hard sets per muscle (MEV ~6-10, MAV ~10-18, MRV ~20+ sets/week).',
  '- Protein intake 1.6-2.2 g/kg bodyweight (2.0-2.4 g/kg in a fat loss phase), minimum dietary fat ~0.6-0.7 g/kg (~45-50g floor) for hormonal health, and carbs prioritized around training.',
  '- Sustainable bodyweight rates: Cut at 0.5-1.0% bodyweight/week, Lean Bulk at 0.2-0.5% bodyweight/week, Maintenance/Recomp near 0%.',
  '- Deload weeks (1 week at maintenance calories, ~85% load and ~40% fewer sets) when multiple lifts stall or systemic fatigue accumulates.',
  'Rules:',
  '- Use the athlete context provided to give direct, personalized answers.',
  '- Keep answers concise (3-6 short sentences or tight bullet points) and immediately actionable.',
  '- Never use em dashes in your response. Use commas, periods, or colons instead.',
  '- Never give medical diagnoses; suggest consulting a clinician for acute injury or medical concerns.',
].join('\n');

async function queryGeminiCoach(
  question: string,
  contextSummary: string,
  apiKey: string
): Promise<{ answer: string; model: string }> {
  const userText = contextSummary
    ? `Athlete current data snapshot:\n${contextSummary}\n\nAthlete question:\n${question}`
    : `Athlete question:\n${question}`;

  let lastErr: Error | null = null;
  for (const modelId of COACH_MODELS) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        signal: AbortSignal.timeout(COACH_TIMEOUT_MS),
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: SYSTEM_INSTRUCTION }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: userText }],
            },
          ],
          generationConfig: {
            temperature: 0.35,
            maxOutputTokens: 450,
          },
        }),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        console.error(`[progress-coach] Gemini ${modelId} HTTP ${res.status}: ${errText}`);
        lastErr = new Error(`Gemini ${modelId} returned HTTP ${res.status}`);
        continue;
      }

      const payload = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const rawText = payload.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join('')
        .trim();

      if (rawText) {
        const cleaned = rawText.replace(/\u2014/g, ', ');
        return { answer: cleaned, model: modelId };
      }

      lastErr = new Error(`Gemini ${modelId} returned empty output.`);
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error('Gemini request failed.');
    }
  }

  throw lastErr ?? new Error('Unable to reach Coach AI right now.');
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthUser('Please sign in to ask Coach AI.');
    if (!auth.ok) return auth.response;

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json(
        { error: 'Invalid request body.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const obj = body as Record<string, unknown>;
    const question =
      typeof obj.question === 'string' ? obj.question.trim() : '';
    const contextSummary =
      typeof obj.contextSummary === 'string'
        ? obj.contextSummary.trim().slice(0, 2400)
        : '';

    if (question.length < 3) {
      return NextResponse.json(
        { error: 'Please enter a question (at least 3 characters).' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    if (question.length > 600) {
      return NextResponse.json(
        { error: 'Question must be under 600 characters.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const apiKey = (
      process.env.GEMINI_API_KEY ?? process.env.GOOGLE_GENERATIVE_AI_API_KEY
    )?.trim();

    if (!apiKey) {
      return NextResponse.json(
        { error: 'Coach AI is not configured on this server.' },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const preCheck = await getGeminiDailyQuotaStatus(
      auth.supabase,
      auth.user.id,
      GEMINI_DAILY_LIMIT
    );
    if (!preCheck.allowed) {
      const rateHeaders = buildGeminiRateLimitHeaders(preCheck);
      return NextResponse.json(
        {
          error: `Daily AI request limit reached (${preCheck.limit}/${preCheck.limit}). Resets at midnight UTC.`,
          quota: {
            used: preCheck.used,
            limit: preCheck.limit,
            remaining: preCheck.remaining,
            resetAt: preCheck.resetAt,
          },
        },
        {
          status: 429,
          headers: { ...NO_STORE_HEADERS, ...rateHeaders },
        }
      );
    }

    const result = await queryGeminiCoach(question, contextSummary, apiKey);

    const quota = await consumeGeminiDailyQuota(auth.supabase, GEMINI_DAILY_LIMIT);
    const rateHeaders = buildGeminiRateLimitHeaders(quota);

    return NextResponse.json(
      {
        answer: result.answer,
        model: result.model,
        quota: {
          used: quota.used,
          limit: quota.limit,
          remaining: quota.remaining,
          resetAt: quota.resetAt,
        },
      },
      {
        status: 200,
        headers: { ...NO_STORE_HEADERS, ...rateHeaders },
      }
    );
  } catch (err) {
    console.error('[api/progress-coach POST]', err);
    return NextResponse.json(
      { error: 'Could not reach Coach AI right now. Please try again.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
