import { jsonNoStore, requireAuthUser } from '@/lib/apiHelpers';
import { MAX_MEALS_PER_IMPORT } from '@/lib/nutritionShare';
import { getTodayIsoDate } from '@/lib/schedule';
import { createAdminClient } from '@/lib/supabase/admin';
import type {
  FoodItem,
  FriendSettings,
  Meal,
  MealIngredient,
  MealSchedule,
  Profile,
} from '@/types/database';

function foodFingerprint(
  f: Pick<
    FoodItem,
    | 'name'
    | 'brand'
    | 'serving_size'
    | 'serving_unit'
    | 'energy_kcal'
    | 'protein_g'
    | 'carbs_g'
    | 'fat_g'
  >
): string {
  return [
    f.name.trim().toLowerCase(),
    (f.brand ?? '').trim().toLowerCase(),
    Number(f.serving_size).toFixed(2),
    f.serving_unit.trim().toLowerCase(),
    Math.round(Number(f.energy_kcal)),
    Math.round(Number(f.protein_g)),
    Math.round(Number(f.carbs_g)),
    Math.round(Number(f.fat_g)),
  ].join('|');
}

function pickUniqueMealName(
  baseName: string,
  friendHandle: string,
  existingNamesLower: Set<string>
): string {
  const clean = baseName.trim().slice(0, 100) || 'Copied Meal';
  if (!existingNamesLower.has(clean.toLowerCase())) {
    existingNamesLower.add(clean.toLowerCase());
    return clean;
  }

  const withHandle = `${clean} (@${friendHandle})`.slice(0, 100);
  if (!existingNamesLower.has(withHandle.toLowerCase())) {
    existingNamesLower.add(withHandle.toLowerCase());
    return withHandle;
  }

  const withCopy = `${clean} (Copy)`.slice(0, 100);
  if (!existingNamesLower.has(withCopy.toLowerCase())) {
    existingNamesLower.add(withCopy.toLowerCase());
    return withCopy;
  }

  let n = 2;
  while (n < 100) {
    const candidate = `${clean} (Copy ${n})`.slice(0, 100);
    if (!existingNamesLower.has(candidate.toLowerCase())) {
      existingNamesLower.add(candidate.toLowerCase());
      return candidate;
    }
    n += 1;
  }

  const fallback = `${clean.slice(0, 88)} (${Date.now().toString(36)})`;
  existingNamesLower.add(fallback.toLowerCase());
  return fallback;
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthUser('Please sign in to copy a diet.');
    if (!auth.ok) return auth.response;
    const { user, supabase } = auth;
    const db = createAdminClient() ?? supabase;

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonNoStore({ error: 'Invalid request body.' }, { status: 400 });
    }
    const obj = body as Record<string, unknown>;
    const friendId = typeof obj.friendId === 'string' ? obj.friendId.trim() : '';
    const mealId = typeof obj.mealId === 'string' ? obj.mealId.trim() : '';
    const copyAll = obj.copyAll === true;

    if (!friendId || friendId === user.id || (!mealId && !copyAll)) {
      return jsonNoStore(
        { error: 'Valid friendId and mealId or copyAll are required.' },
        { status: 400 }
      );
    }

    // 1. Verify accepted friendship & friend's show_diet opt-in setting (default false)
    const [friendshipRes, friendSettingsRes, friendProfileRes] = await Promise.all([
      db
        .from('friendships')
        .select('id')
        .eq('status', 'accepted')
        .or(
          `and(requester_id.eq.${user.id},addressee_id.eq.${friendId}),and(requester_id.eq.${friendId},addressee_id.eq.${user.id})`
        )
        .limit(1),
      db
        .from('friend_settings')
        .select('show_diet')
        .eq('user_id', friendId)
        .maybeSingle<Pick<FriendSettings, 'show_diet'>>(),
      db
        .from('profiles')
        .select('username')
        .eq('id', friendId)
        .maybeSingle<Pick<Profile, 'username'>>(),
    ]);

    if (!friendshipRes.data || friendshipRes.data.length === 0) {
      return jsonNoStore({ error: 'Accepted friend not found.' }, { status: 403 });
    }
    if (!friendSettingsRes.data || friendSettingsRes.data.show_diet !== true) {
      return jsonNoStore(
        { error: 'This friend has diet sharing turned off.' },
        { status: 403 }
      );
    }

    // 2. Load friend's source meals
    let mealsQuery = db
      .from('meals')
      .select('*')
      .eq('user_id', friendId)
      .eq('is_archived', false);

    if (mealId) {
      mealsQuery = mealsQuery.eq('id', mealId);
    } else {
      mealsQuery = mealsQuery
        .order('created_at', { ascending: true })
        .limit(MAX_MEALS_PER_IMPORT);
    }

    const { data: sourceMealsRaw, error: sourceMealsErr } = await mealsQuery;
    if (sourceMealsErr) {
      console.error('[api/friends/diet/clone] source meals error:', sourceMealsErr.message);
      return jsonNoStore({ error: 'Failed to load friend meals.' }, { status: 500 });
    }

    const sourceMeals = (sourceMealsRaw as Meal[] | null) ?? [];
    if (sourceMeals.length === 0) {
      return jsonNoStore({ error: 'No active meals found to copy.' }, { status: 404 });
    }

    const sourceMealIds = sourceMeals.map((m) => m.id);
    const [sourceIngsRes, sourceSchedsRes, myFoodsRes, myMealsRes] = await Promise.all([
      db
        .from('meal_ingredients')
        .select('*')
        .eq('user_id', friendId)
        .in('meal_id', sourceMealIds)
        .order('sort_order', { ascending: true }),
      db
        .from('meal_schedules')
        .select('*')
        .eq('user_id', friendId)
        .in('meal_id', sourceMealIds),
      supabase
        .from('food_items')
        .select('*')
        .eq('user_id', user.id)
        .eq('is_archived', false),
      supabase
        .from('meals')
        .select('name')
        .eq('user_id', user.id),
    ]);

    if (sourceIngsRes.error || sourceSchedsRes.error) {
      console.error(
        '[api/friends/diet/clone] source relations error:',
        sourceIngsRes.error?.message ?? sourceSchedsRes.error?.message
      );
      return jsonNoStore({ error: 'Failed to load meal ingredients.' }, { status: 500 });
    }

    const sourceIngs = (sourceIngsRes.data as MealIngredient[] | null) ?? [];
    const sourceScheds = (sourceSchedsRes.data as MealSchedule[] | null) ?? [];
    const myFoods = (myFoodsRes.data as FoodItem[] | null) ?? [];
    const myMeals = (myMealsRes.data as Array<{ name: string }> | null) ?? [];

    const sourceFoodIds = Array.from(new Set(sourceIngs.map((i) => i.food_item_id)));
    const sourceFoodById = new Map<string, FoodItem>();
    if (sourceFoodIds.length > 0) {
      const { data: sourceFoodRows, error: sourceFoodErr } = await db
        .from('food_items')
        .select('*')
        .in('id', sourceFoodIds);
      if (sourceFoodErr) {
        console.error('[api/friends/diet/clone] source foods error:', sourceFoodErr.message);
        return jsonNoStore({ error: 'Failed to load ingredients.' }, { status: 500 });
      }
      for (const food of (sourceFoodRows as FoodItem[] | null) ?? []) {
        sourceFoodById.set(food.id, food);
      }
    }

    // 3. Deduplicate and clone referenced food items using user-scoped supabase client (RLS)
    const myFoodIdByFingerprint = new Map<string, string>();
    for (const food of myFoods) {
      const fp = foodFingerprint(food);
      if (!myFoodIdByFingerprint.has(fp)) {
        myFoodIdByFingerprint.set(fp, food.id);
      }
    }

    const resolvedFoodIdBySourceId = new Map<string, string>();
    const foodsToInsert: Array<{
      sourceIds: string[];
      fingerprint: string;
      row: Record<string, unknown>;
    }> = [];
    const pendingByFingerprint = new Map<
      string,
      { sourceIds: string[]; fingerprint: string; row: Record<string, unknown> }
    >();

    for (const srcId of sourceFoodIds) {
      const srcFood = sourceFoodById.get(srcId);
      if (!srcFood) continue;
      const fp = foodFingerprint(srcFood);
      const existingId = myFoodIdByFingerprint.get(fp);
      if (existingId) {
        resolvedFoodIdBySourceId.set(srcId, existingId);
        continue;
      }
      const pending = pendingByFingerprint.get(fp);
      if (pending) {
        pending.sourceIds.push(srcId);
        continue;
      }
      const entry = {
        sourceIds: [srcId],
        fingerprint: fp,
        row: {
          user_id: user.id,
          name: srcFood.name,
          brand: srcFood.brand ?? null,
          serving_size: Number(srcFood.serving_size) > 0 ? Number(srcFood.serving_size) : 100,
          serving_unit: srcFood.serving_unit || 'g',
          energy_kcal: Math.max(0, Number(srcFood.energy_kcal) || 0),
          protein_g: Math.max(0, Number(srcFood.protein_g) || 0),
          carbs_g: Math.max(0, Number(srcFood.carbs_g) || 0),
          fat_g: Math.max(0, Number(srcFood.fat_g) || 0),
          micros: srcFood.micros ?? {},
          is_archived: false,
        },
      };
      pendingByFingerprint.set(fp, entry);
      foodsToInsert.push(entry);
    }

    let createdFoods: FoodItem[] = [];
    if (foodsToInsert.length > 0) {
      const { data: insertedFoods, error: insertFoodsErr } = await supabase
        .from('food_items')
        .insert(foodsToInsert.map((item) => item.row))
        .select('*');

      if (insertFoodsErr || !insertedFoods) {
        console.error(
          '[api/friends/diet/clone] food_items insert error:',
          insertFoodsErr?.message
        );
        return jsonNoStore({ error: 'Failed to copy ingredients.' }, { status: 500 });
      }

      createdFoods = insertedFoods as FoodItem[];
      for (const created of createdFoods) {
        const fp = foodFingerprint(created);
        myFoodIdByFingerprint.set(fp, created.id);
      }
      for (const entry of foodsToInsert) {
        const mappedId = myFoodIdByFingerprint.get(entry.fingerprint);
        if (!mappedId) continue;
        for (const srcId of entry.sourceIds) {
          resolvedFoodIdBySourceId.set(srcId, mappedId);
        }
      }
    }

    // 4. Clone meals, ingredients, and schedules
    const scheduleByMealId = new Map<string, MealSchedule>();
    for (const sched of sourceScheds) {
      if (!scheduleByMealId.has(sched.meal_id)) {
        scheduleByMealId.set(sched.meal_id, sched);
      }
    }

    const existingMealNamesLower = new Set(
      myMeals.map((m) => m.name.trim().toLowerCase())
    );
    const friendHandle = friendProfileRes.data?.username ?? 'friend';
    const todayIso = getTodayIsoDate();

    const importedMeals: Array<{
      meal: Meal;
      ingredients: MealIngredient[];
      schedule: MealSchedule;
    }> = [];

    for (const srcMeal of sourceMeals) {
      const clonedName = pickUniqueMealName(
        srcMeal.name,
        friendHandle,
        existingMealNamesLower
      );

      const { data: insertedMeal, error: mealErr } = await supabase
        .from('meals')
        .insert({
          user_id: user.id,
          name: clonedName,
          meal_slot: srcMeal.meal_slot,
          macro_profile_id: null,
          notes: srcMeal.notes ?? null,
          is_archived: false,
        })
        .select('*')
        .single<Meal>();

      if (mealErr || !insertedMeal) {
        console.error('[api/friends/diet/clone] meal insert error:', mealErr?.message);
        continue;
      }

      const ingRowsToInsert = sourceIngs
        .filter((mi) => mi.meal_id === srcMeal.id)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((mi, idx) => {
          const mappedFoodId = resolvedFoodIdBySourceId.get(mi.food_item_id);
          if (!mappedFoodId) return null;
          return {
            user_id: user.id,
            meal_id: insertedMeal.id,
            food_item_id: mappedFoodId,
            quantity: Number(mi.quantity) > 0 ? Number(mi.quantity) : 1,
            sort_order: idx,
          };
        })
        .filter((r): r is NonNullable<typeof r> => r !== null);

      let insertedIngredients: MealIngredient[] = [];
      if (ingRowsToInsert.length > 0) {
        const { data: ingData, error: ingErr } = await supabase
          .from('meal_ingredients')
          .insert(ingRowsToInsert)
          .select('*');

        if (ingErr) {
          console.error('[api/friends/diet/clone] meal_ingredients insert error:', ingErr.message);
          await supabase.from('meals').delete().eq('id', insertedMeal.id).eq('user_id', user.id);
          continue;
        }
        insertedIngredients = (ingData as MealIngredient[] | null) ?? [];
      }

      const srcSched = scheduleByMealId.get(srcMeal.id);
      const { data: insertedSchedule, error: schedErr } = await supabase
        .from('meal_schedules')
        .insert({
          user_id: user.id,
          meal_id: insertedMeal.id,
          recurrence_type: srcSched?.recurrence_type ?? 'daily',
          weekdays: Array.isArray(srcSched?.weekdays) ? srcSched.weekdays : [],
          interval_value:
            srcSched?.interval_value && srcSched.interval_value >= 1
              ? srcSched.interval_value
              : 1,
          anchor_date: todayIso,
          scheduled_time: srcSched?.scheduled_time ?? null,
          is_active: srcSched ? srcSched.is_active !== false : true,
        })
        .select('*')
        .single<MealSchedule>();

      if (schedErr || !insertedSchedule) {
        console.error('[api/friends/diet/clone] meal_schedules insert error:', schedErr?.message);
        await supabase.from('meals').delete().eq('id', insertedMeal.id).eq('user_id', user.id);
        continue;
      }

      importedMeals.push({
        meal: insertedMeal,
        ingredients: insertedIngredients,
        schedule: insertedSchedule,
      });
    }

    if (importedMeals.length === 0) {
      return jsonNoStore({ error: 'Failed to copy meals.' }, { status: 500 });
    }

    return jsonNoStore(
      {
        ok: true,
        createdFoods,
        importedMeals,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[api/friends/diet/clone POST]', err);
    return jsonNoStore({ error: 'Failed to copy meals.' }, { status: 500 });
  }
}
