import { NextResponse } from 'next/server';
import {
  readServerMacroEstimateCache,
  writeServerMacroEstimateCache,
} from '@/lib/macroEstimateCache';
import {
  estimateMealMacrosWithFallback,
  MAX_IMAGE_BASE64_BYTES,
  type BarcodeGroundTruthContext,
  type ImageAnalysisMode,
  type MacroEstimateImageInput,
  type SupportedImageMimeType,
} from '@/lib/macroEstimator';
import {
  buildGeminiRateLimitHeaders,
  consumeGeminiDailyQuota,
  GEMINI_DAILY_LIMIT,
} from '@/lib/geminiRateLimit';
import { createClient } from '@/lib/supabase/server';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };
const ALLOWED_MIME_TYPES = new Set<SupportedImageMimeType>([
  'image/jpeg',
  'image/webp',
  'image/png',
]);
const ALLOWED_IMAGE_MODES = new Set<ImageAnalysisMode>([
  'food',
  'nutrition_label',
  'barcode_portion',
]);

function sanitizeBarcodeContext(raw: unknown): BarcodeGroundTruthContext | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const name =
    typeof obj.product_name === 'string' ? obj.product_name.trim().slice(0, 120) : '';
  const kcal = Number(obj.kcal_per_100g);
  const protein = Number(obj.protein_per_100g);
  const carbs = Number(obj.carbs_per_100g);
  const fat = Number(obj.fat_per_100g);
  const fibre = Number(obj.fibre_per_100g ?? 0);

  if (
    !name ||
    !Number.isFinite(kcal) ||
    !Number.isFinite(protein) ||
    !Number.isFinite(carbs) ||
    !Number.isFinite(fat) ||
    kcal < 0 ||
    protein < 0 ||
    carbs < 0 ||
    fat < 0
  ) {
    return null;
  }

  const servingQtyRaw = Number(obj.serving_quantity);
  return {
    product_name: name,
    brand:
      typeof obj.brand === 'string' && obj.brand.trim()
        ? obj.brand.trim().slice(0, 80)
        : null,
    serving_size:
      typeof obj.serving_size === 'string' && obj.serving_size.trim()
        ? obj.serving_size.trim().slice(0, 60)
        : null,
    serving_quantity:
      Number.isFinite(servingQtyRaw) && servingQtyRaw > 0 ? servingQtyRaw : null,
    serving_unit: obj.serving_unit === 'ml' ? 'ml' : 'g',
    kcal_per_100g: kcal,
    protein_per_100g: protein,
    carbs_per_100g: carbs,
    fat_per_100g: fat,
    fibre_per_100g: Number.isFinite(fibre) && fibre >= 0 ? fibre : 0,
  };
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

    const payload = body as Record<string, unknown>;
    const description =
      typeof payload.description === 'string' ? payload.description.trim() : '';

    if (description.length >= 500) {
      return NextResponse.json(
        { error: 'Meal description must be under 500 characters.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    // Parse optional in-memory base64 image (never stored on disk, Blob, or Supabase Storage)
    let image: MacroEstimateImageInput | null = null;
    if (typeof payload.imageBase64 === 'string' && payload.imageBase64.trim()) {
      const cleanedBase64 = payload.imageBase64
        .trim()
        .replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
      const mimeCandidate =
        typeof payload.imageMimeType === 'string'
          ? (payload.imageMimeType.trim().toLowerCase() as SupportedImageMimeType)
          : 'image/jpeg';

      if (!ALLOWED_MIME_TYPES.has(mimeCandidate)) {
        return NextResponse.json(
          { error: 'Unsupported image format. Please use JPEG, WebP, or PNG.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      // Approximate decoded byte length from base64 length
      const approxBytes = Math.floor((cleanedBase64.length * 3) / 4);
      if (approxBytes === 0 || approxBytes > MAX_IMAGE_BASE64_BYTES) {
        return NextResponse.json(
          {
            error:
              'Image is too large. Please retake or select a smaller photo (under 2.5 MB).',
          },
          { status: 413, headers: NO_STORE_HEADERS }
        );
      }

      image = {
        mimeType: mimeCandidate,
        data: cleanedBase64,
      };
    }

    const imageMode: ImageAnalysisMode | undefined =
      typeof payload.imageMode === 'string' &&
      ALLOWED_IMAGE_MODES.has(payload.imageMode as ImageAnalysisMode)
        ? (payload.imageMode as ImageAnalysisMode)
        : undefined;

    const barcodeContext = sanitizeBarcodeContext(payload.barcodeContext);

    if (!description && !image) {
      return NextResponse.json(
        { error: 'Enter a meal description or attach a photo to estimate macros.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    // Use server LRU cache only for pure text-only requests (images are never cached/stored)
    const isTextOnly = !image && !barcodeContext && Boolean(description);
    if (isTextOnly) {
      const cached = readServerMacroEstimateCache(description);
      if (cached) {
        return NextResponse.json(cached, { status: 200, headers: NO_STORE_HEADERS });
      }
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

    const quota = await consumeGeminiDailyQuota(supabase, GEMINI_DAILY_LIMIT);
    const rateLimitHeaders = {
      ...NO_STORE_HEADERS,
      ...buildGeminiRateLimitHeaders(quota),
    };
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: `You have reached your daily limit of ${GEMINI_DAILY_LIMIT} AI requests. Try again after UTC midnight or log macros manually.`,
        },
        { status: 429, headers: rateLimitHeaders }
      );
    }

    try {
      const result = await estimateMealMacrosWithFallback(
        {
          description,
          image,
          imageMode,
          barcodeContext,
        },
        apiKey
      );
      if (isTextOnly) {
        writeServerMacroEstimateCache(description, result);
      }
      return NextResponse.json(result, { status: 200, headers: rateLimitHeaders });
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
        { status, headers: rateLimitHeaders }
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
