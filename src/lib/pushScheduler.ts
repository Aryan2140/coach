import {
  aggregateDailyNutrition,
  getResolvedMacroTargets,
  getScheduledMealsForDate,
  MEAL_SLOT_LABELS,
} from './nutrition';
import {
  computePhaseProgress,
  diffDaysIso,
  getEffectivePhaseTargets,
} from './nutritionCoach';
import {
  isValidIanaTimezone,
  NOTIFICATION_BADGE_URL,
  NOTIFICATION_ICON_URL,
} from './notifications';
import { generateDailyPriorityGoal } from './progression/coachingCopy';
import { evaluateSplitProgression } from './progression/splitEvaluator';
import type { ExerciseSessionHistory } from './progression/types';
import { isSplitScheduledOnDate } from './schedule';
import { formatMassString, type UnitPreferences } from './units';
import type {
  Exercise,
  FoodItem,
  Meal,
  MealIngredient,
  MealSchedule,
  NotificationPreferences,
  NotificationType,
  NutritionLog,
  NutritionPhase,
  PushNotificationPayload,
  Split,
  SplitExercise,
  UserPreferences,
} from '../types/database';

export const DEFAULT_DISPATCH_WINDOW_MINUTES = 20;

/**
 * Computes an appropriate Web Push TTL (in seconds) per notification type so
 * stale notifications expire on APNs/FCM instead of piling up when a device
 * reconnects after being offline or in Focus mode.
 */
export function computePushTtlSeconds(
  type: NotificationType,
  hydrationIntervalMinutes?: number
): number {
  switch (type) {
    case 'rest_timer':
    case 'cardio_timer':
      return 120;
    case 'test':
      return 300;
    case 'hydration': {
      const intervalMin = Math.max(30, Math.round(hydrationIntervalMinutes || 120));
      // Expire well before the next hydration slot (at most 30 minutes)
      return Math.max(300, Math.min(1800, Math.floor((intervalMin * 60) / 2)));
    }
    case 'meal_reminder':
      return 1800;
    default:
      return 3600;
  }
}

/**
 * Formats an RFC 8030 Web Push `Topic` header (max 32 URL-safe chars) so
 * APNs and FCM collapse/replace undelivered pushes of the same topic instead
 * of delivering a burst of duplicates when a device wakes up.
 */
export function sanitizePushTopic(
  tag: string | undefined,
  fallbackType: NotificationType
): string {
  const raw = (tag && tag.trim()) || `coach-${fallbackType}`;
  const cleaned = raw.replace(/[^A-Za-z0-9_-]/g, '');
  if (!cleaned) return `coach-${fallbackType}`.slice(0, 32);
  return cleaned.slice(0, 32);
}

export const COMMON_HYDRATION_MESSAGES: readonly string[] = [
  'Water break',
  'Time for water',
  'Sip some water',
  'Hydrate now',
  'Grab a glass',
  'Quick water check',
  'Drink up',
];

export const FUNNY_HYDRATION_MESSAGES: readonly string[] = [
  'Water break. Your kidneys called.',
  'Moisturize from the inside.',
  'Dehydration is not a flex.',
  'Water > dry mouth PRs.',
  'Drink water, you dried grape.',
  'Plot twist: drink water.',
  'Stay crisp, drink water.',
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function pickHydrationMessage(
  seed: string,
  dailyTargetMl?: number | null
): string {
  const hash = hashString(seed);
  const useFunny = hash % 100 < 15;
  const pool = useFunny ? FUNNY_HYDRATION_MESSAGES : COMMON_HYDRATION_MESSAGES;
  const msg = pool[Math.floor(hash / 100) % pool.length];
  if (dailyTargetMl && dailyTargetMl > 0) {
    return `${msg} · ${formatWaterLiters(dailyTargetMl)} goal`;
  }
  return msg;
}

export function formatSplitReminderTitle(splitName: string): string {
  const trimmed = splitName.trim();
  if (!trimmed) return 'Workout Day';
  return /\bday$/i.test(trimmed) ? trimmed : `${trimmed} Day`;
}

export function buildSuccinctPhaseAdvice(
  phase: Pick<NutritionPhase, 'phase_type' | 'name'>,
  progress: { currentWeek: number; totalWeeks: number; remainingDays: number; isEnded: boolean },
  effectiveTargets: { kcal: number; protein_g: number }
): string {
  if (progress.isEnded) {
    return `Week ${progress.totalWeeks}/${progress.totalWeeks}: Complete. Choose next phase.`;
  }

  let advice: string;
  switch (phase.phase_type) {
    case 'maintenance_ramp':
      advice = `Step to ${Math.round(effectiveTargets.kcal)} kcal.`;
      break;
    case 'cut':
    case 'mini_cut':
      advice =
        progress.remainingDays <= 7
          ? 'Final week. Keep protein high.'
          : 'Check weight trend; hold protein.';
      break;
    case 'lean_bulk':
      advice = 'Check weight trend; push key lifts.';
      break;
    case 'recomp':
      advice = 'Check lifts & waist trend.';
      break;
    case 'deload':
      advice = 'Keep weights at 85% & prioritize sleep.';
      break;
    default:
      advice = 'Check weight trend & recovery.';
      break;
  }

  return `Week ${progress.currentWeek}/${progress.totalWeeks}: ${advice}`;
}

function buildSplitCoachReminderBody(params: {
  split: Split;
  splitExercises: SplitExercise[];
  exercises?: Exercise[];
  historyByExercise?: Record<string, ExerciseSessionHistory[]>;
  userPrefs: UserPreferences | null;
  dateIso: string;
}): string {
  const activeRows = params.splitExercises
    .filter((se) => se.split_id === params.split.id && se.is_active)
    .sort((a, b) => a.sort_order - b.sort_order);

  if (activeRows.length === 0) {
    return 'Workout ready.';
  }

  const hasExercises = Boolean(params.exercises && params.exercises.length > 0);
  if (!hasExercises) {
    return `${activeRows.length} exercise${activeRows.length === 1 ? '' : 's'} lined up.`;
  }

  const exById = new Map(params.exercises!.map((e) => [e.id, e]));
  const historyMap = params.historyByExercise ?? {};
  const unitPrefs: Pick<UnitPreferences, 'show_kg' | 'show_lbs' | 'primary_mass_unit'> =
    params.userPrefs
      ? {
          show_kg: params.userPrefs.show_kg,
          show_lbs: params.userPrefs.show_lbs,
          primary_mass_unit: params.userPrefs.primary_mass_unit,
        }
      : { show_kg: true, show_lbs: false, primary_mass_unit: 'kg' };

  const items = activeRows.map((se) => {
    const ex = exById.get(se.exercise_id);
    return {
      config: {
        exerciseId: se.exercise_id,
        exerciseName: ex?.name ?? 'Exercise',
        targetSets: se.target_sets,
        repMin: se.rep_min,
        repMax: se.rep_max,
        weightStepKg: Number(se.weight_step_kg),
      },
      primaryMuscle: ex?.primary_muscle,
      secondaryMuscles: ex?.secondary_muscles,
      equipment: ex?.equipment,
      movementPattern: ex?.movement_pattern,
      sortOrder: se.sort_order,
      sessions: historyMap[se.exercise_id] ?? [],
    };
  });

  const evaluation = evaluateSplitProgression({
    splitId: params.split.id,
    splitName: params.split.name,
    plan: params.split.progression_plan ?? null,
    exercises: items,
    currentDateIso: params.dateIso,
  });

  const goal = generateDailyPriorityGoal(items, unitPrefs, {
    splitId: params.split.id,
    splitName: params.split.name,
    plan: params.split.progression_plan ?? null,
    evaluation,
  });

  const focusTarget = goal.focusExerciseId
    ? evaluation.targetsByExerciseId[goal.focusExerciseId]
    : null;
  const focusName = goal.focusExerciseName;

  if (focusName && focusTarget) {
    if (goal.category === 'close_to_jump') {
      const rem = Math.max(1, focusTarget.repsRemainingToJump || 1);
      return rem === 1
        ? `Push for 1 extra rep on ${focusName}.`
        : `Push +${rem} reps on ${focusName}.`;
    }
    if (focusTarget.action === 'deload' && focusTarget.targetWeightKg !== null) {
      return `Deload ${focusName} to ${formatMassString(focusTarget.targetWeightKg, unitPrefs, 1)}.`;
    }
    if (goal.category === 'stalled') {
      return `Push for 1 extra rep on ${focusName}.`;
    }
    if (focusTarget.action === 'increase_weight' && focusTarget.targetWeightKg !== null) {
      return `Step ${focusName} up to ${formatMassString(focusTarget.targetWeightKg, unitPrefs, 1)}.`;
    }
    if (focusTarget.action === 'add_reps') {
      return `Push for 1 extra rep on ${focusName}.`;
    }
    if (focusTarget.action === 'confirm_estimated' && focusTarget.targetWeightKg !== null) {
      return `Confirm ${focusName} at ${formatMassString(focusTarget.targetWeightKg, unitPrefs, 1)}.`;
    }
    if (focusTarget.action === 'rescale' && focusTarget.targetWeightKg !== null) {
      return `Start ${focusName} at ${formatMassString(focusTarget.targetWeightKg, unitPrefs, 1)}.`;
    }
    if (focusTarget.action === 'baseline') {
      return `Log baseline on ${focusName}.`;
    }
    return `Hold ${focusName} steady today.`;
  }

  return `${activeRows.length} exercise${activeRows.length === 1 ? '' : 's'} lined up.`;
}

export interface ZonedClockParts {
  dateIso: string; // YYYY-MM-DD in user's local timezone
  weekday: number; // 0 = Sun .. 6 = Sat
  hour: number; // 0..23
  minute: number; // 0..59
  minutesSinceMidnight: number; // 0..1439
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function parseHHMMToMinutes(hhmm: string | null | undefined): number | null {
  if (!hhmm || typeof hhmm !== 'string') return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(hhmm.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

export function getZonedClockParts(date: Date, timeZone: string): ZonedClockParts {
  const safeTz = isValidIanaTimezone(timeZone) ? timeZone : 'UTC';
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(date);
  let year = '2026';
  let month = '01';
  let day = '01';
  let weekdayStr = 'Sun';
  let hour = 0;
  let minute = 0;

  for (const p of parts) {
    if (p.type === 'year') year = p.value;
    else if (p.type === 'month') month = p.value;
    else if (p.type === 'day') day = p.value;
    else if (p.type === 'weekday') weekdayStr = p.value;
    else if (p.type === 'hour') hour = Number.parseInt(p.value, 10) % 24;
    else if (p.type === 'minute') minute = Number.parseInt(p.value, 10);
  }

  return {
    dateIso: `${year}-${month}-${day}`,
    weekday: WEEKDAY_MAP[weekdayStr] ?? 0,
    hour,
    minute,
    minutesSinceMidnight: hour * 60 + minute,
  };
}

/**
 * Checks if `minutesSinceMidnight` falls inside `[startHHMM, endHHMM)`.
 * Supports both overnight spans (e.g. 22:00 -> 07:00) and same-day spans (e.g. 13:00 -> 15:00).
 */
export function isWithinQuietHours(
  minutesSinceMidnight: number,
  startHHMM: string,
  endHHMM: string
): boolean {
  const start = parseHHMMToMinutes(startHHMM);
  const end = parseHHMMToMinutes(endHHMM);
  if (start === null || end === null || start === end) return false;

  if (start < end) {
    return minutesSinceMidnight >= start && minutesSinceMidnight < end;
  }
  // Overnight quiet hours (e.g. 22:00 .. 07:00)
  return minutesSinceMidnight >= start || minutesSinceMidnight < end;
}

/**
 * Returns true if `nowMinutes` is within `[targetMinutes, targetMinutes + windowMinutes)`
 * on the same local calendar day (no midnight wraparound, so a 23:55 reminder never
 * falsely fires at 00:05 the next day and burns the next day's dedupe key).
 */
export function isTimeWindowHit(
  nowMinutes: number,
  targetMinutes: number,
  windowMinutes = DEFAULT_DISPATCH_WINDOW_MINUTES
): boolean {
  if (targetMinutes < 0 || targetMinutes >= 1440) return false;
  const delta = nowMinutes - targetMinutes;
  return delta >= 0 && delta < Math.max(1, windowMinutes);
}

export interface DueNotificationCandidate {
  type: Exclude<NotificationType, 'rest_timer' | 'test'>;
  eventKey: string;
  payload: PushNotificationPayload;
  ttlSeconds?: number;
}

export interface UserNotificationEvaluationInput {
  now: Date;
  notificationPrefs: NotificationPreferences;
  userPrefs: UserPreferences | null;
  splits: Split[];
  splitExercises: SplitExercise[];
  meals: Meal[];
  mealIngredients: MealIngredient[];
  foodItems: FoodItem[];
  mealSchedules: MealSchedule[];
  nutritionLogs: NutritionLog[];
  activePhase: NutritionPhase | null;
  exercises?: Exercise[];
  historyByExercise?: Record<string, ExerciseSessionHistory[]>;
  windowMinutes?: number;
}

function formatWaterLiters(ml: number): string {
  const liters = ml / 1000;
  return Number.isInteger(liters) ? `${liters}L` : `${liters.toFixed(1)}L`;
}

/**
 * Pure, deterministic evaluator for all 6 scheduled notification types:
 * - Meal reminders (per meal's scheduled_time, honoring muted_meal_ids and meal_skip_if_logged)
 * - Daily workout split reminder (or rest day notice)
 * - End-of-day logging nudge (conditional on low/empty calorie logging)
 * - Protein target check-in (conditional on being behind threshold %)
 * - Active phase review (only when an active nutrition phase is running)
 * - Hydration nudges (interval within active window + optional daily target)
 *
 * Explicitly excludes generic weekly check-ins, missed-workout/streak alerts, and cardio reminders.
 */
export function evaluateDueNotificationsForUser(
  input: UserNotificationEvaluationInput
): DueNotificationCandidate[] {
  const { notificationPrefs: np } = input;
  if (!np.enabled) return [];

  const windowMinutes = Math.max(1, input.windowMinutes ?? DEFAULT_DISPATCH_WINDOW_MINUTES);
  const clock = getZonedClockParts(input.now, np.timezone);

  if (
    np.quiet_hours_enabled &&
    isWithinQuietHours(clock.minutesSinceMidnight, np.quiet_hours_start, np.quiet_hours_end)
  ) {
    return [];
  }

  const due: DueNotificationCandidate[] = [];
  const todayLogs = input.nutritionLogs.filter((l) => l.logged_date === clock.dateIso);
  const todayTotals = aggregateDailyNutrition(todayLogs);

  const fallbackPrefs: Pick<
    UserPreferences,
    | 'daily_energy_target_kcal'
    | 'daily_protein_target_g'
    | 'daily_carbs_target_g'
    | 'daily_fat_target_g'
    | 'macro_schedule'
    | 'custom_nutrients'
  > = input.userPrefs ?? {
    daily_energy_target_kcal: 2400,
    daily_protein_target_g: 180,
    daily_carbs_target_g: 250,
    daily_fat_target_g: 70,
    macro_schedule: undefined,
    custom_nutrients: [],
  };

  const resolvedMacroTargets = getResolvedMacroTargets(fallbackPrefs, clock.dateIso);
  const effectiveTargets =
    input.activePhase && input.activePhase.status === 'active'
      ? getEffectivePhaseTargets(input.activePhase, clock.dateIso)
      : {
          kcal: resolvedMacroTargets.energy_kcal,
          protein_g: resolvedMacroTargets.protein_g,
          carbs_g: resolvedMacroTargets.carbs_g,
          fat_g: resolvedMacroTargets.fat_g,
        };

  // 1. Meal reminders (reads meal_schedules.scheduled_time on user's active meals)
  if (np.meal_reminders_enabled) {
    const foodById = new Map(input.foodItems.map((f) => [f.id, f]));
    const mutedSet = new Set(np.muted_meal_ids ?? []);
    const scheduledMeals = getScheduledMealsForDate(
      input.meals,
      input.mealIngredients,
      foodById,
      input.mealSchedules,
      todayLogs,
      clock.dateIso,
      resolvedMacroTargets.profileId
    );

    for (const item of scheduledMeals) {
      if (mutedSet.has(item.meal.id)) continue;
      if (np.meal_skip_if_logged && item.isCompleted) continue;

      const baseMinutes = parseHHMMToMinutes(item.schedule.scheduled_time);
      if (baseMinutes === null) continue;

      const fireMinutes = baseMinutes + (np.meal_reminder_offset_minutes || 0);
      // Avoid wrapping across day boundaries for same-day meal reminders
      if (fireMinutes < 0 || fireMinutes >= 1440) continue;

      if (isTimeWindowHit(clock.minutesSinceMidnight, fireMinutes, windowMinutes)) {
        const slotLabel = MEAL_SLOT_LABELS[item.meal.meal_slot] ?? 'Meal';
        const hasMacros =
          item.totals.energy_kcal > 0 ||
          item.totals.protein_g > 0 ||
          item.totals.carbs_g > 0 ||
          item.totals.fat_g > 0;
        const body = hasMacros
          ? `${Math.round(item.totals.energy_kcal)} kcal · ${Math.round(item.totals.protein_g)}P ${Math.round(item.totals.carbs_g)}C ${Math.round(item.totals.fat_g)}F`
          : item.schedule.scheduled_time?.slice(0, 5) || slotLabel;

        due.push({
          type: 'meal_reminder',
          eventKey: `meal:${item.meal.id}:${clock.dateIso}`,
          payload: {
            title: item.meal.name,
            body,
            url: '/nutrition',
            tag: `coach-meal-${item.meal.id}`,
            type: 'meal_reminder',
            icon: NOTIFICATION_ICON_URL,
            badge: NOTIFICATION_BADGE_URL,
            renotify: false,
          },
        });
      }
    }
  }

  // 2. Daily workout split reminder
  if (np.split_reminder_enabled) {
    const splitMinutes = parseHHMMToMinutes(np.split_reminder_time);
    if (
      splitMinutes !== null &&
      isTimeWindowHit(clock.minutesSinceMidnight, splitMinutes, windowMinutes)
    ) {
      const scheduledSplits = input.splits.filter(
        (s) => s.is_active && isSplitScheduledOnDate(s, clock.dateIso)
      );

      if (scheduledSplits.length > 0) {
        const primarySplit = scheduledSplits[0];
        const title = formatSplitReminderTitle(primarySplit.name);
        const body = buildSplitCoachReminderBody({
          split: primarySplit,
          splitExercises: input.splitExercises,
          exercises: input.exercises,
          historyByExercise: input.historyByExercise,
          userPrefs: input.userPrefs,
          dateIso: clock.dateIso,
        });
        due.push({
          type: 'split_reminder',
          eventKey: `split:${clock.dateIso}`,
          payload: {
            title,
            body,
            url: '/workout',
            tag: 'coach-split-reminder',
            type: 'split_reminder',
            icon: NOTIFICATION_ICON_URL,
            badge: NOTIFICATION_BADGE_URL,
            renotify: false,
          },
        });
      } else if (np.split_include_rest_days) {
        due.push({
          type: 'split_reminder',
          eventKey: `split:${clock.dateIso}`,
          payload: {
            title: 'Rest Day',
            body: 'No workout scheduled.',
            url: '/',
            tag: 'coach-split-reminder',
            type: 'split_reminder',
            icon: NOTIFICATION_ICON_URL,
            badge: NOTIFICATION_BADGE_URL,
            renotify: false,
          },
        });
      }
    }
  }

  // 3. Protein target check-in (conditional on being behind threshold)
  if (np.protein_checkin_enabled) {
    const proteinMinutes = parseHHMMToMinutes(np.protein_checkin_time);
    if (
      proteinMinutes !== null &&
      isTimeWindowHit(clock.minutesSinceMidnight, proteinMinutes, windowMinutes)
    ) {
      const targetProtein = Math.max(0, Math.round(effectiveTargets.protein_g));
      const loggedProtein = Math.round(todayTotals.protein_g);
      const pct = targetProtein > 0 ? (loggedProtein / targetProtein) * 100 : 100;

      if (targetProtein > 0 && pct < np.protein_checkin_min_percent) {
        const remainingG = Math.max(1, targetProtein - loggedProtein);
        due.push({
          type: 'protein_checkin',
          eventKey: `protein:${clock.dateIso}`,
          payload: {
            title: 'Protein Check-In',
            body: `${remainingG}g left (${loggedProtein}/${targetProtein}g).`,
            url: '/nutrition',
            tag: 'coach-protein-checkin',
            type: 'protein_checkin',
            icon: NOTIFICATION_ICON_URL,
            badge: NOTIFICATION_BADGE_URL,
            renotify: false,
          },
        });
      }
    }
  }

  // 4. End-of-day logging nudge (conditional on nothing or low kcal logged)
  if (np.eod_nudge_enabled) {
    const eodMinutes = parseHHMMToMinutes(np.eod_nudge_time);
    if (
      eodMinutes !== null &&
      isTimeWindowHit(clock.minutesSinceMidnight, eodMinutes, windowMinutes)
    ) {
      const targetKcal = Math.max(0, Math.round(effectiveTargets.kcal));
      const loggedKcal = Math.round(todayTotals.energy_kcal);
      const pct = targetKcal > 0 ? (loggedKcal / targetKcal) * 100 : 100;

      if (todayLogs.length === 0 || (targetKcal > 0 && pct < np.eod_nudge_min_kcal_percent)) {
        const body =
          todayLogs.length === 0
            ? 'Nothing logged today.'
            : `${loggedKcal}/${targetKcal} kcal logged.`;
        due.push({
          type: 'eod_nudge',
          eventKey: `eod:${clock.dateIso}`,
          payload: {
            title: 'Log Check',
            body,
            url: '/nutrition',
            tag: 'coach-eod-nudge',
            type: 'eod_nudge',
            icon: NOTIFICATION_ICON_URL,
            badge: NOTIFICATION_BADGE_URL,
            renotify: false,
          },
        });
      }
    }
  }

  // 5. Active phase review (ONLY when a nutrition phase is currently active)
  if (
    np.phase_review_enabled &&
    input.activePhase &&
    input.activePhase.status === 'active'
  ) {
    const phaseMinutes = parseHHMMToMinutes(np.phase_review_time);
    if (
      phaseMinutes !== null &&
      clock.weekday === np.phase_review_weekday &&
      isTimeWindowHit(clock.minutesSinceMidnight, phaseMinutes, windowMinutes)
    ) {
      const elapsedDays = Math.max(0, diffDaysIso(input.activePhase.start_date, clock.dateIso));
      const weekIndex = Math.floor(elapsedDays / 7);
      const cadenceMatch =
        np.phase_review_cadence === 'weekly' || weekIndex % 2 === 0;

      if (cadenceMatch) {
        const progress = computePhaseProgress(input.activePhase, clock.dateIso);
        const body = buildSuccinctPhaseAdvice(
          input.activePhase,
          progress,
          effectiveTargets
        );
        due.push({
          type: 'phase_review',
          eventKey: `phase:${input.activePhase.id}:${clock.dateIso}`,
          payload: {
            title: input.activePhase.name || 'Phase Review',
            body,
            url: '/nutrition',
            tag: 'coach-phase-review',
            type: 'phase_review',
            icon: NOTIFICATION_ICON_URL,
            badge: NOTIFICATION_BADGE_URL,
            renotify: false,
          },
        });
      }
    }
  }

  // 6. Hydration nudges (custom interval within active window + optional daily target)
  if (np.hydration_enabled) {
    const startMin = parseHHMMToMinutes(np.hydration_window_start);
    const endMin = parseHHMMToMinutes(np.hydration_window_end);
    const interval = Math.max(30, Math.round(np.hydration_interval_minutes || 120));

    if (
      startMin !== null &&
      endMin !== null &&
      endMin > startMin &&
      clock.minutesSinceMidnight >= startMin &&
      clock.minutesSinceMidnight <= endMin + windowMinutes
    ) {
      const slotIdx = Math.floor((clock.minutesSinceMidnight - startMin) / interval);
      const slotMinutes = startMin + slotIdx * interval;

      if (
        slotIdx >= 0 &&
        slotMinutes <= endMin &&
        isTimeWindowHit(
          clock.minutesSinceMidnight,
          slotMinutes,
          Math.min(windowMinutes, interval)
        )
      ) {
        const eventKey = `hydration:${clock.dateIso}:m${slotMinutes}`;
        const body = pickHydrationMessage(eventKey, np.hydration_daily_target_ml);
        due.push({
          type: 'hydration',
          eventKey,
          ttlSeconds: computePushTtlSeconds('hydration', interval),
          payload: {
            title: 'Hydration',
            body,
            url: '/',
            tag: 'coach-hydration',
            type: 'hydration',
            icon: NOTIFICATION_ICON_URL,
            badge: NOTIFICATION_BADGE_URL,
            renotify: true,
          },
        });
      }
    }
  }

  return due;
}
