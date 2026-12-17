import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeBarcodePortionMacros,
  lookupBarcodeWithFallback,
  normalizeBarcode,
  normalizeOpenFoodFactsProduct,
  normalizeUsdaFdcProduct,
} from '../src/lib/barcodeLookup.ts';
import { computeResizedDimensions } from '../src/lib/imageCompression.ts';
import {
  buildGeminiRequestParts,
  estimateMealMacrosWithFallback,
  FALLBACK_GEMINI_MODEL,
  PRIMARY_GEMINI_MODEL,
} from '../src/lib/macroEstimator.ts';

function okGeminiResponse(bodyObj) {
  return new Response(
    JSON.stringify({
      candidates: [
        {
          content: {
            parts: [{ text: JSON.stringify(bodyObj) }],
          },
        },
      ],
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
}

test('imageCompression: computeResizedDimensions caps longest edge at 1280px without upscaling', () => {
  // Large 4032x3024 iPhone landscape photo -> 1280x960
  assert.deepEqual(computeResizedDimensions(4032, 3024, 1280), {
    width: 1280,
    height: 960,
  });
  // Large 3024x4032 portrait photo -> 960x1280
  assert.deepEqual(computeResizedDimensions(3024, 4032, 1280), {
    width: 960,
    height: 1280,
  });
  // Small photo -> untouched
  assert.deepEqual(computeResizedDimensions(800, 600, 1280), {
    width: 800,
    height: 600,
  });
});

test('barcodeLookup: normalises messy Open Food Facts kJ-only and serving-only data cleanly', () => {
  assert.equal(normalizeBarcode(' 9300-675 024235 '), '9300675024235');
  assert.equal(normalizeBarcode('123'), null);

  // kJ-only entry without serving_quantity -> converts kJ / 4.184 and defaults serving_quantity to null
  const kjOnly = normalizeOpenFoodFactsProduct('9300675024235', {
    product_name: 'Greek Style Yogurt',
    brands: 'Chobani, Other',
    nutriments: {
      'energy-kj_100g': 418.4,
      proteins_100g: 9.8,
      carbohydrates_100g: 4.1,
      fat_100g: 4.8,
      fiber_100g: 0,
    },
  });
  assert.ok(kjOnly.product);
  assert.equal(kjOnly.product.kcal_per_100g, 100);
  assert.equal(kjOnly.product.brand, 'Chobani');
  assert.equal(kjOnly.product.serving_quantity, null);
  assert.equal(kjOnly.product.serving_unit, 'g');

  // Serving-only entry -> scales to per-100g using serving_size text
  const servingOnly = normalizeOpenFoodFactsProduct('0012345678905', {
    product_name: 'Protein Bar',
    serving_size: '1 bar (50 g)',
    nutriments: {
      'energy-kcal_serving': 200,
      proteins_serving: 20,
      carbohydrates_serving: 15,
      fat_serving: 6,
      fiber_serving: 5,
    },
  });
  assert.ok(servingOnly.product);
  assert.equal(servingOnly.product.serving_quantity, 50);
  assert.equal(servingOnly.product.kcal_per_100g, 400);
  assert.equal(servingOnly.product.protein_per_100g, 40);

  // Zeroed/incomplete crowd-sourced entry -> rejected so fallback runs
  const incomplete = normalizeOpenFoodFactsProduct('12345678', {
    product_name: 'Mystery Snack',
    nutriments: {},
  });
  assert.equal(incomplete.product, null);
  assert.equal(incomplete.productName, 'Mystery Snack');
});

test('barcodeLookup: normalises USDA FoodData Central branded entry and scales portions', () => {
  const usda = normalizeUsdaFdcProduct('0049000042566', {
    description: 'Almond Milk Unsweetened',
    brandName: 'Blue Diamond',
    servingSize: 240,
    servingSizeUnit: 'ml',
    foodNutrients: [
      { nutrientId: 1008, value: 13 },
      { nutrientId: 1003, value: 0.4 },
      { nutrientId: 1005, value: 0.4 },
      { nutrientId: 1004, value: 1.1 },
      { nutrientId: 1079, value: 0.2 },
    ],
  });
  assert.ok(usda);
  assert.equal(usda.serving_unit, 'ml');
  assert.equal(usda.serving_quantity, 240);

  const twoServings = computeBarcodePortionMacros(usda, 'servings', 2);
  assert.equal(twoServings.grams, 480);
  assert.equal(twoServings.kcal, Math.round(13 * 4.8));
  assert.ok(twoServings.portionLabel.includes('480ml'));

  const directGrams = computeBarcodePortionMacros(usda, 'grams', 150);
  assert.equal(directGrams.grams, 150);
  assert.equal(directGrams.kcal, Math.round(13 * 1.5));
});

test('barcodeLookup: executes exact fallback chain (Supabase cache -> OFF v2 -> USDA/OFF v3 -> graceful miss)', async () => {
  const cacheStore = new Map();
  const calls = [];

  // Case 1: Cache miss -> OFF v2 hit with custom User-Agent -> writes to cache -> repeat is instant cache hit
  const fetchOffV2Hit = async (url, init) => {
    calls.push({ url, headers: init?.headers });
    return new Response(
      JSON.stringify({
        status: 1,
        product: {
          product_name: 'Rolled Oats',
          brands: 'Uncle Tobys',
          serving_size: '40 g',
          serving_quantity: 40,
          nutriments: {
            'energy-kcal_100g': 380,
            proteins_100g: 13.5,
            carbohydrates_100g: 62,
            fat_100g: 8.2,
            fiber_100g: 9.8,
          },
        },
      }),
      { status: 200 }
    );
  };

  const first = await lookupBarcodeWithFallback('9310015241802', {
    readCache: async (b) => cacheStore.get(b) ?? null,
    writeCache: async (p) => {
      cacheStore.set(p.barcode, p);
    },
    fetchImpl: fetchOffV2Hit,
    userAgent: 'CoachApp/1.0 (test@coach.app)',
  });

  assert.equal(first.found, true);
  assert.equal(first.cached, false);
  assert.equal(first.product?.source, 'openfoodfacts_v2');
  assert.equal(calls.length, 1);
  assert.ok(calls[0].url.includes('/api/v2/product/9310015241802.json'));
  assert.equal(calls[0].headers['User-Agent'], 'CoachApp/1.0 (test@coach.app)');

  // Repeat scan hits Supabase cache directly without calling fetch again
  const repeat = await lookupBarcodeWithFallback('9310015241802', {
    readCache: async (b) => cacheStore.get(b) ?? null,
    writeCache: async () => {},
    fetchImpl: async () => {
      throw new Error('Should not hit external API on cache hit');
    },
  });
  assert.equal(repeat.found, true);
  assert.equal(repeat.cached, true);
  assert.equal(repeat.product?.source, 'supabase_cache');

  // Case 2: OFF v2 returns 503 -> falls back to USDA FDC -> caches hit
  const fallbackUrls = [];
  const usdaFallbackFetch = async (url) => {
    fallbackUrls.push(url);
    if (url.includes('/api/v2/')) {
      return new Response('rate limited', { status: 503 });
    }
    if (url.includes('api.nal.usda.gov')) {
      return new Response(
        JSON.stringify({
          foods: [
            {
              gtinUpc: '0011111222223',
              description: 'Whey Isolate Vanilla',
              brandName: 'Optimum',
              servingSize: 30,
              servingSizeUnit: 'g',
              foodNutrients: [
                { nutrientId: 1008, value: 380 },
                { nutrientId: 1003, value: 82 },
                { nutrientId: 1005, value: 6 },
                { nutrientId: 1004, value: 2 },
              ],
            },
          ],
        }),
        { status: 200 }
      );
    }
    return new Response('not found', { status: 404 });
  };

  const usdaRes = await lookupBarcodeWithFallback('0011111222223', {
    readCache: async () => null,
    writeCache: async (p) => {
      cacheStore.set(p.barcode, p);
    },
    fetchImpl: usdaFallbackFetch,
    usdaApiKey: 'demo-usda-key',
  });
  assert.equal(usdaRes.found, true);
  assert.equal(usdaRes.product?.source, 'usda_fdc');
  assert.equal(fallbackUrls.length, 2);
  assert.ok(cacheStore.has('0011111222223'));

  // Case 3: All databases miss -> graceful fallback response
  const missRes = await lookupBarcodeWithFallback('9999999999999', {
    readCache: async () => null,
    writeCache: async () => {},
    fetchImpl: async () => new Response('not found', { status: 404 }),
  });
  assert.equal(missRes.found, false);
  assert.ok(missRes.reason);
});

test('macroEstimator: sends multimodal inlineData + barcode ground-truth context and falls back from 3.1 to 3.5', async () => {
  const parts = buildGeminiRequestParts({
    image: { mimeType: 'image/jpeg', data: 'ZmFrZWJhc2U2NA==' },
    imageMode: 'barcode_portion',
    barcodeContext: {
      product_name: 'Rolled Oats',
      brand: 'Uncle Tobys',
      serving_quantity: 40,
      serving_unit: 'g',
      kcal_per_100g: 380,
      protein_per_100g: 13.5,
      carbs_per_100g: 62,
      fat_per_100g: 8.2,
      fibre_per_100g: 9.8,
    },
  });

  assert.equal(parts.length, 2);
  assert.ok('text' in parts[0] && parts[0].text.includes('380 kcal'));
  assert.deepEqual(parts[1], {
    inlineData: { mimeType: 'image/jpeg', data: 'ZmFrZWJhc2U2NA==' },
  });

  const urls = [];
  const mockFetch = async (url) => {
    urls.push(url);
    if (url.includes(PRIMARY_GEMINI_MODEL)) {
      return new Response('timeout/overloaded', { status: 503 });
    }
    return okGeminiResponse({
      meal_name: 'Bowl of Rolled Oats',
      kcal: 228,
      protein_g: 8.1,
      carbs_g: 37.2,
      fat_g: 4.9,
      fibre_g: 5.9,
      breakdown: [
        {
          item: 'Rolled Oats',
          portion: '60g (estimated)',
          kcal: 228,
          protein_g: 8.1,
          carbs_g: 37.2,
          fat_g: 4.9,
        },
      ],
    });
  };

  const result = await estimateMealMacrosWithFallback(
    {
      image: { mimeType: 'image/jpeg', data: 'ZmFrZWJhc2U2NA==' },
      imageMode: 'nutrition_label',
    },
    'test-key',
    mockFetch
  );

  assert.equal(result.meal_name, 'Bowl of Rolled Oats');
  assert.equal(result.kcal, 228);
  assert.equal(urls.length, 2);
  assert.ok(urls[0].includes(`/v1beta/models/${PRIMARY_GEMINI_MODEL}:generateContent`));
  assert.ok(urls[1].includes(`/v1beta/models/${FALLBACK_GEMINI_MODEL}:generateContent`));
});
