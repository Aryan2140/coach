import { jsonNoStore, requireAuthUser } from '@/lib/apiHelpers';
import type {
  FriendSharedMealIngredient,
  FriendSharedMealSummary,
} from '@/lib/friends';
import { round2 } from '@/lib/macroHelpers';
import { computeMealTotals, MEAL_SLOT_ORDER } from '@/lib/nutrition';
import { createAdminClient } from '@/lib/supabase/admin';
import type {
  FoodItem,
  FriendSettings,
  Meal,
  MealIngredient,
  MealSchedule,
} from '@/types/database';

export async function GET(request: Request) {
  try {
    const auth = await requireAuthUser('Please sign in to view friend diets.');
    if (!auth.ok) return auth.response;
    const { user, supabase } = auth;
    const db = createAdminClient() ?? supabase;

    const { searchParams } = new URL(request.url);
    const friendId = (searchParams.get('friendId') ?? '').trim();
    if (!friendId || friendId === user.id) {
      return jsonNoStore({ error: 'Valid friendId is required.' }, { status: 400 });
    }

    // Verify accepted friendship + friend's show_diet opt-in setting (default false)
    const [friendshipRes, friendSettingsRes] = await Promise.all([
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
    ]);

    if (!friendshipRes.data || friendshipRes.data.length === 0) {
      return jsonNoStore({ error: 'Accepted friend not found.' }, { status: 403 });
    }

    if (!friendSettingsRes.data || friendSettingsRes.data.show_diet !== true) {
      return jsonNoStore({ allowed: false, meals: [] }, { status: 200 });
    }

    const [mealsRes, ingredientsRes, schedulesRes] = await Promise.all([
      db
        .from('meals')
        .select('*')
        .eq('user_id', friendId)
        .eq('is_archived', false)
        .order('created_at', { ascending: true }),
      db
        .from('meal_ingredients')
        .select('*')
        .eq('user_id', friendId)
        .order('sort_order', { ascending: true }),
      db
        .from('meal_schedules')
        .select('*')
        .eq('user_id', friendId),
    ]);

    if (mealsRes.error || ingredientsRes.error || schedulesRes.error) {
      console.error(
        '[api/friends/diet GET]',
        mealsRes.error?.message ??
          ingredientsRes.error?.message ??
          schedulesRes.error?.message
      );
      return jsonNoStore({ error: 'Failed to load friend diet.' }, { status: 500 });
    }

    const friendMeals = (mealsRes.data as Meal[] | null) ?? [];
    const friendIngredients = (ingredientsRes.data as MealIngredient[] | null) ?? [];
    const friendSchedules = (schedulesRes.data as MealSchedule[] | null) ?? [];

    const activeMealIds = new Set(friendMeals.map((m) => m.id));
    const referencedFoodIds = Array.from(
      new Set(
        friendIngredients
          .filter((mi) => activeMealIds.has(mi.meal_id))
          .map((mi) => mi.food_item_id)
      )
    );

    const foodById = new Map<string, FoodItem>();
    if (referencedFoodIds.length > 0) {
      const { data: foodRows, error: foodErr } = await db
        .from('food_items')
        .select('*')
        .in('id', referencedFoodIds);
      if (foodErr) {
        console.error('[api/friends/diet GET] food_items error:', foodErr.message);
        return jsonNoStore({ error: 'Failed to load friend ingredients.' }, { status: 500 });
      }
      for (const food of (foodRows as FoodItem[] | null) ?? []) {
        foodById.set(food.id, food);
      }
    }

    const scheduleByMealId = new Map<string, MealSchedule>();
    for (const sched of friendSchedules) {
      if (!scheduleByMealId.has(sched.meal_id)) {
        scheduleByMealId.set(sched.meal_id, sched);
      }
    }

    const summaries: FriendSharedMealSummary[] = friendMeals.map((meal) => {
      const mealRows = friendIngredients
        .filter((mi) => mi.meal_id === meal.id)
        .sort((a, b) => a.sort_order - b.sort_order);

      const resolvedForTotals: Array<{ quantity: number; foodItem: FoodItem }> = [];
      const ingredients: FriendSharedMealIngredient[] = [];

      for (const row of mealRows) {
        const food = foodById.get(row.food_item_id);
        if (!food) continue;
        const qty = Number(row.quantity) || 1;
        resolvedForTotals.push({ quantity: qty, foodItem: food });
        ingredients.push({
          foodItemId: food.id,
          name: food.name,
          brand: food.brand ?? null,
          quantity: qty,
          servingSize: Number(food.serving_size) || 100,
          servingUnit: food.serving_unit || 'g',
          energyKcal: round2((Number(food.energy_kcal) || 0) * qty),
          proteinG: round2((Number(food.protein_g) || 0) * qty),
          carbsG: round2((Number(food.carbs_g) || 0) * qty),
          fatG: round2((Number(food.fat_g) || 0) * qty),
        });
      }

      const totals = computeMealTotals(resolvedForTotals);
      const sched = scheduleByMealId.get(meal.id);

      return {
        id: meal.id,
        name: meal.name,
        mealSlot: meal.meal_slot,
        notes: meal.notes ?? null,
        energyKcal: totals.energy_kcal,
        proteinG: totals.protein_g,
        carbsG: totals.carbs_g,
        fatG: totals.fat_g,
        scheduledTime: sched?.scheduled_time ?? null,
        recurrenceType: sched?.recurrence_type ?? 'daily',
        ingredientCount: ingredients.length,
        ingredients,
      };
    });

    summaries.sort((a, b) => {
      const slotDiff =
        (MEAL_SLOT_ORDER[a.mealSlot] ?? 99) - (MEAL_SLOT_ORDER[b.mealSlot] ?? 99);
      if (slotDiff !== 0) return slotDiff;
      const timeDiff = (a.scheduledTime ?? '99:99').localeCompare(
        b.scheduledTime ?? '99:99'
      );
      if (timeDiff !== 0) return timeDiff;
      return a.name.localeCompare(b.name);
    });

    return jsonNoStore({ allowed: true, meals: summaries }, { status: 200 });
  } catch (err) {
    console.error('[api/friends/diet GET]', err);
    return jsonNoStore({ error: 'Failed to load friend diet.' }, { status: 500 });
  }
}
