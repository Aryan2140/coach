import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const PRIMARY_MODEL = 'gemini-3.1-flash-lite-preview';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';
const REQUEST_TIMEOUT_MS = 8_000;
const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

export interface MacroBreakdownItem {
  item: string;
  portion: string;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export interface EstimatedMealResponse {
  meal_name: string;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fibre_g: number;
  model_used: typeof PRIMARY_MODEL | typeof FALLBACK_MODEL;
  breakdown: MacroBreakdownItem[];
}

function round1(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 10) / 10;
}

function roundInt(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num);
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

function parseGeminiPayload(
  rawText: string,
  modelId: typeof PRIMARY_MODEL | typeof FALLBACK_MODEL
): EstimatedMealResponse | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJsonText(rawText));
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const obj = parsed as Record<string, unknown>;
  const mealName =
    typeof obj.meal_name === 'string' && obj.meal_name.trim()
      ? obj.meal_name.trim().slice(0, 80)
      : 'Estimated Meal';

  const rawBreakdown = Array.isArray(obj.breakdown) ? obj.breakdown : [];
  const breakdown: MacroBreakdownItem[] = rawBreakdown
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === 'object' && !Array.isArray(entry))
    )
    .slice(0, 20)
    .map((entry) => ({
      item:
        typeof entry.item === 'string' && entry.item.trim()
          ? entry.item.trim().slice(0, 80)
          : 'Ingredient',
      portion:
        typeof entry.portion === 'string' && entry.portion.trim()
          ? entry.portion.trim().slice(0, 40)
          : '1 serving',
      kcal: roundInt(entry.kcal),
      protein_g: round1(entry.protein_g),
      carbs_g: round1(entry.carbs_g),
      fat_g: round1(entry.fat_g),
    }));

  const kcal = roundInt(obj.kcal);
  const protein_g = round1(obj.protein_g);
  const carbs_g = round1(obj.carbs_g);
  const fat_g = round1(obj.fat_g);
  const fibre_g = round1(obj.fibre_g);

  if (
    kcal === 0 &&
    protein_g === 0 &&
    carbs_g === 0 &&
    fat_g === 0 &&
    breakdown.length === 0
  ) {
    return null;
  }

  return {
    meal_name: mealName,
    kcal,
    protein_g,
    carbs_g,
    fat_g,
    fibre_g,
    model_used: modelId,
    breakdown,
  };
}

async function estimateWithGemini(
  modelId: typeof PRIMARY_MODEL | typeof FALLBACK_MODEL,
  description: string,
  apiKey: string
): Promise<EstimatedMealResponse> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`;

  const prompt = [
    'You are a sports nutritionist estimating macronutrients for a meal description.',
    'Return ONLY valid JSON matching this exact schema:',
    '{',
    '  "meal_name": string (concise 2-5 word title),',
    '  "kcal": integer,',
    '  "protein_g": number (1 decimal),',
    '  "carbs_g": number (1 decimal),',
    '  "fat_g": number (1 decimal),',
    '  "fibre_g": number (1 decimal),',
    '  "breakdown": [',
    '    { "item": string, "portion": string, "kcal": integer, "protein_g": number, "carbs_g": number, "fat_g": number }',
    '  ]',
    '}',
    `Meal description: ${description}`,
  ].join('\n');

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.2,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    console.error(`[estimate-macros] Gemini ${modelId} HTTP ${res.status}: ${errText}`);
    const err = new Error(
      `Gemini ${modelId} returned HTTP ${res.status}${errText ? `: ${errText.slice(0, 200)}` : ''}`
    );
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }

  const payload = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  const parsed = parseGeminiPayload(rawText, modelId);
  if (!parsed) {
    console.error(`[estimate-macros] Gemini ${modelId} returned invalid JSON:`, rawText);
    throw new Error(`Gemini ${modelId} returned invalid JSON.`);
  }

  return parsed;
}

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
      const result = await estimateWithGemini(PRIMARY_MODEL, description, apiKey);
      return NextResponse.json(result, { status: 200, headers: NO_STORE_HEADERS });
    } catch (primaryErr) {
      console.warn(
        `Primary model ${PRIMARY_MODEL} failed, retrying with ${FALLBACK_MODEL}:`,
        primaryErr
      );
      try {
        const fallbackResult = await estimateWithGemini(
          FALLBACK_MODEL,
          description,
          apiKey
        );
        return NextResponse.json(fallbackResult, {
          status: 200,
          headers: NO_STORE_HEADERS,
        });
      } catch (fallbackErr) {
        const status =
          (fallbackErr as Error & { status?: number }).status === 429 ? 429 : 502;
        const reason =
          fallbackErr instanceof Error ? fallbackErr.message : 'Unknown error';
        return NextResponse.json(
          {
            error:
              status === 429
                ? 'AI estimation quota reached. Please try again shortly or log macros manually.'
                : `AI estimation failed (${reason}). You can still log macros manually.`,
          },
          { status, headers: NO_STORE_HEADERS }
        );
      }
    }
  } catch {
    return NextResponse.json(
      { error: 'Unable to estimate macros right now. You can still log macros manually.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
