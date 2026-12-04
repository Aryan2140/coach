import type {
  FoodItem,
  Meal,
  MealIngredient,
  MealSchedule,
} from '@/types/database';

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
  notes: string | null;
  ingredients: PortableMealIngredientRef[];
  schedule: PortableMealSchedule;
}

export interface PortableNutritionPayload {
  schema: 'coach.nutrition.v1';
  ingredients: PortableFoodItem[];
  meals: PortableMeal[];
}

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

export function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json|JSON)?\s*\n?([\s\S]*?)\n?```$/);
  if (fenced) return fenced[1].trim();
  return trimmed;
}

function normalizeMicros(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const cleanKey = k.trim().toLowerCase();
    const num = Number(v);
    if (cleanKey && Number.isFinite(num) && num >= 0) {
      out[cleanKey] = Math.round(num * 100) / 100;
    }
  }
  return out;
}

function toPortableFoodItem(raw: Record<string, unknown>): PortableFoodItem | null {
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name || name.length > 100) return null;

  const brand =
    typeof raw.brand === 'string' && raw.brand.trim() ? raw.brand.trim() : null;
  const serving_size = Math.max(0.01, Number(raw.serving_size) || 100);
  const serving_unit =
    typeof raw.serving_unit === 'string' && raw.serving_unit.trim()
      ? raw.serving_unit.trim()
      : 'g';

  return {
    name,
    brand,
    serving_size: Math.round(serving_size * 100) / 100,
    serving_unit,
    energy_kcal: Math.max(0, Math.round((Number(raw.energy_kcal) || 0) * 100) / 100),
    protein_g: Math.max(0, Math.round((Number(raw.protein_g) || 0) * 100) / 100),
    carbs_g: Math.max(0, Math.round((Number(raw.carbs_g) || 0) * 100) / 100),
    fat_g: Math.max(0, Math.round((Number(raw.fat_g) || 0) * 100) / 100),
    micros: normalizeMicros(raw.micros),
  };
}

function toPortableMeal(
  raw: Record<string, unknown>,
  extraIngredients: PortableFoodItem[]
): PortableMeal | null {
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name || name.length > 100) return null;

  const slotCandidate =
    typeof raw.meal_slot === 'string' ? (raw.meal_slot.trim() as Meal['meal_slot']) : 'meal';
  const meal_slot: Meal['meal_slot'] = VALID_MEAL_SLOTS.has(slotCandidate)
    ? slotCandidate
    : 'meal';

  const rawIngs = Array.isArray(raw.ingredients) ? raw.ingredients : [];
  const ingredients: PortableMealIngredientRef[] = [];

  for (const item of rawIngs) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const ingName =
      typeof obj.ingredient_name === 'string' && obj.ingredient_name.trim()
        ? obj.ingredient_name.trim()
        : typeof obj.name === 'string' && obj.name.trim()
        ? obj.name.trim()
        : '';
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
      quantity: Math.max(0.05, Math.round((Number(obj.quantity) || 1) * 100) / 100),
    });
  }

  const rawSched =
    raw.schedule && typeof raw.schedule === 'object'
      ? (raw.schedule as Record<string, unknown>)
      : {};
  const recRaw =
    typeof rawSched.recurrence_type === 'string'
      ? (rawSched.recurrence_type.trim() as MealSchedule['recurrence_type'])
      : 'daily';
  const recurrence_type: MealSchedule['recurrence_type'] = VALID_RECURRENCE.has(recRaw)
    ? recRaw
    : 'daily';

  const weekdays = Array.isArray(rawSched.weekdays)
    ? rawSched.weekdays
        .map(Number)
        .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    : [];

  const interval_value = Math.max(1, Math.round(Number(rawSched.interval_value) || 1));
  const anchor_date =
    typeof rawSched.anchor_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawSched.anchor_date)
      ? rawSched.anchor_date
      : new Date().toISOString().slice(0, 10);

  let scheduled_time: string | null = null;
  if (typeof rawSched.scheduled_time === 'string' && rawSched.scheduled_time.trim()) {
    const cleanTime = rawSched.scheduled_time.trim();
    if (/^\d{2}:\d{2}(:\d{2})?$/.test(cleanTime)) {
      scheduled_time = cleanTime.slice(0, 5);
    }
  }

  return {
    name,
    meal_slot,
    notes: typeof raw.notes === 'string' && raw.notes.trim() ? raw.notes.trim() : null,
    ingredients,
    schedule: {
      recurrence_type,
      weekdays,
      interval_value,
      anchor_date,
      scheduled_time,
      is_active: rawSched.is_active !== false,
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
      notes: meal.notes ?? null,
      ingredients: ings,
      schedule: {
        recurrence_type: sched?.recurrence_type ?? 'daily',
        weekdays: sched?.weekdays ?? [],
        interval_value: sched?.interval_value ?? 1,
        anchor_date: sched?.anchor_date ?? new Date().toISOString().slice(0, 10),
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

  const baseName = input.singleMealId && targetMeals[0]
    ? targetMeals[0].name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'meal'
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
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      if (Array.isArray(obj.ingredients) || typeof obj.meal_slot === 'string') {
        rawMeals.push(obj);
      } else {
        rawIngredients.push(obj);
      }
    }
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.ingredients) && typeof obj.meal_slot === 'string' && !obj.meals) {
      // Single meal object pasted directly
      rawMeals.push(obj);
    } else {
      if (Array.isArray(obj.ingredients)) {
        for (const item of obj.ingredients) {
          if (item && typeof item === 'object') {
            rawIngredients.push(item as Record<string, unknown>);
          }
        }
      }
      if (Array.isArray(obj.meals)) {
        for (const item of obj.meals) {
          if (item && typeof item === 'object') {
            rawMeals.push(item as Record<string, unknown>);
          }
        }
      }
    }
  } else {
    return { ok: false, error: 'Nutrition payload must be a JSON object or array.' };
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
    const meal = toPortableMeal(r, extraIngredients);
    if (meal) meals.push(meal);
  }

  for (const extra of extraIngredients) {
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
