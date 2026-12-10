export const PRIMARY_GEMINI_MODEL = 'gemini-3.1-flash-lite';
export const FALLBACK_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const GEMINI_REQUEST_TIMEOUT_MS = 8_000;

export type GeminiEstimatorModel =
  | typeof PRIMARY_GEMINI_MODEL
  | typeof FALLBACK_GEMINI_MODEL;

export interface MacroBreakdownItem {
  item: string;
  portion: string;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export interface EstimatedMealPayload {
  meal_name: string;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fibre_g: number;
  breakdown: MacroBreakdownItem[];
}

export const MACRO_ESTIMATE_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  required: [
    'meal_name',
    'kcal',
    'protein_g',
    'carbs_g',
    'fat_g',
    'fibre_g',
    'breakdown',
  ],
  properties: {
    meal_name: { type: 'STRING' },
    kcal: { type: 'INTEGER' },
    protein_g: { type: 'NUMBER' },
    carbs_g: { type: 'NUMBER' },
    fat_g: { type: 'NUMBER' },
    fibre_g: { type: 'NUMBER' },
    breakdown: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['item', 'portion', 'kcal', 'protein_g', 'carbs_g', 'fat_g'],
        properties: {
          item: { type: 'STRING' },
          portion: { type: 'STRING' },
          kcal: { type: 'INTEGER' },
          protein_g: { type: 'NUMBER' },
          carbs_g: { type: 'NUMBER' },
          fat_g: { type: 'NUMBER' },
        },
      },
    },
  },
} as const;

const SYSTEM_INSTRUCTION = [
  'You are a sports nutritionist estimating macronutrients for a meal description.',
  'Use standard nutritional databases (USDA / AUSNUT) for realistic portions.',
  'Return ONLY valid JSON matching the requested schema.',
  'Keep meal_name to a concise 2-5 word title.',
].join(' ');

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

export function parseGeminiMacroPayload(
  rawText: string
): EstimatedMealPayload | null {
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
    breakdown,
  };
}

export async function callGeminiMacroModel(
  modelId: GeminiEstimatorModel,
  description: string,
  apiKey: string,
  fetchImpl: typeof fetch = fetch
): Promise<EstimatedMealPayload> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`;

  const res = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    signal: AbortSignal.timeout(GEMINI_REQUEST_TIMEOUT_MS),
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_INSTRUCTION }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: `Meal description: ${description}` }],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: MACRO_ESTIMATE_RESPONSE_SCHEMA,
        temperature: 0.2,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    console.error(
      `[estimate-macros] Gemini ${modelId} HTTP ${res.status}: ${errText}`
    );
    const err = new Error(`Gemini ${modelId} returned HTTP ${res.status}`);
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }

  const payload = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  const parsed = parseGeminiMacroPayload(rawText);
  if (!parsed) {
    console.error(
      `[estimate-macros] Gemini ${modelId} returned invalid JSON:`,
      rawText
    );
    throw new Error(`Gemini ${modelId} returned invalid JSON.`);
  }

  return parsed;
}

export async function estimateMealMacrosWithFallback(
  description: string,
  apiKey: string,
  fetchImpl: typeof fetch = fetch
): Promise<EstimatedMealPayload> {
  try {
    return await callGeminiMacroModel(
      PRIMARY_GEMINI_MODEL,
      description,
      apiKey,
      fetchImpl
    );
  } catch (primaryErr) {
    console.warn(
      `[estimate-macros] Primary model ${PRIMARY_GEMINI_MODEL} failed, falling back to ${FALLBACK_GEMINI_MODEL}:`,
      primaryErr instanceof Error ? primaryErr.message : primaryErr
    );
    return await callGeminiMacroModel(
      FALLBACK_GEMINI_MODEL,
      description,
      apiKey,
      fetchImpl
    );
  }
}
