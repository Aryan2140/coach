import type { SupabaseClient } from '@supabase/supabase-js';
import { readStaticExercisesCache, writeStaticExercisesCache } from './appDataCache';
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
import type { ExerciseSessionHistory } from './progressionEngine';

/** Initial rolling nutrition window loaded at boot for Home, Workout, and Nutrition views. */
export const INITIAL_NUTRITION_LOOKBACK_DAYS = 14;
/** Initial set-log window loaded at boot for recent progression and prefill. */
export const INITIAL_SET_LOG_LIMIT = 180;
/** Days of nutrition history kept in memory for 30-day adherence views. */
export const NUTRITION_LOOKBACK_DAYS = 31;
/** Most recent set logs used for progression history. */
export const SET_LOG_LIMIT = 400;
/** Extended history window fetched on demand when opening /progress. */
export const EXTENDED_NUTRITION_LOOKBACK_DAYS = 185;
export const EXTENDED_SET_LOG_LIMIT = 1000;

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
    weight_mode: raw.weight_mode === 'plate' ? 'plate' : 'mass',
    exercise_weight_modes:
      raw.exercise_weight_modes &&
      typeof raw.exercise_weight_modes === 'object' &&
      !Array.isArray(raw.exercise_weight_modes)
        ? Object.fromEntries(
            Object.entries(raw.exercise_weight_modes).filter(
              ([k, v]) => Boolean(k) && (v === 'mass' || v === 'plate')
            )
          )
        : {},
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
    default_splits_dismissed: Boolean(raw.default_splits_dismissed),
    default_nutrition_dismissed: Boolean(raw.default_nutrition_dismissed),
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
  options?: {
    includeAllExercises?: boolean;
    nutritionLookbackDays?: number;
    setLogLimit?: number;
  }
): Promise<LoadedSessionData> {
  const lookbackDays = options?.nutritionLookbackDays ?? INITIAL_NUTRITION_LOOKBACK_DAYS;
  const setLogLimit = options?.setLogLimit ?? INITIAL_SET_LOG_LIMIT;
  const lookbackDate = getLookbackIsoDate(lookbackDays);
  const includeAllExercises = Boolean(options?.includeAllExercises);
  const cachedStaticExercises = readStaticExercisesCache();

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
      ? cachedStaticExercises
        ? supabase
            .from('exercises')
            .select('*')
            .eq('user_id', userId)
            .order('primary_muscle', { ascending: true })
            .order('name', { ascending: true })
        : supabase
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
      .limit(setLogLimit),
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

  let splits = (splitsRes.data as Split[]) ?? [];
  let splitExercises = (splitExercisesRes.data as SplitExercise[]) ?? [];
  const fetchedExercises: Exercise[] = (exercisesRes.data as Exercise[]) ?? [];
  if (includeAllExercises && !cachedStaticExercises && fetchedExercises.length > 0) {
    writeStaticExercisesCache(fetchedExercises);
  }
  let exercises: Exercise[] = cachedStaticExercises
    ? [...cachedStaticExercises, ...fetchedExercises]
    : fetchedExercises;
  let foodItems = (foodRes.data as FoodItem[]) ?? [];
  let meals = (mealsRes.data as Meal[]) ?? [];
  let mealIngredients = (mealIngRes.data as MealIngredient[]) ?? [];
  let mealSchedules = (mealSchedRes.data as MealSchedule[]) ?? [];

  if (splits.length === 0 && !preferences?.default_splits_dismissed) {
    try {
      const { seedDefaultSplitsForUser } = await import('./defaultPrograms');
      const seeded = await seedDefaultSplitsForUser(supabase, userId, [], exercises);
      if (seeded.splits.length > 0) {
        splits = seeded.splits;
        splitExercises = seeded.splitExercises;
        if (seeded.createdExercises.length > 0) {
          exercises = [...exercises, ...seeded.createdExercises];
        }
      }
    } catch {
      // Non-fatal auto-seed fallback
    }
  }

  if (
    foodItems.length === 0 &&
    meals.length === 0 &&
    !preferences?.default_nutrition_dismissed
  ) {
    try {
      const { seedDefaultNutritionForUser } = await import('./defaultPrograms');
      const seededNut = await seedDefaultNutritionForUser(supabase, userId, [], []);
      if (seededNut.createdFoodItems.length > 0 || seededNut.importedMeals.length > 0) {
        foodItems = seededNut.createdFoodItems;
        meals = seededNut.importedMeals.map((m) => m.meal);
        mealIngredients = seededNut.importedMeals.flatMap((m) => m.ingredients);
        mealSchedules = seededNut.importedMeals.map((m) => m.schedule);
      }
    } catch {
      // Non-fatal auto-seed fallback
    }
  }

  if (!includeAllExercises) {
    const activeExerciseIds = Array.from(
      new Set(splitExercises.map((se) => se.exercise_id).filter(Boolean))
    );
    if (activeExerciseIds.length > 0) {
      const existingIds = new Set(exercises.map((e) => e.id));
      const missingIds = activeExerciseIds.filter((id) => !existingIds.has(id));
      if (missingIds.length > 0) {
        const { data: activeExData } = await supabase
          .from('exercises')
          .select('*')
          .in('id', missingIds);
        exercises = [...exercises, ...((activeExData as Exercise[]) ?? [])];
      }
    }
  }

  return {
    profile: profileRes.data ?? null,
    preferences,
    data: {
      userId,
      splits,
      splitExercises,
      exercises,
      historyByExercise: groupSetLogsByExercise(
        (setLogsRes.data as SetLogWithSession[]) ?? []
      ),
      foodItems,
      meals,
      mealIngredients,
      mealSchedules,
      nutritionLogs: (nutritionRes.data as NutritionLog[]) ?? [],
    },
  };
}

/**
 * Loads extended historical workout sets and nutrition logs on demand when
 * navigating to /progress, keeping initial boot payloads small and fast.
 */
export async function fetchExtendedHistory(
  supabase: SupabaseClient,
  userId: string
): Promise<{
  historyByExercise: Record<string, ExerciseSessionHistory[]>;
  nutritionLogs: NutritionLog[];
}> {
  const extendedLookback = getLookbackIsoDate(EXTENDED_NUTRITION_LOOKBACK_DAYS);
  const [setLogsRes, nutritionRes] = await Promise.all([
    supabase
      .from('set_logs')
      .select('*, workout_logs(id, started_at)')
      .eq('user_id', userId)
      .order('logged_at', { ascending: false })
      .limit(EXTENDED_SET_LOG_LIMIT),
    supabase
      .from('nutrition_logs')
      .select('*')
      .eq('user_id', userId)
      .gte('logged_date', extendedLookback)
      .order('logged_at', { ascending: false }),
  ]);

  return {
    historyByExercise: groupSetLogsByExercise(
      (setLogsRes.data as SetLogWithSession[]) ?? []
    ),
    nutritionLogs: (nutritionRes.data as NutritionLog[]) ?? [],
  };
}
