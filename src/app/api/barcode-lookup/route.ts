import { jsonNoStore, requireAuthUser } from '@/lib/apiHelpers';
import {
  DEFAULT_OFF_USER_AGENT,
  lookupBarcodeWithFallback,
  normalizeBarcode,
  type BarcodeProductNutrition,
} from '@/lib/barcodeLookup';
import { createAdminClient } from '@/lib/supabase/admin';

async function handleLookup(rawBarcode: string) {
  const auth = await requireAuthUser('Please sign in to look up barcodes.');
  if (!auth.ok) return auth.response;
  const { supabase } = auth;

  const barcode = normalizeBarcode(rawBarcode);
  if (!barcode) {
    return jsonNoStore(
      { error: 'Enter a valid 6 to 14 digit barcode number.' },
      { status: 400 }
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

      if (error) {
        console.error('[barcode-lookup] readCache failed:', error.message);
        return null;
      }
      if (!data) return null;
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
      const { error } = await db.from('barcode_products_cache').upsert(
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
      if (error) {
        console.error('[barcode-lookup] writeCache failed:', error.message);
      }
    },
    userAgent: process.env.OPEN_FOOD_FACTS_USER_AGENT || DEFAULT_OFF_USER_AGENT,
    usdaApiKey: process.env.USDA_FDC_API_KEY,
  });

  return jsonNoStore(result, { status: 200 });
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const barcode = searchParams.get('barcode') ?? '';
    return await handleLookup(barcode);
  } catch {
    return jsonNoStore(
      { found: false, reason: 'Barcode lookup is temporarily unavailable.' },
      { status: 500 }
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
    return jsonNoStore(
      { found: false, reason: 'Barcode lookup is temporarily unavailable.' },
      { status: 500 }
    );
  }
}
