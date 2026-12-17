import { NextResponse } from 'next/server';
import {
  DEFAULT_OFF_USER_AGENT,
  lookupBarcodeWithFallback,
  normalizeBarcode,
  type BarcodeProductNutrition,
} from '@/lib/barcodeLookup';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

async function handleLookup(rawBarcode: string) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: 'Please sign in to look up barcodes.' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const barcode = normalizeBarcode(rawBarcode);
  if (!barcode) {
    return NextResponse.json(
      { error: 'Enter a valid 6 to 14 digit barcode number.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const db = createAdminClient() ?? supabase;

  const result = await lookupBarcodeWithFallback(barcode, {
    readCache: async (code) => {
      const { data, error } = await db
        .from('barcode_products_cache')
        .select(
          'barcode, product_name, brand, serving_size, serving_quantity, serving_unit, kcal_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g, fibre_per_100g, source'
        )
        .eq('barcode', code)
        .maybeSingle();

      if (error || !data) return null;
      return {
        barcode: String(data.barcode),
        product_name: String(data.product_name),
        brand: data.brand ? String(data.brand) : null,
        serving_size: data.serving_size ? String(data.serving_size) : null,
        serving_quantity:
          data.serving_quantity !== null && data.serving_quantity !== undefined
            ? Number(data.serving_quantity)
            : null,
        serving_unit: data.serving_unit === 'ml' ? 'ml' : 'g',
        kcal_per_100g: Number(data.kcal_per_100g),
        protein_per_100g: Number(data.protein_per_100g),
        carbs_per_100g: Number(data.carbs_per_100g),
        fat_per_100g: Number(data.fat_per_100g),
        fibre_per_100g: Number(data.fibre_per_100g ?? 0),
        source: 'supabase_cache',
      } satisfies BarcodeProductNutrition;
    },
    writeCache: async (product) => {
      await db.from('barcode_products_cache').upsert(
        {
          barcode: product.barcode,
          product_name: product.product_name,
          brand: product.brand,
          serving_size: product.serving_size,
          serving_quantity: product.serving_quantity,
          serving_unit: product.serving_unit,
          kcal_per_100g: product.kcal_per_100g,
          protein_per_100g: product.protein_per_100g,
          carbs_per_100g: product.carbs_per_100g,
          fat_per_100g: product.fat_per_100g,
          fibre_per_100g: product.fibre_per_100g,
          source: product.source,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'barcode' }
      );
    },
    userAgent: process.env.OPEN_FOOD_FACTS_USER_AGENT || DEFAULT_OFF_USER_AGENT,
    usdaApiKey: process.env.USDA_FDC_API_KEY,
  });

  return NextResponse.json(result, { status: 200, headers: NO_STORE_HEADERS });
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const barcode = searchParams.get('barcode') ?? '';
    return await handleLookup(barcode);
  } catch {
    return NextResponse.json(
      { found: false, reason: 'Barcode lookup is temporarily unavailable.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json().catch(() => null);
    const barcode =
      body &&
      typeof body === 'object' &&
      !Array.isArray(body) &&
      typeof (body as Record<string, unknown>).barcode === 'string'
        ? ((body as Record<string, unknown>).barcode as string)
        : '';
    return await handleLookup(barcode);
  } catch {
    return NextResponse.json(
      { found: false, reason: 'Barcode lookup is temporarily unavailable.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
