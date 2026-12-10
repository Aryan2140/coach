import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateMealMacrosWithFallback,
  FALLBACK_GEMINI_MODEL,
  parseGeminiMacroPayload,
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

test('macroEstimator: always tries gemini-3.1-flash-lite first on every request without sticky fallback', async () => {
  assert.equal(PRIMARY_GEMINI_MODEL, 'gemini-3.1-flash-lite');
  assert.equal(FALLBACK_GEMINI_MODEL, 'gemini-3.5-flash-lite');

  const calls = [];
  let attempt = 0;

  const mockFetch = async (url, init) => {
    calls.push({ url, init });
    attempt += 1;
    // Request 1: primary fails 503, fallback succeeds
    if (attempt === 1) {
      return new Response('overloaded', { status: 503 });
    }
    if (attempt === 2) {
      return okGeminiResponse({
        meal_name: 'Chicken & Rice',
        kcal: 540,
        protein_g: 46.2,
        carbs_g: 55.1,
        fat_g: 14.3,
        fibre_g: 3.2,
        breakdown: [
          {
            item: 'Chicken breast',
            portion: '200g',
            kcal: 330,
            protein_g: 44,
            carbs_g: 0,
            fat_g: 7,
          },
        ],
      });
    }
    // Request 2: primary must be called again and succeeds
    return okGeminiResponse({
      meal_name: 'Greek Yogurt Bowl',
      kcal: 310,
      protein_g: 24.5,
      carbs_g: 32.0,
      fat_g: 8.1,
      fibre_g: 4.5,
      breakdown: [],
    });
  };

  const first = await estimateMealMacrosWithFallback('200g chicken and rice', 'test-key', mockFetch);
  assert.equal(first.meal_name, 'Chicken & Rice');
  assert.equal(first.kcal, 540);
  assert.equal('model_used' in first, false);

  const second = await estimateMealMacrosWithFallback('yogurt and berries', 'test-key', mockFetch);
  assert.equal(second.meal_name, 'Greek Yogurt Bowl');
  assert.equal(second.kcal, 310);

  assert.equal(calls.length, 3);
  assert.ok(calls[0].url.includes(`/v1beta/models/${PRIMARY_GEMINI_MODEL}:generateContent`));
  assert.ok(calls[1].url.includes(`/v1beta/models/${FALLBACK_GEMINI_MODEL}:generateContent`));
  assert.ok(calls[2].url.includes(`/v1beta/models/${PRIMARY_GEMINI_MODEL}:generateContent`));
  assert.equal(calls[0].init.headers['x-goog-api-key'], 'test-key');

  const reqBody = JSON.parse(calls[0].init.body);
  assert.equal(reqBody.generationConfig.responseMimeType, 'application/json');
  assert.ok(reqBody.generationConfig.responseSchema);
  assert.ok(reqBody.systemInstruction.parts[0].text.length > 0);
});

test('macroEstimator: falls back on invalid JSON or timeout and throws when both models fail', async () => {
  const calls = [];
  const invalidPrimaryFetch = async (url) => {
    calls.push(url);
    if (url.includes(PRIMARY_GEMINI_MODEL)) {
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: 'not json' }] } }] }),
        { status: 200 }
      );
    }
    return okGeminiResponse({
      meal_name: 'Tuna Wrap',
      kcal: 420,
      protein_g: 35,
      carbs_g: 40,
      fat_g: 12,
      fibre_g: 5,
      breakdown: [],
    });
  };

  const res = await estimateMealMacrosWithFallback('tuna wrap', 'test-key', invalidPrimaryFetch);
  assert.equal(res.meal_name, 'Tuna Wrap');
  assert.equal(calls.length, 2);

  const bothFailFetch = async () => new Response('unavailable', { status: 503 });
  await assert.rejects(
    () => estimateMealMacrosWithFallback('oats', 'test-key', bothFailFetch),
    /HTTP 503/
  );
});

test('macroEstimator: parseGeminiMacroPayload sanitizes and validates JSON payloads', () => {
  assert.equal(parseGeminiMacroPayload('invalid'), null);
  assert.equal(parseGeminiMacroPayload('{}'), null);
  const parsed = parseGeminiMacroPayload(
    '```json\n{"meal_name":"Oats","kcal":380.4,"protein_g":13.26,"carbs_g":66.1,"fat_g":7.0,"fibre_g":10.1,"breakdown":[{"item":"Rolled Oats","portion":"100g","kcal":380,"protein_g":13.3,"carbs_g":66.1,"fat_g":7}]}\n```'
  );
  assert.ok(parsed);
  assert.equal(parsed.kcal, 380);
  assert.equal(parsed.protein_g, 13.3);
  assert.equal(parsed.breakdown.length, 1);
});
