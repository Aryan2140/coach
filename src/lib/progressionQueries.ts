import type { ExerciseSessionHistory } from '@/lib/progressionEngine';
import type { SetLog, WeightMode, WorkoutLog } from '@/types/database';

export type SetLogWithSession = SetLog & {
  workout_logs?: Pick<WorkoutLog, 'id' | 'started_at'> | null;
};

export function groupSetLogsByExercise(
  setLogs: SetLogWithSession[]
): Record<string, ExerciseSessionHistory[]> {
  const byExercise = new Map<string, Map<string, ExerciseSessionHistory>>();

  for (const row of setLogs) {
    let sessionsMap = byExercise.get(row.exercise_id);
    if (!sessionsMap) {
      sessionsMap = new Map();
      byExercise.set(row.exercise_id, sessionsMap);
    }

    const sessionId = row.workout_log_id;
    let session = sessionsMap.get(sessionId);
    if (!session) {
      session = {
        workoutLogId: sessionId,
        startedAt: row.workout_logs?.started_at ?? row.logged_at,
        sets: [],
      };
      sessionsMap.set(sessionId, session);
    }

    const weightMode: WeightMode = row.weight_mode === 'plate' ? 'plate' : 'mass';
    const plateLevel =
      row.plate_level !== undefined && row.plate_level !== null
        ? Number(row.plate_level)
        : null;

    session.sets.push({
      setLogId: row.id,
      setNumber: row.set_number,
      weightKg: Number(row.weight_kg),
      weightMode,
      plateLevel,
      reps: row.reps,
      isEstimated: row.is_estimated,
      isWarmup: row.is_warmup,
      loggedAt: row.logged_at,
      splitExerciseId: row.split_exercise_id ?? null,
    });
  }

  const out: Record<string, ExerciseSessionHistory[]> = {};
  for (const [exerciseId, sessionsMap] of byExercise.entries()) {
    out[exerciseId] = [...sessionsMap.values()].sort(
      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    );
  }
  return out;
}

/**
 * Isolates a single weight-mode lane ('mass' vs 'plate') from an exercise's
 * full session history so switching modes never mixes or overwrites history.
 * For 'plate' mode, projects `plateLevel` into `weightKg` so the progression
 * engine and pre-fill selectors operate cleanly on plate levels with step = 1.
 */
export function filterSessionsByWeightMode(
  sessions: ExerciseSessionHistory[],
  mode: WeightMode
): ExerciseSessionHistory[] {
  const out: ExerciseSessionHistory[] = [];
  for (const sess of sessions) {
    const filteredSets = sess.sets
      .filter((s) => (s.weightMode === 'plate' ? 'plate' : 'mass') === mode)
      .map((s) =>
        mode === 'plate'
          ? {
              ...s,
              weightKg:
                s.plateLevel !== undefined && s.plateLevel !== null
                  ? Number(s.plateLevel)
                  : Number(s.weightKg) || 0,
            }
          : s
      );
    if (filteredSets.length > 0) {
      out.push({
        ...sess,
        sets: filteredSets,
      });
    }
  }
  return out;
}

export interface ExercisePreFillResult {
  weightKg: number;
  reps: number;
  source: 'in_range_best' | 'most_recent' | 'empty_default';
}

/**
 * Selects the default pre-filled weight and reps when opening an exercise:
 * 1. Filters non-warmup, non-estimated historical sets within `[repMin, repMax]`
 *    for the active weight mode (`mass` or `plate`).
 * 2. Picks the highest weight/plate among those in-range sets, and the highest rep count
 *    achieved at that exact highest load (within `[repMin, repMax]`).
 * 3. Falls back to the most recent non-estimated working set if none are in range.
 * 4. Falls back to `0` (mass) or `1` (plate) and `repMin` reps when no non-estimated logs exist.
 */
export function selectBestInRangePreFill(
  sessions: ExerciseSessionHistory[],
  config: {
    repMin: number;
    repMax: number;
    weightStepKg?: number;
    weightMode?: WeightMode;
  }
): ExercisePreFillResult {
  const repMin = Math.max(1, Math.round(config.repMin));
  const repMax = Math.max(repMin, Math.round(config.repMax));
  const mode: WeightMode = config.weightMode === 'plate' ? 'plate' : 'mass';

  const modeSessions = filterSessionsByWeightMode(sessions, mode);
  const sortedSessions = [...modeSessions].sort(
    (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
  );

  let bestWeight = -1;
  let bestRepsAtWeight = -1;
  let mostRecentSet: { weightKg: number; reps: number } | null = null;

  for (const session of sortedSessions) {
    const cleanSets = [...session.sets]
      .filter((s) => !s.isWarmup && !s.isEstimated)
      .sort((a, b) => b.setNumber - a.setNumber);

    for (const s of cleanSets) {
      const w = Number(s.weightKg);
      const r = Math.round(Number(s.reps));
      if (!Number.isFinite(w) || !Number.isFinite(r) || r <= 0) continue;

      if (!mostRecentSet) {
        mostRecentSet = { weightKg: w, reps: r };
      }

      if (r >= repMin && r <= repMax) {
        if (w > bestWeight + 0.0005) {
          bestWeight = w;
          bestRepsAtWeight = r;
        } else if (Math.abs(w - bestWeight) <= 0.0005 && r > bestRepsAtWeight) {
          bestRepsAtWeight = r;
        }
      }
    }
  }

  if (bestWeight >= 0 && bestRepsAtWeight > 0) {
    return {
      weightKg: bestWeight,
      reps: bestRepsAtWeight,
      source: 'in_range_best',
    };
  }

  if (mostRecentSet) {
    return {
      weightKg: mostRecentSet.weightKg,
      reps: mostRecentSet.reps,
      source: 'most_recent',
    };
  }

  return {
    weightKg: mode === 'plate' ? 1 : 0,
    reps: repMin,
    source: 'empty_default',
  };
}

