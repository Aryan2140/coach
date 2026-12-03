import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import { requireAuthenticatedContext } from '@/lib/session-data';
import { getLookbackIsoDate } from '@/lib/schedule';
import { NutritionView } from '@/components/nutrition/NutritionView';
import type {
  FoodItem,
  Meal,
  MealIngredient,
  MealSchedule,
  NutritionLog,
} from '@/types/database';

async function NutritionContent() {
  const { userId } = await requireAuthenticatedContext();
  const supabase = await createClient();

  const lookbackDate = getLookbackIsoDate(31);

  const [foodRes, mealsRes, ingRes, schedRes, logsRes] = await Promise.all([
    supabase
      .from('food_items')
      .select('*')
      .eq('user_id', userId)
      .eq('is_archived', false)
      .order('name', { ascending: true }),
    supabase
      .from('meals')
      .select('*')
      .eq('user_id', userId)
      .eq('is_archived', false)
      .order('created_at', { ascending: true }),
    supabase
      .from('meal_ingredients')
      .select('*')
      .eq('user_id', userId)
      .order('sort_order', { ascending: true }),
    supabase.from('meal_schedules').select('*').eq('user_id', userId),
    supabase
      .from('nutrition_logs')
      .select('*')
      .eq('user_id', userId)
      .gte('logged_date', lookbackDate)
      .order('logged_at', { ascending: false }),
  ]);

  return (
    <NutritionView
      initialFoodItems={(foodRes.data as FoodItem[]) ?? []}
      initialMeals={(mealsRes.data as Meal[]) ?? []}
      initialMealIngredients={(ingRes.data as MealIngredient[]) ?? []}
      initialMealSchedules={(schedRes.data as MealSchedule[]) ?? []}
      initialLogs={(logsRes.data as NutritionLog[]) ?? []}
    />
  );
}

export default function NutritionPage() {
  return (
    <Suspense fallback={<div className="min-h-[100dvh] bg-[#0A0A0C]" />}>
      <NutritionContent />
    </Suspense>
  );
}
