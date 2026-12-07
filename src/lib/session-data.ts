import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { groupSetLogsByExercise, type SetLogWithSession } from '@/lib/progressionQueries';
import { getLookbackIsoDate } from '@/lib/schedule';
import type { AppDataSnapshot } from '@/lib/appDataTypes';
import type {
  Exercise,
  FoodItem,
  Meal,
  MealIngredient,
  MealSchedule,
  NutritionLog,
  Profile,
  Split,
  SplitExercise,
  UserPreferences,
} from '@/types/database';

/** Days of nutrition history kept in memory (covers the 30-day adherence chart). */
const NUTRITION_LOOKBACK_DAYS = 31;
/** Most recent set logs used for progression history. */
const SET_LOG_LIMIT = 400;

export interface AppSession {
  profile: Profile | null;
  preferences: UserPreferences | null;
  data: AppDataSnapshot;
}

/**
 * Fast server-side auth check (JWT claims only, zero DB round-trips) so the
 * (app) layout streams immediately and hydrates from localStorage + background
 * Supabase refresh.
 */
export const getAuthenticatedUserId = cache(async (): Promise<string> => {
  const supabase = await createClient();
  const { data: claimsData, error: claimsErr } = await supabase.auth.getClaims();

  if (claimsErr || !claimsData?.claims?.sub) {
    redirect('/login');
  }

  return claimsData.claims.sub;
});

/**
 * Loads the authenticated user's entire working dataset in ONE parallel batch.
 */
export const loadAppSession = cache(async (): Promise<AppSession> => {
  const userId = await getAuthenticatedUserId();
  const supabase = await createClient();
  const lookbackDate = getLookbackIsoDate(NUTRITION_LOOKBACK_DAYS);

  const [
    profileRes,
    preferencesRes,
    splitsRes,
    splitExercisesRes,
    exercisesRes,
    setLogsRes,
    foodRes,
    mealsRes,
    mealIngRes,
    mealSchedRes,
    nutritionRes,
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle<Profile>(),
    supabase
      .from('user_preferences')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle<UserPreferences>(),
    supabase
      .from('splits')
      .select('*')
      .eq('user_id', userId)
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('split_exercises')
      .select('*')
      .eq('user_id', userId)
      .order('sort_order', { ascending: true }),
    supabase
      .from('exercises')
      .select('*')
      .order('primary_muscle', { ascending: true })
      .order('name', { ascending: true }),
    supabase
      .from('set_logs')
      .select('*, workout_logs(id, started_at)')
      .eq('user_id', userId)
      .order('logged_at', { ascending: false })
      .limit(SET_LOG_LIMIT),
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

  return {
    profile: profileRes.data ?? null,
    preferences: preferencesRes.data ?? null,
    data: {
      userId,
      splits: (splitsRes.data as Split[]) ?? [],
      splitExercises: (splitExercisesRes.data as SplitExercise[]) ?? [],
      exercises: (exercisesRes.data as Exercise[]) ?? [],
      historyByExercise: groupSetLogsByExercise(
        (setLogsRes.data as SetLogWithSession[]) ?? []
      ),
      foodItems: (foodRes.data as FoodItem[]) ?? [],
      meals: (mealsRes.data as Meal[]) ?? [],
      mealIngredients: (mealIngRes.data as MealIngredient[]) ?? [],
      mealSchedules: (mealSchedRes.data as MealSchedule[]) ?? [],
      nutritionLogs: (nutritionRes.data as NutritionLog[]) ?? [],
    },
  };
});
