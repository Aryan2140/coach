export type BarcodeProductSource =
  | 'supabase_cache'
  | 'openfoodfacts_v2'
  | 'openfoodfacts_v3'
  | 'usda_fdc';

export interface BarcodeProductNutrition {
  barcode: string;
  product_name: string;
  brand: string | null;
  serving_size: string | null;
  serving_quantity: number | null;
  serving_unit: 'g' | 'ml';
  kcal_per_100g: number;
  protein_per_100g: number;
  carbs_per_100g: number;
  fat_per_100g: number;
  fibre_per_100g: number;
  source: BarcodeProductSource;
}

export interface BarcodeLookupResult {
  found: boolean;
  incomplete?: boolean;
  cached?: boolean;
  product?: BarcodeProductNutrition;
  productName?: string;
  reason?: string;
}

export interface BarcodeLookupDependencies {
  readCache: (barcode: string) => Promise<BarcodeProductNutrition | null>;
  writeCache: (product: BarcodeProductNutrition) => Promise<void>;
  fetchImpl?: typeof fetch;
  userAgent?: string;
  usdaApiKey?: string;
  timeoutMs?: number;
}

export const DEFAULT_OFF_USER_AGENT =
  'CoachApp/1.0 (https://coach-app.local; contact@coach-app.local)';
export const BARCODE_FETCH_TIMEOUT_MS = 6_000;
const KJ_PER_KCAL = 4.184;

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function roundInt(val: number): number {
  return Math.round(val);
}

function toPositiveFinite(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

/**
 * Strips non-digit characters and validates standard retail barcode lengths
 * (UPC-E 6–8, EAN-8 8, UPC-A 12, EAN-13 13, GTIN-14 14).
 */
export function normalizeBarcode(raw: string): string | null {
  const digits = raw.replace(/\D+/g, '');
  if (digits.length < 6 || digits.length > 14) return null;
  return digits;
}

function inferServingUnit(
  servingSizeText: string | null,
  explicitUnit?: string | null
): 'g' | 'ml' {
  const combined = `${explicitUnit ?? ''} ${servingSizeText ?? ''}`.toLowerCase();
  if (/\bml\b|\bmillilit|\bl\b|\bfl\s*oz\b/.test(combined)) {
    return 'ml';
  }
  return 'g';
}

function parseServingQuantity(
  rawQty: unknown,
  servingSizeText: string | null
): number | null {
  const direct = toPositiveFinite(rawQty);
  if (direct !== null && direct > 0 && direct <= 5000) {
    return round1(direct);
  }
  if (servingSizeText) {
    const match = servingSizeText.match(/(\d+(?:\.\d+)?)\s*(g|ml)\b/i);
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > 0 && parsed <= 5000) {
        return round1(parsed);
      }
    }
  }
  return null;
}

function isRealisticPer100g(macros: {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fibre: number;
}): boolean {
  if (
    macros.kcal < 0 ||
    macros.kcal > 1000 ||
    macros.protein < 0 ||
    macros.protein > 100 ||
    macros.carbs < 0 ||
    macros.carbs > 100 ||
    macros.fat < 0 ||
    macros.fat > 100 ||
    macros.fibre < 0 ||
    macros.fibre > 100
  ) {
    return false;
  }
  // Reject completely zeroed / missing macro rows (except realistic 0-kcal beverages are rare;
  // require either kcal > 0 or at least one macro > 0 so incomplete crowd-sourced entries trigger fallback).
  const hasAnyNutrient =
    macros.kcal > 0 || macros.protein > 0 || macros.carbs > 0 || macros.fat > 0;
  return hasAnyNutrient;
}

/**
 * Normalises a raw Open Food Facts v2/v3 product object into clean per-100g kcal/macros.
 * Handles kJ-only entries (divides by 4.184), serving-only entries, and missing serving sizes.
 */
export function normalizeOpenFoodFactsProduct(
  barcode: string,
  rawProduct: Record<string, unknown> | null | undefined,
  source: 'openfoodfacts_v2' | 'openfoodfacts_v3' = 'openfoodfacts_v2'
): { product: BarcodeProductNutrition | null; productName?: string } {
  if (!rawProduct || typeof rawProduct !== 'object') {
    return { product: null };
  }

  const rawName =
    typeof rawProduct.product_name === 'string' && rawProduct.product_name.trim()
      ? rawProduct.product_name.trim().slice(0, 120)
      : '';
  const rawBrand =
    typeof rawProduct.brands === 'string' && rawProduct.brands.trim()
      ? rawProduct.brands.split(',')[0].trim().slice(0, 80)
      : null;

  const productName = rawName || rawBrand || '';
  if (!productName) {
    return { product: null };
  }

  const servingSize =
    typeof rawProduct.serving_size === 'string' && rawProduct.serving_size.trim()
      ? rawProduct.serving_size.trim().slice(0, 60)
      : null;
  const servingQty = parseServingQuantity(rawProduct.serving_quantity, servingSize);
  const servingUnit = inferServingUnit(servingSize);

  const nutriments =
    rawProduct.nutriments &&
    typeof rawProduct.nutriments === 'object' &&
    !Array.isArray(rawProduct.nutriments)
      ? (rawProduct.nutriments as Record<string, unknown>)
      : null;

  if (!nutriments) {
    return { product: null, productName };
  }

  const pickPer100 = (
    per100Keys: string[],
    perServingKeys: string[]
  ): number | null => {
    for (const k of per100Keys) {
      const v = toPositiveFinite(nutriments[k]);
      if (v !== null) return v;
    }
    if (servingQty && servingQty > 0) {
      for (const k of perServingKeys) {
        const v = toPositiveFinite(nutriments[k]);
        if (v !== null) return (v * 100) / servingQty;
      }
    }
    return null;
  };

  let kcal = pickPer100(
    ['energy-kcal_100g', 'energy-kcal'],
    ['energy-kcal_serving']
  );

  if (kcal === null || kcal === 0) {
    const kj = pickPer100(
      ['energy-kj_100g', 'energy-kj', 'energy_100g', 'energy'],
      ['energy-kj_serving', 'energy_serving']
    );
    if (kj !== null && kj > 0) {
      // Note: OFF `energy_100g` is normally in kJ, unless `energy_unit === 'kcal'`.
      const energyUnit =
        typeof nutriments.energy_unit === 'string'
          ? nutriments.energy_unit.toLowerCase()
          : '';
      kcal = energyUnit === 'kcal' ? kj : kj / KJ_PER_KCAL;
    }
  }

  const protein =
    pickPer100(['proteins_100g', 'proteins'], ['proteins_serving']) ?? 0;
  const carbs =
    pickPer100(
      ['carbohydrates_100g', 'carbohydrates'],
      ['carbohydrates_serving']
    ) ?? 0;
  const fat = pickPer100(['fat_100g', 'fat'], ['fat_serving']) ?? 0;
  const fibre = pickPer100(['fiber_100g', 'fiber'], ['fiber_serving']) ?? 0;

  // If kcal was still missing/0 but macros exist, estimate kcal from Atwater factors
  let resolvedKcal = kcal ?? 0;
  if (resolvedKcal <= 0 && (protein > 0 || carbs > 0 || fat > 0)) {
    resolvedKcal = protein * 4 + carbs * 4 + fat * 9;
  }

  const rounded = {
    kcal: round1(resolvedKcal),
    protein: round1(protein),
    carbs: round1(carbs),
    fat: round1(fat),
    fibre: round1(fibre),
  };

  if (!isRealisticPer100g(rounded)) {
    return { product: null, productName };
  }

  return {
    productName,
    product: {
      barcode,
      product_name: productName,
      brand: rawBrand,
      serving_size: servingSize,
      serving_quantity: servingQty,
      serving_unit: servingUnit,
      kcal_per_100g: rounded.kcal,
      protein_per_100g: rounded.protein,
      carbs_per_100g: rounded.carbs,
      fat_per_100g: rounded.fat,
      fibre_per_100g: rounded.fibre,
      source,
    },
  };
}

/**
 * Normalises a USDA FoodData Central Branded food entry into per-100g kcal/macros.
 */
export function normalizeUsdaFdcProduct(
  barcode: string,
  food: Record<string, unknown> | null | undefined
): BarcodeProductNutrition | null {
  if (!food || typeof food !== 'object') return null;

  const productName =
    typeof food.description === 'string' && food.description.trim()
      ? food.description.trim().slice(0, 120)
      : '';
  if (!productName) return null;

  const brand =
    typeof food.brandName === 'string' && food.brandName.trim()
      ? food.brandName.trim().slice(0, 80)
      : typeof food.brandOwner === 'string' && food.brandOwner.trim()
      ? food.brandOwner.trim().slice(0, 80)
      : null;

  const servingQty = toPositiveFinite(food.servingSize);
  const rawServingUnit =
    typeof food.servingSizeUnit === 'string' ? food.servingSizeUnit.trim() : null;
  const servingUnit = inferServingUnit(null, rawServingUnit);
  const servingSize =
    servingQty && servingQty > 0
      ? `${round1(servingQty)} ${servingUnit}`
      : null;

  const nutrients = Array.isArray(food.foodNutrients)
    ? (food.foodNutrients as Array<Record<string, unknown>>)
    : [];

  let kcal: number | null = null;
  let kj: number | null = null;
  let protein = 0;
  let carbs = 0;
  let fat = 0;
  let fibre = 0;

  for (const n of nutrients) {
    const numId = Number(n.nutrientId);
    const numStr = String(n.nutrientNumber ?? '');
    const unit = String(n.unitName ?? '').toLowerCase();
    const val = toPositiveFinite(n.value);
    if (val === null) continue;

    if (numId === 1008 || (numStr === '208' && unit !== 'kj')) {
      kcal = val;
    } else if (numId === 1062 || numStr === '268' || (numStr === '208' && unit === 'kj')) {
      kj = val;
    } else if (numId === 1003 || numStr === '203') {
      protein = val;
    } else if (numId === 1005 || numStr === '205') {
      carbs = val;
    } else if (numId === 1004 || numStr === '204') {
      fat = val;
    } else if (numId === 1079 || numStr === '291') {
      fibre = val;
    }
  }

  let resolvedKcal = kcal ?? (kj !== null ? kj / KJ_PER_KCAL : 0);
  if (resolvedKcal <= 0 && (protein > 0 || carbs > 0 || fat > 0)) {
    resolvedKcal = protein * 4 + carbs * 4 + fat * 9;
  }

  const rounded = {
    kcal: round1(resolvedKcal),
    protein: round1(protein),
    carbs: round1(carbs),
    fat: round1(fat),
    fibre: round1(fibre),
  };

  if (!isRealisticPer100g(rounded)) return null;

  return {
    barcode,
    product_name: productName,
    brand,
    serving_size: servingSize,
    serving_quantity: servingQty && servingQty > 0 ? round1(servingQty) : null,
    serving_unit: servingUnit,
    kcal_per_100g: rounded.kcal,
    protein_per_100g: rounded.protein,
    carbs_per_100g: rounded.carbs,
    fat_per_100g: rounded.fat,
    fibre_per_100g: rounded.fibre,
    source: 'usda_fdc',
  };
}

/**
 * Executes the exact 4-step barcode lookup fallback chain:
 * 1. Local Supabase cache (`barcode_products_cache`)
 * 2. Open Food Facts v2 API (with custom User-Agent + trimmed fields) -> cache on hit
 * 3. Secondary fallback: USDA FoodData Central (if API key configured) and/or Open Food Facts v3 -> cache on hit
 * 4. Graceful miss / incomplete indicator so UI prompts "Snap Nutrition Label" or manual entry
 */
export async function lookupBarcodeWithFallback(
  rawBarcode: string,
  deps: BarcodeLookupDependencies
): Promise<BarcodeLookupResult> {
  const barcode = normalizeBarcode(rawBarcode);
  if (!barcode) {
    return {
      found: false,
      reason: 'Please enter a valid 6 to 14 digit retail barcode.',
    };
  }

  const fetchImpl = deps.fetchImpl ?? fetch;
  const userAgent = deps.userAgent?.trim() || DEFAULT_OFF_USER_AGENT;
  const timeoutMs = deps.timeoutMs ?? BARCODE_FETCH_TIMEOUT_MS;

  // Step 1: Check Supabase cache first
  try {
    const cached = await deps.readCache(barcode);
    if (cached) {
      return {
        found: true,
        cached: true,
        product: { ...cached, source: 'supabase_cache' },
      };
    }
  } catch {
    // Non-fatal cache read error; continue to external APIs
  }

  let incompleteProductName: string | undefined;

  const tryOpenFoodFacts = async (
    version: 'v2' | 'v3'
  ): Promise<BarcodeProductNutrition | null> => {
    const url = `https://world.openfoodfacts.org/api/${version}/product/${encodeURIComponent(
      barcode
    )}.json?fields=product_name,brands,serving_size,serving_quantity,nutriments`;

    try {
      const res = await fetchImpl(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': userAgent,
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) return null;

      const json = (await res.json().catch(() => null)) as {
        status?: number | string;
        product?: Record<string, unknown>;
      } | null;

      if (!json || !json.product) return null;
      const { product, productName } = normalizeOpenFoodFactsProduct(
        barcode,
        json.product,
        version === 'v2' ? 'openfoodfacts_v2' : 'openfoodfacts_v3'
      );
      if (!product && productName && !incompleteProductName) {
        incompleteProductName = productName;
      }
      return product;
    } catch {
      return null;
    }
  };

  // Step 2: Open Food Facts v2
  const offV2Product = await tryOpenFoodFacts('v2');
  if (offV2Product) {
    await deps.writeCache(offV2Product).catch((err) => {
      console.warn(
        '[barcodeLookup] Failed to cache Open Food Facts v2 product:',
        err instanceof Error ? err.message : String(err)
      );
    });
    return { found: true, cached: false, product: offV2Product };
  }

  // Step 3A: USDA FoodData Central (if configured)
  const usdaKey = deps.usdaApiKey?.trim();
  if (usdaKey) {
    try {
      const usdaUrl = `https://api.nal.usda.gov/fdc/v1/foods/search?query=${encodeURIComponent(
        barcode
      )}&dataType=Branded&pageSize=3&api_key=${encodeURIComponent(usdaKey)}`;
      const res = await fetchImpl(usdaUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) {
        const json = (await res.json().catch(() => null)) as {
          foods?: Array<Record<string, unknown>>;
        } | null;
        const foods = Array.isArray(json?.foods) ? json.foods : [];
        // Prefer exact GTIN/UPC match when available
        const exact =
          foods.find(
            (f) => normalizeBarcode(String(f.gtinUpc ?? '')) === barcode
          ) ?? foods[0];
        const usdaProduct = normalizeUsdaFdcProduct(barcode, exact);
        if (usdaProduct) {
          await deps.writeCache(usdaProduct).catch((err) => {
            console.warn(
              '[barcodeLookup] Failed to cache USDA FDC product:',
              err instanceof Error ? err.message : String(err)
            );
          });
          return { found: true, cached: false, product: usdaProduct };
        }
      }
    } catch {
      // Fall through to OFF v3
    }
  }

  // Step 3B: Open Food Facts v3 fallback
  const offV3Product = await tryOpenFoodFacts('v3');
  if (offV3Product) {
    await deps.writeCache(offV3Product).catch((err) => {
      console.warn(
        '[barcodeLookup] Failed to cache Open Food Facts v3 product:',
        err instanceof Error ? err.message : String(err)
      );
    });
    return { found: true, cached: false, product: offV3Product };
  }

  // Step 4: Graceful UI fallback
  return {
    found: false,
    incomplete: Boolean(incompleteProductName),
    productName: incompleteProductName,
    reason: incompleteProductName
      ? `Found "${incompleteProductName}", but nutrition facts are incomplete.`
      : 'Product not found in nutrition databases.',
  };
}

/**
 * Scales per-100g barcode nutrition facts for either a serving multiplier or direct grams/ml.
 */
export function computeBarcodePortionMacros(
  product: Pick<
    BarcodeProductNutrition,
    | 'serving_quantity'
    | 'serving_unit'
    | 'kcal_per_100g'
    | 'protein_per_100g'
    | 'carbs_per_100g'
    | 'fat_per_100g'
    | 'fibre_per_100g'
  >,
  mode: 'servings' | 'grams',
  amount: number
): {
  grams: number;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fibre_g: number;
  portionLabel: string;
} {
  const safeAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;
  const servingGrams =
    product.serving_quantity && product.serving_quantity > 0
      ? product.serving_quantity
      : 100;

  const grams =
    mode === 'servings' ? safeAmount * servingGrams : safeAmount;
  const factor = grams / 100;

  const unit = product.serving_unit === 'ml' ? 'ml' : 'g';
  const portionLabel =
    mode === 'servings'
      ? `${round1(safeAmount)} serving${safeAmount === 1 ? '' : 's'} (${roundInt(grams)}${unit})`
      : `${roundInt(grams)}${unit}`;

  return {
    grams: round1(grams),
    kcal: roundInt(product.kcal_per_100g * factor),
    protein_g: round1(product.protein_per_100g * factor),
    carbs_g: round1(product.carbs_per_100g * factor),
    fat_g: round1(product.fat_per_100g * factor),
    fibre_g: round1(product.fibre_per_100g * factor),
    portionLabel,
  };
}
