import {
  FORBIDDEN_OBJECT_KEYS,
  clampFiniteNumber,
  isValidIsoDate,
  sanitizeSlug,
  sanitizeText,
  sanitizeTime24h,
  sanitizeWeekdays,
  stripJsonCodeFences,
} from './importValidation';
import { getTodayIsoDate } from './schedule';
import type {
  FoodItem,
  Meal,
  MealIngredient,
  MealSchedule,
} from '@/types/database';

export { stripJsonCodeFences } from './importValidation';

export interface PortableFoodItem {
  name: string;
  brand: string | null;
  serving_size: number;
  serving_unit: string;
  energy_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  micros: Record<string, number>;
}

export interface PortableMealIngredientRef {
  ingredient_name: string;
  quantity: number;
}

export interface PortableMealSchedule {
  recurrence_type: MealSchedule['recurrence_type'];
  weekdays: number[];
  interval_value: number;
  anchor_date: string;
  scheduled_time: string | null;
  is_active: boolean;
}

export interface PortableMeal {
  name: string;
  meal_slot: Meal['meal_slot'];
  macro_profile_id?: string | null;
  notes: string | null;
  ingredients: PortableMealIngredientRef[];
  schedule: PortableMealSchedule;
}

export interface PortableNutritionPayload {
  schema: 'coach.nutrition.v1';
  ingredients: PortableFoodItem[];
  meals: PortableMeal[];
}

export const MAX_NUTRITION_IMPORT_BYTES = 500_000;
export const MAX_INGREDIENTS_PER_IMPORT = 300;
export const MAX_MEALS_PER_IMPORT = 60;
export const MAX_INGREDIENTS_PER_MEAL = 40;
export const MAX_MICROS_PER_ITEM = 20;

const VALID_MEAL_SLOTS = new Set<Meal['meal_slot']>([
  'breakfast',
  'lunch',
  'dinner',
  'snack',
  'pre_workout',
  'post_workout',
  'meal',
]);

const VALID_RECURRENCE = new Set<MealSchedule['recurrence_type']>([
  'daily',
  'weekdays',
  'interval_days',
]);

function normalizeMicros(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = Object.create(null) as Record<string, number>;
  let count = 0;

  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= MAX_MICROS_PER_ITEM) break;
    const cleanKey = k
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
    if (!cleanKey || FORBIDDEN_OBJECT_KEYS.has(cleanKey)) continue;
    const num = Number(v);
    if (Number.isFinite(num) && num >= 0) {
      out[cleanKey] = clampFiniteNumber(num, 0, 100_000, 0, 2);
      count += 1;
    }
  }
  return { ...out };
}

function toPortableFoodItem(raw: Record<string, unknown>): PortableFoodItem | null {
  const name = sanitizeText(raw.name, 100);
  if (!name) return null;

  const brand = sanitizeText(raw.brand, 80) || null;
  const serving_size = clampFiniteNumber(raw.serving_size, 0.01, 10_000, 100, 2);
  const serving_unit = sanitizeText(raw.serving_unit, 24, 'g');

  return {
    name,
    brand,
    serving_size,
    serving_unit,
    energy_kcal: clampFiniteNumber(raw.energy_kcal, 0, 50_000, 0, 2),
    protein_g: clampFiniteNumber(raw.protein_g, 0, 5_000, 0, 2),
    carbs_g: clampFiniteNumber(raw.carbs_g, 0, 5_000, 0, 2),
    fat_g: clampFiniteNumber(raw.fat_g, 0, 5_000, 0, 2),
    micros: normalizeMicros(raw.micros),
  };
}

function toPortableMeal(
  raw: Record<string, unknown>,
  extraIngredients: PortableFoodItem[]
): { meal: PortableMeal | null; error?: string } {
  const name = sanitizeText(raw.name, 100);
  if (!name) return { meal: null };

  const slotCandidate =
    typeof raw.meal_slot === 'string'
      ? (raw.meal_slot.trim().toLowerCase() as Meal['meal_slot'])
      : 'meal';
  const meal_slot: Meal['meal_slot'] = VALID_MEAL_SLOTS.has(slotCandidate)
    ? slotCandidate
    : 'meal';

  const rawIngs = Array.isArray(raw.ingredients) ? raw.ingredients : [];
  if (rawIngs.length > MAX_INGREDIENTS_PER_MEAL) {
    return {
      meal: null,
      error: `Meal "${name}" exceeds the ${MAX_INGREDIENTS_PER_MEAL}-ingredient limit.`,
    };
  }

  const ingredients: PortableMealIngredientRef[] = [];

  for (const item of rawIngs) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const ingName =
      sanitizeText(obj.ingredient_name, 100) || sanitizeText(obj.name, 100);
    if (!ingName) continue;

    // If AI embedded macros inside the ingredient entry directly, promote it to ingredients list
    if (
      obj.energy_kcal !== undefined ||
      obj.protein_g !== undefined ||
      obj.carbs_g !== undefined ||
      obj.fat_g !== undefined
    ) {
      const embedded = toPortableFoodItem({ ...obj, name: ingName });
      if (embedded) extraIngredients.push(embedded);
    }

    ingredients.push({
      ingredient_name: ingName,
      quantity: clampFiniteNumber(obj.quantity, 0.05, 1_000, 1, 3),
    });
  }

  const rawSched =
    raw.schedule && typeof raw.schedule === 'object' && !Array.isArray(raw.schedule)
      ? (raw.schedule as Record<string, unknown>)
      : {};
  const recRaw =
    typeof rawSched.recurrence_type === 'string'
      ? (rawSched.recurrence_type.trim() as MealSchedule['recurrence_type'])
      : 'daily';
  const recurrence_type: MealSchedule['recurrence_type'] = VALID_RECURRENCE.has(recRaw)
    ? recRaw
    : 'daily';

  const weekdays = sanitizeWeekdays(rawSched.weekdays);
  const interval_value = Math.round(clampFiniteNumber(rawSched.interval_value, 1, 90, 1, 0));

  if (rawSched.anchor_date !== undefined && !isValidIsoDate(rawSched.anchor_date)) {
    return {
      meal: null,
      error: `Meal "${name}" has an invalid anchor_date (expected YYYY-MM-DD).`,
    };
  }
  const anchor_date = isValidIsoDate(rawSched.anchor_date)
    ? rawSched.anchor_date
    : getTodayIsoDate();

  let scheduled_time: string | null = null;
  if (rawSched.scheduled_time !== undefined && rawSched.scheduled_time !== null) {
    const rawTimeStr =
      typeof rawSched.scheduled_time === 'string' ? rawSched.scheduled_time.trim() : '';
    if (rawTimeStr) {
      const validTime = sanitizeTime24h(rawTimeStr);
      if (!validTime) {
        return {
          meal: null,
          error: `Meal "${name}" has an invalid scheduled_time (expected HH:MM).`,
        };
      }
      scheduled_time = validTime;
    }
  }

  const notes = sanitizeText(raw.notes, 500) || null;
  const macroProfileId = sanitizeText(raw.macro_profile_id, 64) || null;

  return {
    meal: {
      name,
      meal_slot,
      ...(macroProfileId ? { macro_profile_id: macroProfileId } : {}),
      notes,
      ingredients,
      schedule: {
        recurrence_type,
        weekdays,
        interval_value,
        anchor_date,
        scheduled_time,
        is_active: rawSched.is_active !== false,
      },
    },
  };
}

export function serializeNutritionForExport(input: {
  foodItems: FoodItem[];
  meals: Meal[];
  mealIngredients: MealIngredient[];
  mealSchedules: MealSchedule[];
  singleMealId?: string;
}): { payload: PortableNutritionPayload; json: string; filename: string } {
  const foodById = new Map(input.foodItems.map((f) => [f.id, f]));
  const targetMeals = input.singleMealId
    ? input.meals.filter((m) => m.id === input.singleMealId)
    : input.meals;

  const referencedFoodIds = new Set<string>();
  const portableMeals: PortableMeal[] = targetMeals.map((meal) => {
    const ings = input.mealIngredients
      .filter((i) => i.meal_id === meal.id)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((i) => {
        referencedFoodIds.add(i.food_item_id);
        const food = foodById.get(i.food_item_id);
        return {
          ingredient_name: food?.name ?? 'Unknown Ingredient',
          quantity: Number(i.quantity) || 1,
        };
      });

    const sched = input.mealSchedules.find((s) => s.meal_id === meal.id);

    return {
      name: meal.name,
      meal_slot: meal.meal_slot,
      ...(meal.macro_profile_id ? { macro_profile_id: meal.macro_profile_id } : {}),
      notes: meal.notes ?? null,
      ingredients: ings,
      schedule: {
        recurrence_type: sched?.recurrence_type ?? 'daily',
        weekdays: sched?.weekdays ?? [],
        interval_value: sched?.interval_value ?? 1,
        anchor_date: sched?.anchor_date ?? getTodayIsoDate(),
        scheduled_time: sched?.scheduled_time ?? null,
        is_active: sched?.is_active ?? true,
      },
    };
  });

  const targetFoods = input.singleMealId
    ? input.foodItems.filter((f) => referencedFoodIds.has(f.id))
    : input.foodItems;

  const portableIngredients: PortableFoodItem[] = targetFoods.map((f) => ({
    name: f.name,
    brand: f.brand ?? null,
    serving_size: Number(f.serving_size) || 100,
    serving_unit: f.serving_unit || 'g',
    energy_kcal: Number(f.energy_kcal) || 0,
    protein_g: Number(f.protein_g) || 0,
    carbs_g: Number(f.carbs_g) || 0,
    fat_g: Number(f.fat_g) || 0,
    micros: f.micros ?? {},
  }));

  const payload: PortableNutritionPayload = {
    schema: 'coach.nutrition.v1',
    ingredients: portableIngredients,
    meals: portableMeals,
  };

  const baseName =
    input.singleMealId && targetMeals[0]
      ? sanitizeSlug(targetMeals[0].name, 60) || 'meal'
      : 'nutrition-library';

  return {
    payload,
    json: JSON.stringify(payload, null, 2),
    filename: `${baseName}.coach-nutrition.json`,
  };
}

export function parseAndValidateNutritionImport(
  rawJson: string
): { ok: true; payload: PortableNutritionPayload } | { ok: false; error: string } {
  if (typeof rawJson !== 'string') {
    return { ok: false, error: 'Paste JSON or upload a .json file first.' };
  }
  if (rawJson.length > MAX_NUTRITION_IMPORT_BYTES) {
    return {
      ok: false,
      error: `Nutrition payload is too large (max ${Math.round(MAX_NUTRITION_IMPORT_BYTES / 1000)} KB).`,
    };
  }

  const cleaned = stripJsonCodeFences(rawJson);
  if (!cleaned) {
    return { ok: false, error: 'Paste JSON or upload a .json file first.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax. Ensure only valid JSON was pasted.' };
  }

  const rawIngredients: Record<string, unknown>[] = [];
  const rawMeals: Record<string, unknown>[] = [];

  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const obj = item as Record<string, unknown>;
      if (Array.isArray(obj.ingredients) || typeof obj.meal_slot === 'string') {
        rawMeals.push(obj);
      } else {
        rawIngredients.push(obj);
      }
    }
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (obj.schema !== undefined && obj.schema !== 'coach.nutrition.v1') {
      return {
        ok: false,
        error: `Unsupported schema "${String(obj.schema)}". Expected "coach.nutrition.v1".`,
      };
    }

    if (Array.isArray(obj.ingredients) && typeof obj.meal_slot === 'string' && !obj.meals) {
      // Single meal object pasted directly
      rawMeals.push(obj);
    } else {
      if (Array.isArray(obj.ingredients)) {
        for (const item of obj.ingredients) {
          if (item && typeof item === 'object' && !Array.isArray(item)) {
            rawIngredients.push(item as Record<string, unknown>);
          }
        }
      }
      if (Array.isArray(obj.meals)) {
        for (const item of obj.meals) {
          if (item && typeof item === 'object' && !Array.isArray(item)) {
            rawMeals.push(item as Record<string, unknown>);
          }
        }
      }
    }
  } else {
    return { ok: false, error: 'Nutrition payload must be a JSON object or array.' };
  }

  if (rawIngredients.length > MAX_INGREDIENTS_PER_IMPORT) {
    return {
      ok: false,
      error: `Too many ingredients in one import (max ${MAX_INGREDIENTS_PER_IMPORT}).`,
    };
  }
  if (rawMeals.length > MAX_MEALS_PER_IMPORT) {
    return {
      ok: false,
      error: `Too many meals in one import (max ${MAX_MEALS_PER_IMPORT}).`,
    };
  }

  const extraIngredients: PortableFoodItem[] = [];
  const dedupedIngredients = new Map<string, PortableFoodItem>();

  for (const r of rawIngredients) {
    const item = toPortableFoodItem(r);
    if (item) {
      dedupedIngredients.set(item.name.toLowerCase(), item);
    }
  }

  const meals: PortableMeal[] = [];
  for (const r of rawMeals) {
    const { meal, error } = toPortableMeal(r, extraIngredients);
    if (error) {
      return { ok: false, error };
    }
    if (meal) meals.push(meal);
  }

  for (const extra of extraIngredients) {
    if (dedupedIngredients.size >= MAX_INGREDIENTS_PER_IMPORT) break;
    if (!dedupedIngredients.has(extra.name.toLowerCase())) {
      dedupedIngredients.set(extra.name.toLowerCase(), extra);
    }
  }

  const ingredients = [...dedupedIngredients.values()];
  if (ingredients.length === 0 && meals.length === 0) {
    return {
      ok: false,
      error: 'No valid ingredients or meals found. Include "ingredients" and/or "meals" arrays.',
    };
  }

  return {
    ok: true,
    payload: {
      schema: 'coach.nutrition.v1',
      ingredients,
      meals,
    },
  };
}

export const NUTRITION_EXAMPLE_JSON = JSON.stringify(
  {
    schema: 'coach.nutrition.v1',
    ingredients: [
      {
        name: 'Rolled Oats',
        brand: 'Uncle Tobys',
        serving_size: 100,
        serving_unit: 'g',
        energy_kcal: 389,
        protein_g: 13.5,
        carbs_g: 66.3,
        fat_g: 6.9,
        micros: {
          fibre: 10.6,
        },
      },
      {
        name: 'Whey Protein Isolate',
        brand: null,
        serving_size: 30,
        serving_unit: 'g',
        energy_kcal: 115,
        protein_g: 26,
        carbs_g: 1.5,
        fat_g: 0.4,
        micros: {},
      },
      {
        name: 'Blueberries',
        brand: null,
        serving_size: 100,
        serving_unit: 'g',
        energy_kcal: 57,
        protein_g: 0.7,
        carbs_g: 14.5,
        fat_g: 0.3,
        micros: {
          fibre: 2.4,
        },
      },
    ],
    meals: [
      {
        name: 'High-Protein Oats',
        meal_slot: 'breakfast',
        notes: 'Quick morning carbs + protein',
        ingredients: [
          { ingredient_name: 'Rolled Oats', quantity: 0.8 },
          { ingredient_name: 'Whey Protein Isolate', quantity: 1 },
          { ingredient_name: 'Blueberries', quantity: 1 },
        ],
        schedule: {
          recurrence_type: 'daily',
          weekdays: [],
          interval_value: 1,
          anchor_date: '2026-12-01',
          scheduled_time: '07:30',
          is_active: true,
        },
      },
    ],
  },
  null,
  2
);

export const NUTRITION_AI_PROMPT = `Convert my spreadsheet, food table, or meal notes below into valid JSON for the COACH app ("coach.nutrition.v1" schema).

RULES:
1. Output ONLY raw valid JSON (no markdown commentary, no extra prose).
2. Top-level object MUST contain "schema": "coach.nutrition.v1", an "ingredients" array of unique food items, and optionally a "meals" array referencing those ingredients.
3. For each item in "ingredients":
   - "energy_kcal", "protein_g", "carbs_g", "fat_g" MUST reflect one serving ("serving_size" + "serving_unit", e.g., 100 "g", 100 "ml", 1 "scoop"). If my data uses kJ instead of kcal, convert using kcal = kJ / 4.184.
   - Put optional micronutrients like fibre in "micros": { "fibre": <number_in_grams> }.
4. For each entry in "meals":
   - "meal_slot" MUST be one of: "breakfast", "lunch", "dinner", "snack", "pre_workout", "post_workout", "meal".
   - Each item in meal."ingredients" MUST match an ingredient's exact "name" via "ingredient_name", and use "quantity" as a serving multiplier (e.g. if serving_size is 100 g and meal uses 150 g, set quantity = 1.5).
   - "schedule.recurrence_type" MUST be "daily", "weekdays" (with "weekdays" integers 0=Sun..6=Sat), or "interval_days" (with "interval_value" >= 1). "scheduled_time" is "HH:MM" 24-hour or null.

EXAMPLE FORMAT:
${NUTRITION_EXAMPLE_JSON}

NOW CONVERT MY FOOD & MEAL DATA BELOW INTO THAT EXACT JSON FORMAT:
[PASTE YOUR SPREADSHEET / FOOD TABLE / NOTES HERE]`;
