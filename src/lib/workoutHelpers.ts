import { kgToLbs } from './units';
import type { Exercise, Split, SplitExercise } from '../types/database';

export interface ExerciseGoalAccent {
  bg: string;
  fg: string;
  border: string;
}

const GOAL_ACCENT_SLOTS: ExerciseGoalAccent[] = [
  { bg: 'var(--goal-0-bg)', fg: 'var(--goal-0-fg)', border: 'var(--goal-0-border)' },
  { bg: 'var(--goal-1-bg)', fg: 'var(--goal-1-fg)', border: 'var(--goal-1-border)' },
  { bg: 'var(--goal-2-bg)', fg: 'var(--goal-2-fg)', border: 'var(--goal-2-border)' },
  { bg: 'var(--goal-3-bg)', fg: 'var(--goal-3-fg)', border: 'var(--goal-3-border)' },
  { bg: 'var(--goal-4-bg)', fg: 'var(--goal-4-fg)', border: 'var(--goal-4-border)' },
];

export function getExerciseGoalAccent(index: number): ExerciseGoalAccent {
  const safeIdx = Number.isFinite(index) ? Math.trunc(index) : 0;
  const wrapped = ((safeIdx % GOAL_ACCENT_SLOTS.length) + GOAL_ACCENT_SLOTS.length) % GOAL_ACCENT_SLOTS.length;
  return GOAL_ACCENT_SLOTS[wrapped];
}

export function getTargetSetsForSplitExercise(
  se: Pick<SplitExercise, 'target_sets' | 'short_target_sets'>,
  sessionMode: 'regular' | 'short',
  shortEnabled = false
): number {
  if (sessionMode === 'short' && shortEnabled) {
    return se.short_target_sets ?? Math.max(1, se.target_sets - 1);
  }
  return se.target_sets;
}

export function getActiveSplitQueue(
  split: Pick<Split, 'id' | 'short_enabled'> | null,
  splitExercises: SplitExercise[],
  sessionMode: 'regular' | 'short'
): SplitExercise[] {
  if (!split) return [];
  return splitExercises
    .filter((se) => se.split_id === split.id && se.is_active)
    .sort((a, b) => a.sort_order - b.sort_order)
    .filter((se) => (sessionMode === 'short' && split.short_enabled ? se.include_in_short : true));
}

export function filterExercises(
  exercises: Exercise[],
  query: string,
  limit = 60
): Exercise[] {
  const q = query.trim().toLowerCase();
  if (!q) return exercises.slice(0, limit);
  return exercises
    .filter(
      (ex) =>
        ex.name.toLowerCase().includes(q) ||
        ex.primary_muscle.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q)
    )
    .slice(0, limit);
}

export function displayWeightStep(
  weightStepKg: number,
  primaryMassUnit: 'kg' | 'lbs'
): number {
  if (primaryMassUnit === 'lbs') {
    return Number(kgToLbs(weightStepKg).toFixed(1));
  }
  return Number(weightStepKg.toFixed(2));
}

/** Converts an ISO timestamp into the user's local YYYY-MM-DD date string. */
export function toLocalIsoDate(isoTimestamp: string): string {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) {
    return isoTimestamp.slice(0, 10);
  }
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Determines which 0-based set index to land on when switching to or advancing
 * into a split exercise so completed sets are never lost/reset to Set 1.
 *
 * - Finds the first unlogged set index after any already-logged sets.
 * - If all sets are logged, lands on the last set (`totalSets - 1`) or the
 *   user's remembered cursor if valid.
 * - If no sets are logged yet, honors a valid remembered cursor (if any) or 0.
 */
export function getResumeSetIndex(
  splitExerciseId: string,
  totalSets: number,
  loggedSlots: Record<string, unknown>,
  rememberedCursorIdx?: number
): number {
  const safeTotal = Math.max(1, totalSets);
  let highestLoggedIdx = -1;
  let firstUnloggedIdx = -1;

  for (let i = 0; i < safeTotal; i++) {
    const isLogged = Boolean(loggedSlots[`${splitExerciseId}:${i}`]);
    if (isLogged) {
      highestLoggedIdx = i;
    } else if (firstUnloggedIdx === -1) {
      firstUnloggedIdx = i;
    }
  }

  // If the user logged sets sequentially (e.g. set 1 and 2 of 3), resume on set 3 (index 2).
  if (highestLoggedIdx >= 0) {
    if (firstUnloggedIdx !== -1 && firstUnloggedIdx > highestLoggedIdx) {
      return firstUnloggedIdx;
    }
    if (highestLoggedIdx + 1 < safeTotal) {
      return highestLoggedIdx + 1;
    }
    if (firstUnloggedIdx !== -1) {
      return firstUnloggedIdx;
    }
    // All target sets logged — keep user on their last visited set or the final set.
    if (
      typeof rememberedCursorIdx === 'number' &&
      rememberedCursorIdx >= 0 &&
      rememberedCursorIdx < safeTotal
    ) {
      return rememberedCursorIdx;
    }
    return safeTotal - 1;
  }

  if (
    typeof rememberedCursorIdx === 'number' &&
    rememberedCursorIdx >= 0 &&
    rememberedCursorIdx < safeTotal
  ) {
    return rememberedCursorIdx;
  }

  return 0;
}

export interface TodayHistorySessionLike {
  workoutLogId: string;
  startedAt: string;
  sets: Array<{
    setLogId?: string;
    setNumber: number;
    weightKg: number;
    weightMode?: 'mass' | 'plate';
    plateLevel?: number | null;
    reps: number;
    isEstimated: boolean;
    isWarmup?: boolean;
    loggedAt?: string;
    splitExerciseId?: string | null;
  }>;
}

/**
 * Checks whether a workout session belongs to the active workout or today's local date.
 */
export function isSessionFromTodayOrActive(
  session: { workoutLogId: string; startedAt: string; sets: Array<{ loggedAt?: string }> },
  todayIso: string,
  activeWorkoutLogId: string | null
): boolean {
  if (activeWorkoutLogId && session.workoutLogId === activeWorkoutLogId) {
    return true;
  }
  if (toLocalIsoDate(session.startedAt) === todayIso) {
    return true;
  }
  return session.sets.some((s) => s.loggedAt && toLocalIsoDate(s.loggedAt) === todayIso);
}

/**
 * Hydrates logged slot records for the active split queue from today's history
 * so set progress survives page reloads, tab switches, or split toggles.
 */
export function hydrateTodaySplitLoggedSlots(
  activeQueue: SplitExercise[],
  historyByExercise: Record<string, TodayHistorySessionLike[]>,
  todayIso: string,
  activeWorkoutLogId: string | null
): Record<
  string,
  {
    setLogId: string;
    weightKg: number;
    weightMode?: 'mass' | 'plate';
    plateLevel?: number | null;
    reps: number;
    isEstimated: boolean;
    loggedAt?: string;
  }
> {
  const slots: Record<
    string,
    {
      setLogId: string;
      weightKg: number;
      weightMode?: 'mass' | 'plate';
      plateLevel?: number | null;
      reps: number;
      isEstimated: boolean;
      loggedAt?: string;
    }
  > = {};

  for (const se of activeQueue) {
    const sessions = historyByExercise[se.exercise_id] ?? [];
    for (const sess of sessions) {
      if (!isSessionFromTodayOrActive(sess, todayIso, activeWorkoutLogId)) continue;
      for (const s of sess.sets) {
        if (!s.setLogId || s.isWarmup) continue;
        // Match sets logged for this split exercise, or legacy/same-day sets for this exercise
        // when splitExerciseId matches (or is null only if no other split row owns it).
        if (s.splitExerciseId && s.splitExerciseId !== se.id) continue;
        if (s.splitExerciseId === null) continue;
        const setIndex = Math.max(0, (Number(s.setNumber) || 1) - 1);
        const key = `${se.id}:${setIndex}`;
        if (!slots[key]) {
          const mode = s.weightMode === 'plate' ? 'plate' : 'mass';
          const plateVal =
            s.plateLevel !== undefined && s.plateLevel !== null
              ? Number(s.plateLevel)
              : null;
          slots[key] = {
            setLogId: s.setLogId,
            weightKg: mode === 'plate' ? (plateVal ?? Number(s.weightKg)) : Number(s.weightKg),
            weightMode: mode,
            plateLevel: plateVal,
            reps: s.reps,
            isEstimated: s.isEstimated,
            loggedAt: s.loggedAt ?? sess.startedAt,
          };
        }
      }
    }
  }

  return slots;
}

export type ExerciseListStatus = 'idle' | 'completed' | 'partial' | 'missed';

export interface ExerciseListItem {
  key: string;
  kind: 'split' | 'unscheduled';
  exerciseId: string;
  exerciseName: string;
  splitExerciseId?: string;
  splitQueueIdx?: number;
  completedSets: number;
  targetSets: number | null; // null represents infinity (∞) for unscheduled exercises
  status: ExerciseListStatus;
  firstLoggedAtMs: number | null;
}

/**
 * Builds the minimal Exercise List for today:
 * - Lists every exercise in the active split in order.
 * - Inserts any unscheduled exercises logged today at the exact point in the split
 *   where they were recorded (right after the latest split exercise logged before them).
 * - If zero sets have been logged today across split & unscheduled exercises, marks every
 *   exercise `'idle'` (greyed out).
 * - Otherwise marks each exercise `'completed'`, `'partial'`, or `'missed'`.
 */
export function buildExerciseListItems({
  activeQueue,
  activeSplitShortEnabled,
  sessionMode,
  exercisesById,
  loggedSlots,
  historyByExercise,
  todayIso,
  activeWorkoutLogId,
}: {
  activeQueue: SplitExercise[];
  activeSplitShortEnabled?: boolean;
  sessionMode: 'regular' | 'short';
  exercisesById: Map<string, Pick<Exercise, 'id' | 'name'>>;
  loggedSlots: Record<string, { setLogId: string; loggedAt?: string }>;
  historyByExercise: Record<string, TodayHistorySessionLike[]>;
  todayIso: string;
  activeWorkoutLogId: string | null;
}): ExerciseListItem[] {
  const splitRowIds = new Set(activeQueue.map((se) => se.id));
  const setTimestampById = new Map<string, number>();

  for (const sessions of Object.values(historyByExercise)) {
    for (const sess of sessions) {
      if (!isSessionFromTodayOrActive(sess, todayIso, activeWorkoutLogId)) continue;
      for (const s of sess.sets) {
        if (!s.setLogId) continue;
        const ts = new Date(s.loggedAt ?? sess.startedAt).getTime();
        if (Number.isFinite(ts)) {
          setTimestampById.set(s.setLogId, ts);
        }
      }
    }
  }

  // 1. Collect split items with their completion counts and earliest logged timestamp today.
  const splitItems = activeQueue.map((se, idx) => {
    const targetSets = getTargetSetsForSplitExercise(
      se,
      sessionMode,
      activeSplitShortEnabled
    );

    const countedSetIds = new Set<string>();
    let earliestMs: number | null = null;

    // Count from active in-memory loggedSlots
    for (let sIdx = 0; sIdx < targetSets; sIdx++) {
      const slot = loggedSlots[`${se.id}:${sIdx}`];
      if (slot?.setLogId) {
        countedSetIds.add(slot.setLogId);
        const ts =
          (slot.loggedAt ? new Date(slot.loggedAt).getTime() : NaN) ||
          setTimestampById.get(slot.setLogId) ||
          NaN;
        if (Number.isFinite(ts) && (earliestMs === null || ts < earliestMs)) {
          earliestMs = ts;
        }
      }
    }

    // Also include any sets in today's history bound to this split_exercise_id
    const sessions = historyByExercise[se.exercise_id] ?? [];
    for (const sess of sessions) {
      if (!isSessionFromTodayOrActive(sess, todayIso, activeWorkoutLogId)) continue;
      for (const s of sess.sets) {
        if (!s.setLogId || s.isWarmup) continue;
        if (s.splitExerciseId === se.id) {
          countedSetIds.add(s.setLogId);
          const ts = new Date(s.loggedAt ?? sess.startedAt).getTime();
          if (Number.isFinite(ts) && (earliestMs === null || ts < earliestMs)) {
            earliestMs = ts;
          }
        }
      }
    }

    return {
      key: `split:${se.id}`,
      kind: 'split' as const,
      exerciseId: se.exercise_id,
      exerciseName: exercisesById.get(se.exercise_id)?.name ?? 'Exercise',
      splitExerciseId: se.id,
      splitQueueIdx: idx,
      completedSets: countedSetIds.size,
      targetSets,
      firstLoggedAtMs: earliestMs,
    };
  });

  // 2. Collect unscheduled exercises logged today (split_exercise_id === null or not in activeQueue).
  const unscheduledMap = new Map<
    string,
    { exerciseId: string; setIds: Set<string>; firstLoggedAtMs: number }
  >();

  for (const [exerciseId, sessions] of Object.entries(historyByExercise)) {
    for (const sess of sessions) {
      if (!isSessionFromTodayOrActive(sess, todayIso, activeWorkoutLogId)) continue;
      for (const s of sess.sets) {
        if (!s.setLogId || s.isWarmup) continue;
        if (s.splitExerciseId && splitRowIds.has(s.splitExerciseId)) continue;

        const ts = new Date(s.loggedAt ?? sess.startedAt).getTime();
        const safeTs = Number.isFinite(ts) ? ts : Date.now();
        const existing = unscheduledMap.get(exerciseId);
        if (existing) {
          existing.setIds.add(s.setLogId);
          if (safeTs < existing.firstLoggedAtMs) {
            existing.firstLoggedAtMs = safeTs;
          }
        } else {
          unscheduledMap.set(exerciseId, {
            exerciseId,
            setIds: new Set([s.setLogId]),
            firstLoggedAtMs: safeTs,
          });
        }
      }
    }
  }

  const unscheduledItems = Array.from(unscheduledMap.values())
    .sort((a, b) => a.firstLoggedAtMs - b.firstLoggedAtMs)
    .map((entry) => ({
      key: `unscheduled:${entry.exerciseId}`,
      kind: 'unscheduled' as const,
      exerciseId: entry.exerciseId,
      exerciseName: exercisesById.get(entry.exerciseId)?.name ?? 'Exercise',
      completedSets: entry.setIds.size,
      targetSets: null,
      firstLoggedAtMs: entry.firstLoggedAtMs,
    }));

  // Determine whether ANY exercise has been logged today
  const anyLoggedToday =
    splitItems.some((item) => item.completedSets > 0) || unscheduledItems.length > 0;

  // 3. Interleave unscheduled exercises right after the last split exercise logged before them.
  const bucketsAfterSplitIndex = new Map<number, typeof unscheduledItems>();
  for (const u of unscheduledItems) {
    let anchorSplitIdx = -1;
    for (let i = 0; i < splitItems.length; i++) {
      const sTs = splitItems[i].firstLoggedAtMs;
      if (sTs !== null && u.firstLoggedAtMs !== null && sTs <= u.firstLoggedAtMs) {
        anchorSplitIdx = i;
      }
    }
    const bucket = bucketsAfterSplitIndex.get(anchorSplitIdx) ?? [];
    bucket.push(u);
    bucketsAfterSplitIndex.set(anchorSplitIdx, bucket);
  }

  const ordered: Array<Omit<ExerciseListItem, 'status'>> = [];

  // Unscheduled exercises recorded before any split exercise
  const beforeAll = bucketsAfterSplitIndex.get(-1);
  if (beforeAll) {
    ordered.push(...beforeAll);
  }

  for (let i = 0; i < splitItems.length; i++) {
    ordered.push(splitItems[i]);
    const afterThis = bucketsAfterSplitIndex.get(i);
    if (afterThis) {
      ordered.push(...afterThis);
    }
  }

  return ordered.map((item): ExerciseListItem => {
    if (!anyLoggedToday) {
      return { ...item, status: 'idle' };
    }
    if (item.kind === 'unscheduled') {
      return {
        ...item,
        status: item.completedSets > 0 ? 'completed' : 'missed',
      };
    }
    const target = item.targetSets ?? 1;
    if (item.completedSets >= target) {
      return { ...item, status: 'completed' };
    }
    if (item.completedSets > 0) {
      return { ...item, status: 'partial' };
    }
    return { ...item, status: 'missed' };
  });
}

/* ------------------------------------------------------------------ */
/* Remembered defaults for unscheduled / switched exercises            */
/* ------------------------------------------------------------------ */

export interface RememberedExerciseDefaults {
  weightKg?: number;
  reps?: number;
  restSeconds?: number;
  weightStepKg?: number;
  repMin?: number;
  repMax?: number;
  updatedAt: string;
}

const REMEMBERED_EXERCISES_KEY_PREFIX = 'coach_exercise_defaults_v1:';

export function readRememberedExerciseDefaults(
  userId: string
): Record<string, RememberedExerciseDefaults> {
  if (typeof window === 'undefined' || !userId) return {};
  try {
    const raw = window.localStorage.getItem(`${REMEMBERED_EXERCISES_KEY_PREFIX}${userId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, RememberedExerciseDefaults>)
      : {};
  } catch {
    return {};
  }
}

export function getRememberedExerciseDefault(
  userId: string,
  exerciseId: string
): RememberedExerciseDefaults | null {
  if (!userId || !exerciseId) return null;
  const all = readRememberedExerciseDefaults(userId);
  return all[exerciseId] ?? null;
}

export function saveRememberedExerciseDefault(
  userId: string,
  exerciseId: string,
  patch: Partial<Omit<RememberedExerciseDefaults, 'updatedAt'>>
): void {
  if (typeof window === 'undefined' || !userId || !exerciseId) return;
  try {
    const all = readRememberedExerciseDefaults(userId);
    const prev = all[exerciseId];
    const next: RememberedExerciseDefaults = {
      ...prev,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    all[exerciseId] = next;
    window.localStorage.setItem(
      `${REMEMBERED_EXERCISES_KEY_PREFIX}${userId}`,
      JSON.stringify(all)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export interface ProgressionHighlightState {
  isWeightUpgraded: boolean;
  isRepsUpgraded: boolean;
}

/**
 * Determines whether the current weight and/or reps pickers should be highlighted
 * because the progression engine bumped the ideal target above the last clean session.
 */
export function getSetProgressionHighlight({
  targetWeightKg,
  previousWeightKg,
  targetReps,
  previousReps,
  currentWeightKg,
  currentReps,
  isAlreadyLogged,
  isTargetedSet = true,
}: {
  targetWeightKg: number | null;
  previousWeightKg: number | null;
  targetReps: number;
  previousReps: number;
  currentWeightKg: number;
  currentReps: number;
  isAlreadyLogged: boolean;
  isTargetedSet?: boolean;
}): ProgressionHighlightState {
  if (isAlreadyLogged || !isTargetedSet) {
    return { isWeightUpgraded: false, isRepsUpgraded: false };
  }

  const isWeightUpgraded =
    targetWeightKg !== null &&
    previousWeightKg !== null &&
    targetWeightKg > previousWeightKg + 0.001 &&
    Math.abs(currentWeightKg - targetWeightKg) <= 0.01;

  const isRepsUpgraded =
    previousReps > 0 &&
    targetReps > previousReps &&
    Math.round(currentReps) === Math.round(targetReps);

  return { isWeightUpgraded, isRepsUpgraded };
}


