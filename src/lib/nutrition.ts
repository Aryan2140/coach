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

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function parseIsoDateUtc(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

export function formatTimeShort(timeStr: string | null | undefined): string {
  if (!timeStr) return '';
  return timeStr.slice(0, 5);
}

export function generateMacroProfileId(): string {
  return `mp_${Date.now()}`;
}

export function computeMealTotals(
  ingredients: Array<{ quantity: number; foodItem: FoodItem }>
): MacroTotals {
  let energy_kcal = 0;
  let protein_g = 0;
  let carbs_g = 0;
  let fat_g = 0;
  const micros: Record<string, number> = {};

  for (const item of ingredients) {
    const qty = Number(item.quantity) || 0;
    if (qty <= 0 || !item.foodItem) continue;

    energy_kcal += (Number(item.foodItem.energy_kcal) || 0) * qty;
    protein_g += (Number(item.foodItem.protein_g) || 0) * qty;
    carbs_g += (Number(item.foodItem.carbs_g) || 0) * qty;
    fat_g += (Number(item.foodItem.fat_g) || 0) * qty;

    const itemMicros = item.foodItem.micros ?? {};
    for (const [k, v] of Object.entries(itemMicros)) {
      const num = Number(v);
      if (Number.isFinite(num) && num !== 0) {
        micros[k] = round2((micros[k] ?? 0) + num * qty);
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

export function isMealScheduledOnDate(
  schedule: Pick<
    MealSchedule,
    'recurrence_type' | 'weekdays' | 'interval_value' | 'anchor_date' | 'is_active'
  >,
  dateStr: string
): boolean {
  if (!schedule.is_active) return false;

  const targetMs = parseIsoDateUtc(dateStr);
  const dayOfWeek = new Date(targetMs).getUTCDay();
  const interval = Math.max(1, schedule.interval_value || 1);

  switch (schedule.recurrence_type) {
    case 'daily':
      return true;
    case 'weekdays':
      return Array.isArray(schedule.weekdays) && schedule.weekdays.includes(dayOfWeek);
    case 'interval_days': {
      const anchorMs = parseIsoDateUtc(schedule.anchor_date || dateStr);
      const diffDays = Math.round((targetMs - anchorMs) / 86_400_000);
      return diffDays >= 0 && diffDays % interval === 0;
    }
    default:
      return false;
  }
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
  let energy_kcal = 0;
  let protein_g = 0;
  let carbs_g = 0;
  let fat_g = 0;
  const micros: Record<string, number> = {};

  for (const log of logs) {
    energy_kcal += Number(log.energy_kcal) || 0;
    protein_g += Number(log.protein_g) || 0;
    carbs_g += Number(log.carbs_g) || 0;
    fat_g += Number(log.fat_g) || 0;

    const entryMicros = log.micros ?? {};
    for (const [k, v] of Object.entries(entryMicros)) {
      const num = Number(v);
      if (Number.isFinite(num) && num !== 0) {
        micros[k] = round2((micros[k] ?? 0) + num);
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
  const schedule = normalizeMacroSchedule(preferences.macro_schedule);
  const customDefaults: Record<string, number> = {};
  for (const def of preferences.custom_nutrients ?? []) {
    customDefaults[def.key] = Number(def.target) || 0;
  }

  const dateOverrideId = schedule.date_profile_ids[dateStr];
  const dayOfWeek = String(new Date(parseIsoDateUtc(dateStr)).getUTCDay());
  const weekdayProfileId = schedule.weekday_profile_ids[dayOfWeek];

  const chosenId = dateOverrideId || weekdayProfileId || null;
  const profile = chosenId
    ? schedule.profiles.find((p) => p.id === chosenId) ?? null
    : null;

  if (!profile) {
    return {
      profileId: null,
      profileName: null,
      profileColor: null,
      isDateOverride: false,
      energy_kcal: Number(preferences.daily_energy_target_kcal) || 0,
      protein_g: Number(preferences.daily_protein_target_g) || 0,
      carbs_g: Number(preferences.daily_carbs_target_g) || 0,
      fat_g: Number(preferences.daily_fat_target_g) || 0,
      custom_targets: customDefaults,
    };
  }

  const mergedCustom: Record<string, number> = { ...customDefaults };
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
    : {
        energy_kcal: Number(preferences.daily_energy_target_kcal) || 0,
        protein_g: Number(preferences.daily_protein_target_g) || 0,
        carbs_g: Number(preferences.daily_carbs_target_g) || 0,
        fat_g: Number(preferences.daily_fat_target_g) || 0,
        custom_targets: Object.fromEntries(
          (preferences.custom_nutrients ?? []).map((def) => [def.key, Number(def.target) || 0])
        ),
      };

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

    const pct = (val: number, target: number) =>
      target > 0 ? Math.round((val / target) * 100) : 0;

    points.push({
      date,
      shortLabel,
      energy_kcal: totals.energy_kcal,
      protein_g: totals.protein_g,
      carbs_g: totals.carbs_g,
      fat_g: totals.fat_g,
      energyPct: pct(totals.energy_kcal, dayTargets.energy_kcal),
      proteinPct: pct(totals.protein_g, dayTargets.protein_g),
      carbsPct: pct(totals.carbs_g, dayTargets.carbs_g),
      fatPct: pct(totals.fat_g, dayTargets.fat_g),
    });
  }

  return points;
}
