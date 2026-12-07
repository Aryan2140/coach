import type { SupabaseClient } from '@supabase/supabase-js';
import type { AppDataSnapshot } from './appDataTypes';
import { groupSetLogsByExercise, type SetLogWithSession } from './progressionQueries';
import { getLookbackIsoDate } from './schedule';
import {
  DEFAULT_COLOR_MODE,
  DEFAULT_THEME,
  isValidColorMode,
  normalizeThemeId,
} from './themes';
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
} from '../types/database';

/** Days of nutrition history kept in memory (covers the 30-day adherence chart). */
export const NUTRITION_LOOKBACK_DAYS = 31;
/** Most recent set logs used for progression history. */
export const SET_LOG_LIMIT = 400;

export const PRE_MIGRATION_PREFERENCE_COLUMNS =
  'user_id, show_kg, show_lbs, primary_mass_unit, show_kcal, show_kj, primary_energy_unit, nutrition_mode, daily_energy_target_kcal, daily_protein_target_g, daily_carbs_target_g, daily_fat_target_g, custom_nutrients, macro_schedule, theme, created_at, updated_at';

export interface LoadedSessionData {
  profile: Profile | null;
  preferences: UserPreferences | null;
  data: AppDataSnapshot;
}

export function isMigrationSchemaError(
  error: { code?: string; message?: string; details?: string } | null | undefined
): boolean {
  if (!error) return false;
  const code = String(error.code ?? '');
  const msg = `${error.message ?? ''} ${error.details ?? ''}`.toLowerCase();
  if (code === '42703' || code === 'PGRST204') return true;
  if (msg.includes('color_mode')) return true;
  if (code === '23514' || msg.includes('user_preferences_theme_check')) return true;
  if (msg.includes('stone_slate') || (msg.includes('theme') && msg.includes('check constraint'))) {
    return true;
  }
  return false;
}

export function normalizeUserPreferencesRow(
  raw: Partial<UserPreferences> | null | undefined,
  fallbackUserId?: string
): UserPreferences | null {
  if (!raw) return null;
  return {
    user_id: raw.user_id ?? fallbackUserId ?? '',
    show_kg: raw.show_kg ?? true,
    show_lbs: raw.show_lbs ?? false,
    primary_mass_unit: raw.primary_mass_unit ?? 'kg',
    show_kcal: raw.show_kcal ?? true,
    show_kj: raw.show_kj ?? false,
    primary_energy_unit: raw.primary_energy_unit ?? 'kcal',
    nutrition_mode: raw.nutrition_mode ?? 'overall_macros',
    daily_energy_target_kcal: Number(raw.daily_energy_target_kcal) || 2400,
    daily_protein_target_g: Number(raw.daily_protein_target_g) || 180,
    daily_carbs_target_g: Number(raw.daily_carbs_target_g) || 250,
    daily_fat_target_g: Number(raw.daily_fat_target_g) || 70,
    custom_nutrients: Array.isArray(raw.custom_nutrients) ? raw.custom_nutrients : [],
    macro_schedule: raw.macro_schedule ?? {
      profiles: [],
      weekday_profile_ids: {},
      date_profile_ids: {},
    },
    theme: raw.theme ? normalizeThemeId(raw.theme) : DEFAULT_THEME,
    color_mode: isValidColorMode(raw.color_mode) ? raw.color_mode : DEFAULT_COLOR_MODE,
    created_at: raw.created_at ?? '',
    updated_at: raw.updated_at ?? '',
  };
}

export async function fetchUserPreferencesSafe(
  supabase: SupabaseClient,
  userId: string
): Promise<UserPreferences | null> {
  const { data, error } = await supabase
    .from('user_preferences')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle<Partial<UserPreferences>>();

  if (!error) {
    return normalizeUserPreferencesRow(data, userId);
  }

  if (isMigrationSchemaError(error)) {
    const { data: legacyData } = await supabase
      .from('user_preferences')
      .select(PRE_MIGRATION_PREFERENCE_COLUMNS)
      .eq('user_id', userId)
      .maybeSingle<Partial<UserPreferences>>();
    return normalizeUserPreferencesRow(legacyData, userId);
  }

  return normalizeUserPreferencesRow(data, userId);
}

export async function fetchAppSession(
  supabase: SupabaseClient,
  userId: string,
  options?: { includeAllExercises?: boolean }
): Promise<LoadedSessionData> {
  const lookbackDate = getLookbackIsoDate(NUTRITION_LOOKBACK_DAYS);
  const includeAllExercises = Boolean(options?.includeAllExercises);

  const [
    profileRes,
    preferences,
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
    fetchUserPreferencesSafe(supabase, userId),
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
    includeAllExercises
      ? supabase
          .from('exercises')
          .select('*')
          .order('primary_muscle', { ascending: true })
          .order('name', { ascending: true })
      : Promise.resolve({ data: null as Exercise[] | null }),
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

  const splitExercises = (splitExercisesRes.data as SplitExercise[]) ?? [];
  let exercises: Exercise[] = (exercisesRes.data as Exercise[]) ?? [];

  if (!includeAllExercises) {
    const activeExerciseIds = Array.from(
      new Set(splitExercises.map((se) => se.exercise_id).filter(Boolean))
    );
    if (activeExerciseIds.length > 0) {
      const { data: activeExData } = await supabase
        .from('exercises')
        .select('*')
        .in('id', activeExerciseIds);
      exercises = (activeExData as Exercise[]) ?? [];
    }
  }

  return {
    profile: profileRes.data ?? null,
    preferences,
    data: {
      userId,
      splits: (splitsRes.data as Split[]) ?? [],
      splitExercises,
      exercises,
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
}
