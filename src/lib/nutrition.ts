import { computeMacroPercent, round2 } from './macroHelpers';
import {
  getLocalDayOfWeek,
  isRecurrenceScheduledOnDate,
  parseIsoDateUtc,
} from './schedule';
import type {
  FoodItem,
  MacroTotals,
  Meal,
  MealIngredient,
  MealSchedule,
  NutritionLog,
  UserPreferences,
} from '../types/database';

export const MEAL_SLOT_ORDER: Record<Meal['meal_slot'], number> = {
  breakfast: 0,
  pre_workout: 1,
  lunch: 2,
  post_workout: 3,
  snack: 4,
  dinner: 5,
  meal: 6,
};

export const MEAL_SLOT_LABELS: Record<Meal['meal_slot'], string> = {
  breakfast: 'Breakfast',
  pre_workout: 'Pre-Workout',
  lunch: 'Lunch',
  post_workout: 'Post-Workout',
  snack: 'Snack',
  dinner: 'Dinner',
  meal: 'Meal',
};

export function formatTimeShort(timeStr: string | null | undefined): string {
  if (!timeStr) return '';
  return timeStr.slice(0, 5);
}

export function generateMacroProfileId(): string {
  return `mp_${Date.now()}`;
}

interface MacroSourceEntry {
  energy_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  micros?: Record<string, number> | null;
  scale?: number;
}

function accumulateMacroTotals(entries: MacroSourceEntry[]): MacroTotals {
  let energy_kcal = 0;
  let protein_g = 0;
  let carbs_g = 0;
  let fat_g = 0;
  const micros: Record<string, number> = {};

  for (const entry of entries) {
    const scale = entry.scale ?? 1;
    if (scale <= 0) continue;

    energy_kcal += (Number(entry.energy_kcal) || 0) * scale;
    protein_g += (Number(entry.protein_g) || 0) * scale;
    carbs_g += (Number(entry.carbs_g) || 0) * scale;
    fat_g += (Number(entry.fat_g) || 0) * scale;

    const entryMicros = entry.micros ?? {};
    for (const [k, v] of Object.entries(entryMicros)) {
      const num = Number(v);
      if (Number.isFinite(num) && num !== 0) {
        micros[k] = round2((micros[k] ?? 0) + num * scale);
      }
    }
  }

  return {
    energy_kcal: round2(energy_kcal),
    protein_g: round2(protein_g),
    carbs_g: round2(carbs_g),
    fat_g: round2(fat_g),
    micros,
  };
}

export function computeMealTotals(
  ingredients: Array<{ quantity: number; foodItem: FoodItem }>
): MacroTotals {
  return accumulateMacroTotals(
    ingredients
      .filter((item) => Boolean(item.foodItem))
      .map((item) => ({
        energy_kcal: item.foodItem.energy_kcal,
        protein_g: item.foodItem.protein_g,
        carbs_g: item.foodItem.carbs_g,
        fat_g: item.foodItem.fat_g,
        micros: item.foodItem.micros,
        scale: Number(item.quantity) || 0,
      }))
  );
}

export function isMealScheduledOnDate(
  schedule: Pick<
    MealSchedule,
    'recurrence_type' | 'weekdays' | 'interval_value' | 'anchor_date' | 'is_active'
  >,
  dateStr: string
): boolean {
  return isRecurrenceScheduledOnDate(schedule, dateStr);
}

export interface ScheduledMealIngredientDetail {
  id: string;
  foodItem: FoodItem;
  quantity: number;
}

export interface ScheduledMealItem {
  meal: Meal;
  schedule: MealSchedule;
  ingredients: ScheduledMealIngredientDetail[];
  totals: MacroTotals;
  completedLog: NutritionLog | null;
  isCompleted: boolean;
}

export function getScheduledMealsForDate(
  meals: Meal[],
  mealIngredients: MealIngredient[],
  foodItemsById: Map<string, FoodItem>,
  schedules: MealSchedule[],
  todayLogs: NutritionLog[],
  dateStr: string,
  activeProfileId?: string | null
): ScheduledMealItem[] {
  const scheduleByMealId = new Map<string, MealSchedule>();
  for (const s of schedules) {
    if (s.is_active && !scheduleByMealId.has(s.meal_id)) {
      scheduleByMealId.set(s.meal_id, s);
    }
  }

  const ingredientsByMealId = new Map<string, MealIngredient[]>();
  for (const ing of mealIngredients) {
    const arr = ingredientsByMealId.get(ing.meal_id) ?? [];
    arr.push(ing);
    ingredientsByMealId.set(ing.meal_id, arr);
  }

  const logByMealId = new Map<string, NutritionLog>();
  for (const log of todayLogs) {
    if (log.meal_id && !logByMealId.has(log.meal_id)) {
      logByMealId.set(log.meal_id, log);
    }
  }

  const items: ScheduledMealItem[] = [];

  for (const meal of meals) {
    if (meal.is_archived) continue;
    if (meal.macro_profile_id && meal.macro_profile_id !== (activeProfileId ?? null)) {
      continue;
    }
    const schedule = scheduleByMealId.get(meal.id);
    if (!schedule || !isMealScheduledOnDate(schedule, dateStr)) continue;

    const rawIngs = [...(ingredientsByMealId.get(meal.id) ?? [])].sort(
      (a, b) => a.sort_order - b.sort_order
    );
    const resolvedIngs: ScheduledMealIngredientDetail[] = [];
    for (const ing of rawIngs) {
      const fi = foodItemsById.get(ing.food_item_id);
      if (fi) {
        resolvedIngs.push({
          id: ing.id,
          foodItem: fi,
          quantity: Number(ing.quantity) || 1,
        });
      }
    }

    const totals = computeMealTotals(
      resolvedIngs.map((i) => ({ quantity: i.quantity, foodItem: i.foodItem }))
    );
    const completedLog = logByMealId.get(meal.id) ?? null;

    items.push({
      meal,
      schedule,
      ingredients: resolvedIngs,
      totals,
      completedLog,
      isCompleted: Boolean(completedLog),
    });
  }

  items.sort((a, b) => {
    const ta = a.schedule.scheduled_time ? a.schedule.scheduled_time.slice(0, 5) : null;
    const tb = b.schedule.scheduled_time ? b.schedule.scheduled_time.slice(0, 5) : null;

    if (ta && tb && ta !== tb) return ta.localeCompare(tb);
    if (ta && !tb) return -1;
    if (!ta && tb) return 1;

    const slotDiff =
      (MEAL_SLOT_ORDER[a.meal.meal_slot] ?? 6) - (MEAL_SLOT_ORDER[b.meal.meal_slot] ?? 6);
    if (slotDiff !== 0) return slotDiff;

    return a.meal.name.localeCompare(b.meal.name);
  });

  return items;
}

export function aggregateDailyNutrition(logs: NutritionLog[]): MacroTotals {
  return accumulateMacroTotals(logs);
}

export interface ResolvedMacroTargets {
  profileId: string | null;
  profileName: string | null;
  profileColor: UserPreferences['macro_schedule'] extends undefined
    ? never
    : NonNullable<UserPreferences['macro_schedule']>['profiles'][number]['color'] | null;
  isDateOverride: boolean;
  energy_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  custom_targets: Record<string, number>;
}

export function normalizeMacroSchedule(
  raw?: UserPreferences['macro_schedule'] | null
): NonNullable<UserPreferences['macro_schedule']> {
  return {
    profiles: Array.isArray(raw?.profiles) ? raw.profiles : [],
    weekday_profile_ids:
      raw?.weekday_profile_ids && typeof raw.weekday_profile_ids === 'object'
        ? raw.weekday_profile_ids
        : {},
    date_profile_ids:
      raw?.date_profile_ids && typeof raw.date_profile_ids === 'object'
        ? raw.date_profile_ids
        : {},
  };
}

function buildDefaultMacroTargets(
  preferences: Pick<
    UserPreferences,
    | 'daily_energy_target_kcal'
    | 'daily_protein_target_g'
    | 'daily_carbs_target_g'
    | 'daily_fat_target_g'
    | 'custom_nutrients'
  >
): ResolvedMacroTargets {
  const custom_targets: Record<string, number> = {};
  for (const def of preferences.custom_nutrients ?? []) {
    custom_targets[def.key] = Number(def.target) || 0;
  }
  return {
    profileId: null,
    profileName: null,
    profileColor: null,
    isDateOverride: false,
    energy_kcal: Number(preferences.daily_energy_target_kcal) || 0,
    protein_g: Number(preferences.daily_protein_target_g) || 0,
    carbs_g: Number(preferences.daily_carbs_target_g) || 0,
    fat_g: Number(preferences.daily_fat_target_g) || 0,
    custom_targets,
  };
}

export function getResolvedMacroTargets(
  preferences: Pick<
    UserPreferences,
    | 'daily_energy_target_kcal'
    | 'daily_protein_target_g'
    | 'daily_carbs_target_g'
    | 'daily_fat_target_g'
    | 'custom_nutrients'
    | 'macro_schedule'
  >,
  dateStr: string
): ResolvedMacroTargets {
  const defaults = buildDefaultMacroTargets(preferences);
  const schedule = normalizeMacroSchedule(preferences.macro_schedule);

  const dateOverrideId = schedule.date_profile_ids[dateStr];
  const dayOfWeek = String(getLocalDayOfWeek(dateStr));
  const weekdayProfileId = schedule.weekday_profile_ids[dayOfWeek];

  const chosenId = dateOverrideId || weekdayProfileId || null;
  const profile = chosenId
    ? schedule.profiles.find((p) => p.id === chosenId) ?? null
    : null;

  if (!profile) {
    return defaults;
  }

  const mergedCustom: Record<string, number> = { ...defaults.custom_targets };
  if (profile.custom_targets) {
    for (const [k, v] of Object.entries(profile.custom_targets)) {
      if (Number.isFinite(Number(v))) {
        mergedCustom[k] = Number(v);
      }
    }
  }

  return {
    profileId: profile.id,
    profileName: profile.name,
    profileColor: profile.color,
    isDateOverride: Boolean(dateOverrideId && dateOverrideId === profile.id),
    energy_kcal: Number(profile.energy_kcal) || 0,
    protein_g: Number(profile.protein_g) || 0,
    carbs_g: Number(profile.carbs_g) || 0,
    fat_g: Number(profile.fat_g) || 0,
    custom_targets: mergedCustom,
  };
}

export interface RemainingMacrosResult {
  energy_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  custom: Array<{
    key: string;
    label: string;
    unit: string;
    target: number;
    consumed: number;
    remaining: number;
    color: string;
  }>;
}

export function computeRemainingMacros(
  totals: MacroTotals,
  preferences: Pick<
    UserPreferences,
    | 'daily_energy_target_kcal'
    | 'daily_protein_target_g'
    | 'daily_carbs_target_g'
    | 'daily_fat_target_g'
    | 'custom_nutrients'
    | 'macro_schedule'
  >,
  dateStr?: string
): RemainingMacrosResult {
  const resolved = dateStr
    ? getResolvedMacroTargets(preferences, dateStr)
    : buildDefaultMacroTargets(preferences);

  const custom = (preferences.custom_nutrients ?? []).map((def) => {
    const consumed = round2(totals.micros[def.key] ?? 0);
    const target = Number(resolved.custom_targets[def.key] ?? def.target) || 0;
    return {
      key: def.key,
      label: def.label,
      unit: def.unit,
      target,
      consumed,
      remaining: round2(target - consumed),
      color: def.color,
    };
  });

  return {
    energy_kcal: round2(resolved.energy_kcal - totals.energy_kcal),
    protein_g: round2(resolved.protein_g - totals.protein_g),
    carbs_g: round2(resolved.carbs_g - totals.carbs_g),
    fat_g: round2(resolved.fat_g - totals.fat_g),
    custom,
  };
}

export interface AdherencePoint {
  date: string;
  shortLabel: string;
  energy_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  energyPct: number;
  proteinPct: number;
  carbsPct: number;
  fatPct: number;
}

function addDaysIso(dateStr: string, deltaDays: number): string {
  const ms = parseIsoDateUtc(dateStr) + deltaDays * 86_400_000;
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export type AdherenceTargetInput =
  | {
      energy_kcal: number;
      protein_g: number;
      carbs_g: number;
      fat_g: number;
    }
  | ((dateStr: string) => {
      energy_kcal: number;
      protein_g: number;
      carbs_g: number;
      fat_g: number;
    });

export function buildAdherenceSeries(
  logs: NutritionLog[],
  days: 7 | 14 | 30,
  targetsOrResolver: AdherenceTargetInput,
  endDateStr: string
): AdherencePoint[] {
  const byDate = new Map<string, NutritionLog[]>();
  for (const log of logs) {
    const list = byDate.get(log.logged_date) ?? [];
    list.push(log);
    byDate.set(log.logged_date, list);
  }

  const points: AdherencePoint[] = [];
  for (let offset = -(days - 1); offset <= 0; offset++) {
    const date = addDaysIso(endDateStr, offset);
    const dayLogs = byDate.get(date) ?? [];
    const totals = aggregateDailyNutrition(dayLogs);
    const dt = new Date(parseIsoDateUtc(date));
    const shortLabel =
      days === 7
        ? dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }).slice(0, 2)
        : `${dt.getUTCMonth() + 1}/${dt.getUTCDate()}`;

    const dayTargets =
      typeof targetsOrResolver === 'function' ? targetsOrResolver(date) : targetsOrResolver;

    points.push({
      date,
      shortLabel,
      energy_kcal: totals.energy_kcal,
      protein_g: totals.protein_g,
      carbs_g: totals.carbs_g,
      fat_g: totals.fat_g,
      energyPct: computeMacroPercent(totals.energy_kcal, dayTargets.energy_kcal, false),
      proteinPct: computeMacroPercent(totals.protein_g, dayTargets.protein_g, false),
      carbsPct: computeMacroPercent(totals.carbs_g, dayTargets.carbs_g, false),
      fatPct: computeMacroPercent(totals.fat_g, dayTargets.fat_g, false),
    });
  }

  return points;
}

export interface TodayLogMacroSnapshot {
  id: string;
  label: string;
  energy_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  micros: Record<string, number>;
}

export interface TodayLogAdjustment {
  before: TodayLogMacroSnapshot;
  after: TodayLogMacroSnapshot;
  updatedLog: NutritionLog;
}

function applyDeltaToMicros(
  base: Record<string, number> | null | undefined,
  prevMicros: Record<string, number> | null | undefined,
  nextMicros: Record<string, number> | null | undefined,
  scale: number
): Record<string, number> {
  const result: Record<string, number> = {};
  const keys = new Set([
    ...Object.keys(base ?? {}),
    ...Object.keys(prevMicros ?? {}),
    ...Object.keys(nextMicros ?? {}),
  ]);
  for (const k of keys) {
    const baseVal = Number(base?.[k]) || 0;
    const delta = ((Number(nextMicros?.[k]) || 0) - (Number(prevMicros?.[k]) || 0)) * scale;
    const nextVal = Math.max(0, round2(baseVal + delta));
    if (nextVal > 0) {
      result[k] = nextVal;
    }
  }
  return result;
}

function snapshotsDiffer(a: TodayLogMacroSnapshot, b: TodayLogMacroSnapshot): boolean {
  if (
    Math.abs(a.energy_kcal - b.energy_kcal) > 0.005 ||
    Math.abs(a.protein_g - b.protein_g) > 0.005 ||
    Math.abs(a.carbs_g - b.carbs_g) > 0.005 ||
    Math.abs(a.fat_g - b.fat_g) > 0.005
  ) {
    return true;
  }
  const keys = new Set([...Object.keys(a.micros), ...Object.keys(b.micros)]);
  for (const k of keys) {
    if (Math.abs((a.micros[k] ?? 0) - (b.micros[k] ?? 0)) > 0.005) {
      return true;
    }
  }
  return false;
}

export function computeTodayLogAdjustmentsForFoodEdit(input: {
  prevFood: FoodItem;
  nextFood: FoodItem;
  todayLogs: NutritionLog[];
  mealIngredients: MealIngredient[];
}): TodayLogAdjustment[] {
  const { prevFood, nextFood, todayLogs, mealIngredients } = input;
  const dKcal = (Number(nextFood.energy_kcal) || 0) - (Number(prevFood.energy_kcal) || 0);
  const dProtein = (Number(nextFood.protein_g) || 0) - (Number(prevFood.protein_g) || 0);
  const dCarbs = (Number(nextFood.carbs_g) || 0) - (Number(prevFood.carbs_g) || 0);
  const dFat = (Number(nextFood.fat_g) || 0) - (Number(prevFood.fat_g) || 0);

  const qtyByMealId = new Map<string, number>();
  for (const mi of mealIngredients) {
    if (mi.food_item_id !== nextFood.id) continue;
    qtyByMealId.set(
      mi.meal_id,
      (qtyByMealId.get(mi.meal_id) ?? 0) + (Number(mi.quantity) || 1)
    );
  }

  const adjustments: TodayLogAdjustment[] = [];
  for (const log of todayLogs) {
    const servings = Number(log.servings) || 1;
    let affectedQty = 0;
    if (log.food_item_id === nextFood.id) {
      affectedQty = servings;
    } else if (log.meal_id && qtyByMealId.has(log.meal_id)) {
      affectedQty = (qtyByMealId.get(log.meal_id) ?? 0) * servings;
    }
    if (affectedQty <= 0) continue;

    const before: TodayLogMacroSnapshot = {
      id: log.id,
      label: log.label,
      energy_kcal: round2(Number(log.energy_kcal) || 0),
      protein_g: round2(Number(log.protein_g) || 0),
      carbs_g: round2(Number(log.carbs_g) || 0),
      fat_g: round2(Number(log.fat_g) || 0),
      micros: { ...(log.micros ?? {}) },
    };

    const nextEnergy = Math.max(0, round2(before.energy_kcal + dKcal * affectedQty));
    const nextProtein = Math.max(0, round2(before.protein_g + dProtein * affectedQty));
    const nextCarbs = Math.max(0, round2(before.carbs_g + dCarbs * affectedQty));
    const nextFat = Math.max(0, round2(before.fat_g + dFat * affectedQty));
    const nextMicros = applyDeltaToMicros(
      before.micros,
      prevFood.micros,
      nextFood.micros,
      affectedQty
    );

    const after: TodayLogMacroSnapshot = {
      id: log.id,
      label: log.label,
      energy_kcal: nextEnergy,
      protein_g: nextProtein,
      carbs_g: nextCarbs,
      fat_g: nextFat,
      micros: nextMicros,
    };

    if (!snapshotsDiffer(before, after)) continue;

    adjustments.push({
      before,
      after,
      updatedLog: {
        ...log,
        energy_kcal: after.energy_kcal,
        protein_g: after.protein_g,
        carbs_g: after.carbs_g,
        fat_g: after.fat_g,
        micros: after.micros,
      },
    });
  }

  return adjustments;
}

export function computeTodayLogAdjustmentsForMealEdit(input: {
  mealId: string;
  nextMealName: string;
  prevTotals: MacroTotals;
  nextTotals: MacroTotals;
  todayLogs: NutritionLog[];
}): TodayLogAdjustment[] {
  const { mealId, nextMealName, prevTotals, nextTotals, todayLogs } = input;
  const dKcal = nextTotals.energy_kcal - prevTotals.energy_kcal;
  const dProtein = nextTotals.protein_g - prevTotals.protein_g;
  const dCarbs = nextTotals.carbs_g - prevTotals.carbs_g;
  const dFat = nextTotals.fat_g - prevTotals.fat_g;

  const adjustments: TodayLogAdjustment[] = [];
  for (const log of todayLogs) {
    if (log.meal_id !== mealId) continue;
    const servings = Number(log.servings) || 1;

    const before: TodayLogMacroSnapshot = {
      id: log.id,
      label: log.label,
      energy_kcal: round2(Number(log.energy_kcal) || 0),
      protein_g: round2(Number(log.protein_g) || 0),
      carbs_g: round2(Number(log.carbs_g) || 0),
      fat_g: round2(Number(log.fat_g) || 0),
      micros: { ...(log.micros ?? {}) },
    };

    const nextEnergy = Math.max(0, round2(before.energy_kcal + dKcal * servings));
    const nextProtein = Math.max(0, round2(before.protein_g + dProtein * servings));
    const nextCarbs = Math.max(0, round2(before.carbs_g + dCarbs * servings));
    const nextFat = Math.max(0, round2(before.fat_g + dFat * servings));
    const nextMicros = applyDeltaToMicros(
      before.micros,
      prevTotals.micros,
      nextTotals.micros,
      servings
    );

    const after: TodayLogMacroSnapshot = {
      id: log.id,
      label: nextMealName.trim() || log.label,
      energy_kcal: nextEnergy,
      protein_g: nextProtein,
      carbs_g: nextCarbs,
      fat_g: nextFat,
      micros: nextMicros,
    };

    if (!snapshotsDiffer(before, after)) continue;

    adjustments.push({
      before,
      after,
      updatedLog: {
        ...log,
        label: after.label,
        energy_kcal: after.energy_kcal,
        protein_g: after.protein_g,
        carbs_g: after.carbs_g,
        fat_g: after.fat_g,
        micros: after.micros,
      },
    });
  }

  return adjustments;
}
