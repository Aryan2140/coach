export const PRIMARY_GEMINI_MODEL = 'gemini-3.1-flash-lite';
export const FALLBACK_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const GEMINI_REQUEST_TIMEOUT_MS = 8_000;
export const GEMINI_MULTIMODAL_TIMEOUT_MS = 14_000;
export const MAX_IMAGE_BASE64_BYTES = 2_500_000; // ~2.5 MB decoded ceiling (well under Vercel 4.5 MB limit)

export type GeminiEstimatorModel =
  | typeof PRIMARY_GEMINI_MODEL
  | typeof FALLBACK_GEMINI_MODEL;

export type SupportedImageMimeType = 'image/jpeg' | 'image/webp' | 'image/png';
export type ImageAnalysisMode = 'food' | 'nutrition_label' | 'barcode_portion';

export interface MacroEstimateImageInput {
  mimeType: SupportedImageMimeType;
  data: string; // raw base64 string without data: prefix
}

export interface BarcodeGroundTruthContext {
  product_name: string;
  brand?: string | null;
  serving_size?: string | null;
  serving_quantity?: number | null;
  serving_unit?: 'g' | 'ml';
  kcal_per_100g: number;
  protein_per_100g: number;
  carbs_per_100g: number;
  fat_per_100g: number;
  fibre_per_100g?: number;
}

export interface MacroEstimateRequestInput {
  description?: string;
  image?: MacroEstimateImageInput | null;
  imageMode?: ImageAnalysisMode;
  barcodeContext?: BarcodeGroundTruthContext | null;
}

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
  'You are a sports nutritionist estimating macronutrients from meal descriptions, food photos, or nutrition labels.',
  'Use standard nutritional databases (USDA / AUSNUT) for realistic portions.',
  'When shown a nutrition facts panel, read the exact numbers printed on the label (converting kJ to kcal by dividing by 4.184 if only kJ is listed).',
  'When given ground-truth barcode per-100g nutrition facts alongside a plate or bowl photo, visually estimate the portion weight in grams/ml and calculate exact macros from those per-100g facts.',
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

export function normalizeMacroInput(
  input: string | MacroEstimateRequestInput
): MacroEstimateRequestInput {
  if (typeof input === 'string') {
    return { description: input };
  }
  return input;
}

export function buildGeminiRequestParts(
  input: MacroEstimateRequestInput
): Array<
  | { text: string }
  | { inlineData: { mimeType: SupportedImageMimeType; data: string } }
> {
  const parts: Array<
    | { text: string }
    | { inlineData: { mimeType: SupportedImageMimeType; data: string } }
  > = [];

  const description = input.description?.trim() ?? '';
  const mode = input.imageMode ?? (input.barcodeContext ? 'barcode_portion' : 'food');
  const textLines: string[] = [];

  if (input.barcodeContext) {
    const bc = input.barcodeContext;
    const unit = bc.serving_unit === 'ml' ? 'ml' : 'g';
    textLines.push(
      `Ground-truth barcode product: ${bc.product_name}${bc.brand ? ` (${bc.brand})` : ''}.`,
      `Exact nutrition per 100${unit}: ${bc.kcal_per_100g} kcal, ${bc.protein_per_100g}g protein, ${bc.carbs_per_100g}g carbs, ${bc.fat_per_100g}g fat, ${bc.fibre_per_100g ?? 0}g fibre.`
    );
    if (bc.serving_quantity && bc.serving_quantity > 0) {
      textLines.push(
        `Label serving size: ${bc.serving_size ?? `${bc.serving_quantity}${unit}`} (${bc.serving_quantity}${unit}).`
      );
    }
    textLines.push(
      `Task: Look at the attached photo of this food on the plate/bowl, estimate the actual portion size in ${unit}, and compute the exact macros using ONLY the per-100${unit} ground-truth values above. Include the estimated ${unit} in the breakdown portion.`
    );
  } else if (input.image && mode === 'nutrition_label') {
    textLines.push(
      'Task: Read the nutrition facts panel in the attached image and extract exact kcal, protein_g, carbs_g, fat_g, and fibre_g for 1 serving (or the quantity specified in the user note). Convert kJ to kcal by dividing by 4.184 if kcal is absent.'
    );
  } else if (input.image) {
    textLines.push(
      'Task: Analyze the attached food or nutrition label photo and estimate total kcal, protein_g, carbs_g, fat_g, fibre_g, and a concise item breakdown.'
    );
  }

  if (description) {
    textLines.push(`Meal description: ${description}`);
  }

  if (textLines.length === 0) {
    textLines.push('Estimate macronutrients for the attached meal.');
  }

  parts.push({ text: textLines.join('\n') });

  if (input.image?.data && input.image?.mimeType) {
    parts.push({
      inlineData: {
        mimeType: input.image.mimeType,
        data: input.image.data,
      },
    });
  }

  return parts;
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
  input: string | MacroEstimateRequestInput,
  apiKey: string,
  fetchImpl: typeof fetch = fetch
): Promise<EstimatedMealPayload> {
  const normalized = normalizeMacroInput(input);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`;
  const timeoutMs = normalized.image
    ? GEMINI_MULTIMODAL_TIMEOUT_MS
    : GEMINI_REQUEST_TIMEOUT_MS;

  const res = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_INSTRUCTION }],
      },
      contents: [
        {
          role: 'user',
          parts: buildGeminiRequestParts(normalized),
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
  input: string | MacroEstimateRequestInput,
  apiKey: string,
  fetchImpl: typeof fetch = fetch
): Promise<EstimatedMealPayload> {
  try {
    return await callGeminiMacroModel(
      PRIMARY_GEMINI_MODEL,
      input,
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
      input,
      apiKey,
      fetchImpl
    );
  }
}
