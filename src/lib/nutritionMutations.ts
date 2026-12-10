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

  // 1) Collect all new food items (explicit ingredients + missing meal ingredient references) in one batch
  const pendingFoodRows: Array<Record<string, unknown>> = [];
  const queuedLowerNames = new Set<string>();

  for (const ing of payload.ingredients) {
    const key = ing.name.trim().toLowerCase();
    if (!key) continue;
    if (foodByLowerName.has(key)) {
      matchedIngredientCount += 1;
      continue;
    }
    if (queuedLowerNames.has(key)) continue;
    queuedLowerNames.add(key);
    pendingFoodRows.push({
      user_id: userId,
      name: ing.name.trim(),
      brand: ing.brand?.trim() || null,
      serving_size: Math.max(0.01, Number(ing.serving_size) || 100),
      serving_unit: ing.serving_unit.trim() || 'g',
      energy_kcal: Math.max(0, Number(ing.energy_kcal) || 0),
      protein_g: Math.max(0, Number(ing.protein_g) || 0),
      carbs_g: Math.max(0, Number(ing.carbs_g) || 0),
      fat_g: Math.max(0, Number(ing.fat_g) || 0),
      micros: ing.micros ?? {},
      is_archived: false,
    });
  }

  for (const meal of payload.meals) {
    for (const ref of meal.ingredients) {
      const key = ref.ingredient_name.trim().toLowerCase();
      if (!key || foodByLowerName.has(key) || queuedLowerNames.has(key)) continue;
      queuedLowerNames.add(key);
      pendingFoodRows.push({
        user_id: userId,
        name: ref.ingredient_name.trim(),
        brand: null,
        serving_size: 100,
        serving_unit: 'g',
        energy_kcal: 0,
        protein_g: 0,
        carbs_g: 0,
        fat_g: 0,
        micros: {},
        is_archived: false,
      });
    }
  }

  if (pendingFoodRows.length > 0) {
    const { data: insertedFoods, error: foodBatchErr } = await supabase
      .from('food_items')
      .insert(pendingFoodRows)
      .select('*');
    if (foodBatchErr) {
      throw new Error(foodBatchErr.message);
    }
    for (const created of (insertedFoods as FoodItem[] | null) ?? []) {
      foodByLowerName.set(created.name.trim().toLowerCase(), created);
      createdFoodItems.push(created);
    }
  }

  const importedMeals: Array<{
    meal: Meal;
    ingredients: MealIngredient[];
    schedule: MealSchedule;
  }> = [];

  if (payload.meals.length === 0) {
    return {
      createdFoodItems,
      importedMeals,
      matchedIngredientCount,
    };
  }

  // 2) Batch insert all meals in a single round-trip
  const { data: insertedMealsData, error: mealsBatchErr } = await supabase
    .from('meals')
    .insert(
      payload.meals.map((meal) => ({
        user_id: userId,
        name: meal.name.trim(),
        meal_slot: meal.meal_slot,
        macro_profile_id: null,
        notes: meal.notes?.trim() || null,
        is_archived: false,
      }))
    )
    .select('*');

  if (mealsBatchErr || !insertedMealsData) {
    throw new Error(mealsBatchErr?.message || 'Failed to import meals.');
  }

  const savedMeals = insertedMealsData as Meal[];

  // 3) Batch insert all meal_ingredients and meal_schedules in parallel
  const allIngredientRows: Array<Record<string, unknown>> = [];
  const allScheduleRows: Array<Record<string, unknown>> = [];

  for (let i = 0; i < payload.meals.length; i++) {
    const mealInput = payload.meals[i];
    const savedMeal = savedMeals[i];
    if (!savedMeal) continue;

    let sortOrder = 0;
    for (const ref of mealInput.ingredients) {
      const key = ref.ingredient_name.trim().toLowerCase();
      const food = key ? foodByLowerName.get(key) : undefined;
      if (!food) continue;
      allIngredientRows.push({
        user_id: userId,
        meal_id: savedMeal.id,
        food_item_id: food.id,
        quantity: Math.max(0.05, Number(ref.quantity) || 1),
        sort_order: sortOrder++,
      });
    }

    allScheduleRows.push({
      user_id: userId,
      meal_id: savedMeal.id,
      recurrence_type: mealInput.schedule.recurrence_type,
      weekdays:
        mealInput.schedule.recurrence_type === 'weekdays'
          ? mealInput.schedule.weekdays
          : [],
      interval_value: Math.max(1, Math.round(mealInput.schedule.interval_value || 1)),
      anchor_date: mealInput.schedule.anchor_date,
      scheduled_time: mealInput.schedule.scheduled_time || null,
      is_active: mealInput.schedule.is_active,
    });
  }

  const [ingRes, schedRes] = await Promise.all([
    allIngredientRows.length > 0
      ? supabase.from('meal_ingredients').insert(allIngredientRows).select('*')
      : Promise.resolve({ data: [] as MealIngredient[], error: null }),
    allScheduleRows.length > 0
      ? supabase.from('meal_schedules').insert(allScheduleRows).select('*')
      : Promise.resolve({ data: [] as MealSchedule[], error: null }),
  ]);

  if (ingRes.error) throw new Error(ingRes.error.message);
  if (schedRes.error) throw new Error(schedRes.error.message);

  const savedIngredients = (ingRes.data as MealIngredient[] | null) ?? [];
  const savedSchedules = (schedRes.data as MealSchedule[] | null) ?? [];

  const ingredientsByMealId = new Map<string, MealIngredient[]>();
  for (const row of savedIngredients) {
    const list = ingredientsByMealId.get(row.meal_id) ?? [];
    list.push(row);
    ingredientsByMealId.set(row.meal_id, list);
  }
  const scheduleByMealId = new Map<string, MealSchedule>(
    savedSchedules.map((s) => [s.meal_id, s])
  );

  for (const savedMeal of savedMeals) {
    const schedule = scheduleByMealId.get(savedMeal.id);
    if (!schedule) continue;
    importedMeals.push({
      meal: savedMeal,
      ingredients: ingredientsByMealId.get(savedMeal.id) ?? [],
      schedule,
    });
  }

  return {
    createdFoodItems,
    importedMeals,
    matchedIngredientCount,
  };
}

