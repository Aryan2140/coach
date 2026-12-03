import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import { requireAuthenticatedContext } from '@/lib/session-data';
import { groupSetLogsByExercise, type SetLogWithSession } from '@/lib/progressionQueries';
import { getLookbackIsoDate } from '@/lib/schedule';
import { HomeView } from '@/components/home/HomeView';
import type {
  FoodItem,
  Meal,
  MealIngredient,
  MealSchedule,
  NutritionLog,
  Split,
  SplitExercise,
} from '@/types/database';

async function HomeContent() {
  const { userId } = await requireAuthenticatedContext();
  const supabase = await createClient();
  const lookbackDate = getLookbackIsoDate(1);

  const [
    splitsRes,
    splitExercisesRes,
    allSetsRes,
    mealsRes,
    mealIngRes,
    foodRes,
    mealSchedRes,
    nutritionRes,
  ] = await Promise.all([
    supabase
      .from('splits')
      .select('*')
      .eq('user_id', userId)
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('split_exercises')
      .select('*, exercises(name)')
      .eq('user_id', userId)
      .order('sort_order', { ascending: true }),
    supabase
      .from('set_logs')
      .select('*, workout_logs(id, started_at)')
      .eq('user_id', userId)
      .order('logged_at', { ascending: false })
      .limit(400),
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
    supabase
      .from('food_items')
      .select('*')
      .eq('user_id', userId)
      .eq('is_archived', false),
    supabase.from('meal_schedules').select('*').eq('user_id', userId),
    supabase
      .from('nutrition_logs')
      .select('*')
      .eq('user_id', userId)
      .gte('logged_date', lookbackDate)
      .order('logged_at', { ascending: false }),
  ]);

  const splitExercises = (splitExercisesRes.data ?? []).map((row) => {
    const typed = row as SplitExercise & { exercises?: { name?: string } | null };
    return {
      ...typed,
      exercise_name: typed.exercises?.name ?? 'Exercise',
    };
  });

  const historyByExercise = groupSetLogsByExercise(
    (allSetsRes.data as SetLogWithSession[]) ?? []
  );

  return (
    <HomeView
      initialSplits={(splitsRes.data as Split[]) ?? []}
      initialSplitExercises={splitExercises}
      initialHistoryByExercise={historyByExercise}
      initialMeals={(mealsRes.data as Meal[]) ?? []}
      initialMealIngredients={(mealIngRes.data as MealIngredient[]) ?? []}
      initialFoodItems={(foodRes.data as FoodItem[]) ?? []}
      initialMealSchedules={(mealSchedRes.data as MealSchedule[]) ?? []}
      initialNutritionLogs={(nutritionRes.data as NutritionLog[]) ?? []}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-[100dvh] bg-[#0A0A0C]" />}>
      <HomeContent />
    </Suspense>
  );
}
