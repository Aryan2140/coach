import type { SupabaseClient } from '@supabase/supabase-js';
import type { ScheduledMealItem } from '@/lib/nutrition';
import type { FoodItem, Meal, MealIngredient, MealSchedule, NutritionLog } from '@/types/database';

export interface UpsertFoodItemInput {
  id?: string;
  name: string;
  brand?: string | null;
  serving_size: number;
  serving_unit: string;
  energy_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  micros?: Record<string, number>;
}

export async function upsertFoodItem(
  supabase: SupabaseClient,
  userId: string,
  input: UpsertFoodItemInput
): Promise<FoodItem> {
  const payload = {
    user_id: userId,
    name: input.name.trim(),
    brand: input.brand?.trim() || null,
    serving_size: Math.max(0.01, Number(input.serving_size) || 100),
    serving_unit: input.serving_unit.trim() || 'g',
    energy_kcal: Math.max(0, Number(input.energy_kcal) || 0),
    protein_g: Math.max(0, Number(input.protein_g) || 0),
    carbs_g: Math.max(0, Number(input.carbs_g) || 0),
    fat_g: Math.max(0, Number(input.fat_g) || 0),
    micros: input.micros ?? {},
    is_archived: false,
  };

  if (input.id) {
    const { data, error } = await supabase
      .from('food_items')
      .update(payload)
      .eq('id', input.id)
      .eq('user_id', userId)
      .select('*')
      .single<FoodItem>();

    if (error || !data) {
      throw new Error(error?.message || 'Failed to update ingredient.');
    }
    return data;
  }

  const { data, error } = await supabase
    .from('food_items')
    .insert(payload)
    .select('*')
    .single<FoodItem>();

  if (error || !data) {
    throw new Error(error?.message || 'Failed to create ingredient.');
  }
  return data;
}

export async function deleteFoodItem(
  supabase: SupabaseClient,
  userId: string,
  foodItemId: string
): Promise<void> {
  const { error: ingErr } = await supabase
    .from('meal_ingredients')
    .delete()
    .eq('food_item_id', foodItemId)
    .eq('user_id', userId);

  if (ingErr) {
    throw new Error(ingErr.message);
  }

  const { error } = await supabase
    .from('food_items')
    .delete()
    .eq('id', foodItemId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}

export interface SaveMealInput {
  mealId?: string;
  name: string;
  meal_slot: Meal['meal_slot'];
  macro_profile_id?: string | null;
  notes?: string | null;
  ingredients: Array<{ food_item_id: string; quantity: number }>;
  schedule: {
    recurrence_type: MealSchedule['recurrence_type'];
    weekdays: number[];
    interval_value: number;
    anchor_date: string;
    scheduled_time: string | null;
    is_active: boolean;
  };
}

export async function saveMealWithIngredientsAndSchedule(
  supabase: SupabaseClient,
  userId: string,
  input: SaveMealInput
): Promise<{
  meal: Meal;
  ingredients: MealIngredient[];
  schedule: MealSchedule;
}> {
  const mealPayload = {
    user_id: userId,
    name: input.name.trim(),
    meal_slot: input.meal_slot,
    macro_profile_id: input.macro_profile_id || null,
    notes: input.notes?.trim() || null,
    is_archived: false,
  };

  let savedMeal: Meal;
  if (input.mealId) {
    const { data, error } = await supabase
      .from('meals')
      .update(mealPayload)
      .eq('id', input.mealId)
      .eq('user_id', userId)
      .select('*')
      .single<Meal>();

    if (error || !data) {
      throw new Error(error?.message || 'Failed to update meal.');
    }
    savedMeal = data;

    const { error: delIngErr } = await supabase
      .from('meal_ingredients')
      .delete()
      .eq('meal_id', savedMeal.id)
      .eq('user_id', userId);

    if (delIngErr) throw new Error(delIngErr.message);

    const { error: delSchedErr } = await supabase
      .from('meal_schedules')
      .delete()
      .eq('meal_id', savedMeal.id)
      .eq('user_id', userId);

    if (delSchedErr) throw new Error(delSchedErr.message);
  } else {
    const { data, error } = await supabase
      .from('meals')
      .insert(mealPayload)
      .select('*')
      .single<Meal>();

    if (error || !data) {
      throw new Error(error?.message || 'Failed to create meal.');
    }
    savedMeal = data;
  }

  let savedIngredients: MealIngredient[] = [];
  if (input.ingredients.length > 0) {
    const { data: ingData, error: ingErr } = await supabase
      .from('meal_ingredients')
      .insert(
        input.ingredients.map((item, idx) => ({
          user_id: userId,
          meal_id: savedMeal.id,
          food_item_id: item.food_item_id,
          quantity: Math.max(0.05, Number(item.quantity) || 1),
          sort_order: idx,
        }))
      )
      .select('*');

    if (ingErr) throw new Error(ingErr.message);
    savedIngredients = (ingData as MealIngredient[]) ?? [];
  }

  const { data: schedData, error: schedErr } = await supabase
    .from('meal_schedules')
    .insert({
      user_id: userId,
      meal_id: savedMeal.id,
      recurrence_type: input.schedule.recurrence_type,
      weekdays: input.schedule.recurrence_type === 'weekdays' ? input.schedule.weekdays : [],
      interval_value: Math.max(1, Math.round(input.schedule.interval_value || 1)),
      anchor_date: input.schedule.anchor_date,
      scheduled_time: input.schedule.scheduled_time || null,
      is_active: input.schedule.is_active,
    })
    .select('*')
    .single<MealSchedule>();

  if (schedErr || !schedData) {
    throw new Error(schedErr?.message || 'Failed to save meal schedule.');
  }

  return {
    meal: savedMeal,
    ingredients: savedIngredients,
    schedule: schedData,
  };
}

export async function deleteMeal(
  supabase: SupabaseClient,
  userId: string,
  mealId: string
): Promise<void> {
  const { error } = await supabase
    .from('meals')
    .delete()
    .eq('id', mealId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function logScheduledMeal(
  supabase: SupabaseClient,
  userId: string,
  item: ScheduledMealItem,
  loggedDate: string
): Promise<NutritionLog> {
  const { data, error } = await supabase
    .from('nutrition_logs')
    .insert({
      user_id: userId,
      logged_date: loggedDate,
      entry_type: 'meal_log',
      meal_id: item.meal.id,
      food_item_id: null,
      label: item.meal.name,
      servings: 1,
      energy_kcal: item.totals.energy_kcal,
      protein_g: item.totals.protein_g,
      carbs_g: item.totals.carbs_g,
      fat_g: item.totals.fat_g,
      micros: item.totals.micros,
      is_estimated: false,
    })
    .select('*')
    .single<NutritionLog>();

  if (error || !data) {
    throw new Error(error?.message || 'Failed to log meal.');
  }
  return data;
}

export async function logCustomNutritionEntry(
  supabase: SupabaseClient,
  userId: string,
  input: {
    logged_date: string;
    label: string;
    energy_kcal: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    micros?: Record<string, number>;
    is_estimated?: boolean;
    entry_type?: NutritionLog['entry_type'];
    meal_id?: string | null;
    food_item_id?: string | null;
    notes?: string | null;
  }
): Promise<NutritionLog> {
  const { data, error } = await supabase
    .from('nutrition_logs')
    .insert({
      user_id: userId,
      logged_date: input.logged_date,
      entry_type: input.entry_type ?? 'macro_log',
      meal_id: input.meal_id ?? null,
      food_item_id: input.food_item_id ?? null,
      label: input.label.trim() || 'Macro Entry',
      servings: 1,
      energy_kcal: Math.max(0, Number(input.energy_kcal) || 0),
      protein_g: Math.max(0, Number(input.protein_g) || 0),
      carbs_g: Math.max(0, Number(input.carbs_g) || 0),
      fat_g: Math.max(0, Number(input.fat_g) || 0),
      micros: input.micros ?? {},
      is_estimated: Boolean(input.is_estimated),
      notes: input.notes?.trim() || null,
    })
    .select('*')
    .single<NutritionLog>();

  if (error || !data) {
    throw new Error(error?.message || 'Failed to log nutrition entry.');
  }
  return data;
}

export async function updateNutritionLog(
  supabase: SupabaseClient,
  userId: string,
  logId: string,
  patch: Partial<{
    label: string;
    energy_kcal: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    micros: Record<string, number>;
    is_estimated: boolean;
    notes: string | null;
  }>
): Promise<NutritionLog> {
  const { data, error } = await supabase
    .from('nutrition_logs')
    .update(patch)
    .eq('id', logId)
    .eq('user_id', userId)
    .select('*')
    .single<NutritionLog>();

  if (error || !data) {
    throw new Error(error?.message || 'Failed to update nutrition log.');
  }
  return data;
}

export async function deleteNutritionLog(
  supabase: SupabaseClient,
  userId: string,
  logId: string
): Promise<void> {
  const { error } = await supabase
    .from('nutrition_logs')
    .delete()
    .eq('id', logId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function importNutritionPayload(
  supabase: SupabaseClient,
  userId: string,
  payload: {
    ingredients: Array<{
      name: string;
      brand: string | null;
      serving_size: number;
      serving_unit: string;
      energy_kcal: number;
      protein_g: number;
      carbs_g: number;
      fat_g: number;
      micros: Record<string, number>;
    }>;
    meals: Array<{
      name: string;
      meal_slot: Meal['meal_slot'];
      notes: string | null;
      ingredients: Array<{ ingredient_name: string; quantity: number }>;
      schedule: {
        recurrence_type: MealSchedule['recurrence_type'];
        weekdays: number[];
        interval_value: number;
        anchor_date: string;
        scheduled_time: string | null;
        is_active: boolean;
      };
    }>;
  },
  existingFoodItems: FoodItem[]
): Promise<{
  createdFoodItems: FoodItem[];
  importedMeals: Array<{ meal: Meal; ingredients: MealIngredient[]; schedule: MealSchedule }>;
  matchedIngredientCount: number;
}> {
  const foodByLowerName = new Map<string, FoodItem>(
    existingFoodItems.map((f) => [f.name.trim().toLowerCase(), f])
  );
  const createdFoodItems: FoodItem[] = [];
  let matchedIngredientCount = 0;

  for (const ing of payload.ingredients) {
    const key = ing.name.trim().toLowerCase();
    if (!key) continue;
    if (foodByLowerName.has(key)) {
      matchedIngredientCount += 1;
      continue;
    }
    const created = await upsertFoodItem(supabase, userId, {
      name: ing.name,
      brand: ing.brand,
      serving_size: ing.serving_size,
      serving_unit: ing.serving_unit,
      energy_kcal: ing.energy_kcal,
      protein_g: ing.protein_g,
      carbs_g: ing.carbs_g,
      fat_g: ing.fat_g,
      micros: ing.micros,
    });
    foodByLowerName.set(key, created);
    createdFoodItems.push(created);
  }

  const importedMeals: Array<{
    meal: Meal;
    ingredients: MealIngredient[];
    schedule: MealSchedule;
  }> = [];

  for (const meal of payload.meals) {
    const resolvedIngredients: Array<{ food_item_id: string; quantity: number }> = [];
    for (const ref of meal.ingredients) {
      const key = ref.ingredient_name.trim().toLowerCase();
      if (!key) continue;
      let food = foodByLowerName.get(key);
      if (!food) {
        food = await upsertFoodItem(supabase, userId, {
          name: ref.ingredient_name.trim(),
          serving_size: 100,
          serving_unit: 'g',
          energy_kcal: 0,
          protein_g: 0,
          carbs_g: 0,
          fat_g: 0,
        });
        foodByLowerName.set(key, food);
        createdFoodItems.push(food);
      }
      resolvedIngredients.push({
        food_item_id: food.id,
        quantity: ref.quantity,
      });
    }

    const saved = await saveMealWithIngredientsAndSchedule(supabase, userId, {
      name: meal.name,
      meal_slot: meal.meal_slot,
      notes: meal.notes,
      ingredients: resolvedIngredients,
      schedule: meal.schedule,
    });
    importedMeals.push(saved);
  }

  return {
    createdFoodItems,
    importedMeals,
    matchedIngredientCount,
  };
}

