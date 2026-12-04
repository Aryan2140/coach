import type { ExerciseSessionHistory } from '@/lib/progressionEngine';
import type { SetLog, WorkoutLog } from '@/types/database';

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

    session.sets.push({
      setLogId: row.id,
      setNumber: row.set_number,
      weightKg: Number(row.weight_kg),
      reps: row.reps,
      isEstimated: row.is_estimated,
      isWarmup: row.is_warmup,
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
