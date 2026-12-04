import type { SupabaseClient } from '@supabase/supabase-js';
import type { SessionType } from '@/types/database';

export type WorkoutSyncOp =
  | {
      id: string;
      op: 'start_session';
      payload: {
        id: string;
        user_id: string;
        split_id: string | null;
        title: string;
        session_type: SessionType;
        started_at: string;
      };
    }
  | {
      id: string;
      op: 'upsert_set';
      payload: {
        id: string;
        user_id: string;
        workout_log_id: string;
        exercise_id: string;
        split_exercise_id: string | null;
        set_number: number;
        weight_kg: number;
        reps: number;
        is_estimated: boolean;
        is_warmup: boolean;
        logged_at: string;
      };
    }
  | {
      id: string;
      op: 'delete_set';
      payload: {
        id: string;
        user_id: string;
      };
    }
  | {
      id: string;
      op: 'complete_session';
      payload: {
        id: string;
        user_id: string;
        completed_at: string;
      };
    };

export interface PersistedActiveSession {
  workoutLogId: string | null;
  activeSplitId: string | null;
  sessionMode: 'regular' | 'short';
  exerciseIdx: number;
  setIdx: number;
  sessionCompleted: boolean;
  loggedSlots: Record<
    string,
    {
      setLogId: string;
      weightKg: number;
      reps: number;
      isEstimated: boolean;
    }
  >;
}

const QUEUE_KEY_PREFIX = 'coach_workout_queue_v1:';
const SESSION_KEY_PREFIX = 'coach_active_session_v1:';

export function getQueueStorageKey(userId: string): string {
  return `${QUEUE_KEY_PREFIX}${userId}`;
}

export function getSessionStorageKey(userId: string): string {
  return `${SESSION_KEY_PREFIX}${userId}`;
}

/** Pure queue compaction: collapses redundant offline edits/deletes before syncing. */
export function enqueueWorkoutOp(
  queue: WorkoutSyncOp[],
  nextOp: WorkoutSyncOp
): WorkoutSyncOp[] {
  if (nextOp.op === 'upsert_set') {
    const existingIdx = queue.findIndex(
      (item) => item.op === 'upsert_set' && item.payload.id === nextOp.payload.id
    );
    if (existingIdx !== -1) {
      const next = [...queue];
      next[existingIdx] = nextOp;
      return next;
    }
    // Re-creating/updating a deleted ID after delete should drop the old delete first
    const withoutStaleDelete = queue.filter(
      (item) => !(item.op === 'delete_set' && item.payload.id === nextOp.payload.id)
    );
    return [...withoutStaleDelete, nextOp];
  }

  if (nextOp.op === 'delete_set') {
    const hadUnsyncedUpsert = queue.some(
      (item) => item.op === 'upsert_set' && item.payload.id === nextOp.payload.id
    );
    if (hadUnsyncedUpsert) {
      // Never hit the server at all for a set created & deleted locally while offline.
      return queue.filter(
        (item) => !(item.op === 'upsert_set' && item.payload.id === nextOp.payload.id)
      );
    }
    const alreadyQueuedDelete = queue.some(
      (item) => item.op === 'delete_set' && item.payload.id === nextOp.payload.id
    );
    if (alreadyQueuedDelete) return queue;
    return [...queue, nextOp];
  }

  if (nextOp.op === 'complete_session') {
    const existingIdx = queue.findIndex(
      (item) => item.op === 'complete_session' && item.payload.id === nextOp.payload.id
    );
    if (existingIdx !== -1) {
      const next = [...queue];
      next[existingIdx] = nextOp;
      return next;
    }
    return [...queue, nextOp];
  }

  if (nextOp.op === 'start_session') {
    const existingIdx = queue.findIndex(
      (item) => item.op === 'start_session' && item.payload.id === nextOp.payload.id
    );
    if (existingIdx !== -1) {
      const next = [...queue];
      next[existingIdx] = nextOp;
      return next;
    }
  }

  return [...queue, nextOp];
}

export function readWorkoutQueue(userId: string): WorkoutSyncOp[] {
  if (typeof window === 'undefined' || !userId) return [];
  try {
    const raw = window.localStorage.getItem(getQueueStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WorkoutSyncOp[]) : [];
  } catch {
    return [];
  }
}

export function writeWorkoutQueue(userId: string, queue: WorkoutSyncOp[]): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    const key = getQueueStorageKey(userId);
    if (queue.length === 0) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(queue));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function readPersistedActiveSession(userId: string): PersistedActiveSession | null {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    const raw = window.localStorage.getItem(getSessionStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedActiveSession;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function writePersistedActiveSession(
  userId: string,
  state: PersistedActiveSession | null
): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    const key = getSessionStorageKey(userId);
    if (!state || Object.keys(state.loggedSlots).length === 0) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function isNetworkOrTransientError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
      ? String((err as { message: unknown }).message)
      : String(err ?? '');

  const lower = message.toLowerCase();
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed') ||
    lower.includes('fetch') ||
    lower.includes('timeout') ||
    lower.includes('502') ||
    lower.includes('503') ||
    lower.includes('504')
  ) {
    return true;
  }

  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status: unknown }).status)
      : NaN;
  if (Number.isFinite(status) && (status === 0 || status >= 500 || status === 429)) {
    return true;
  }

  return false;
}

const inFlightFlushes = new Map<string, Promise<FlushResult>>();

export interface FlushResult {
  syncedCount: number;
  remainingCount: number;
  offline: boolean;
  lastError: string | null;
}

export async function flushWorkoutQueue(
  supabase: SupabaseClient,
  userId: string
): Promise<FlushResult> {
  if (!userId) {
    return { syncedCount: 0, remainingCount: 0, offline: false, lastError: null };
  }

  const existingPromise = inFlightFlushes.get(userId);
  if (existingPromise) {
    return existingPromise;
  }

  const run = (async (): Promise<FlushResult> => {
    let syncedCount = 0;
    let lastError: string | null = null;

    while (true) {
      const currentQueue = readWorkoutQueue(userId);
      if (currentQueue.length === 0) {
        return { syncedCount, remainingCount: 0, offline: false, lastError };
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return {
          syncedCount,
          remainingCount: currentQueue.length,
          offline: true,
          lastError: 'Offline — saved on device until connection returns.',
        };
      }

      const op = currentQueue[0];
      try {
        if (op.op === 'start_session') {
          const { error } = await supabase
            .from('workout_logs')
            .upsert(op.payload, { onConflict: 'id' });
          if (error) throw error;
        } else if (op.op === 'upsert_set') {
          const { error } = await supabase
            .from('set_logs')
            .upsert(op.payload, { onConflict: 'id' });
          if (error) throw error;
        } else if (op.op === 'delete_set') {
          const { error } = await supabase
            .from('set_logs')
            .delete()
            .eq('id', op.payload.id)
            .eq('user_id', op.payload.user_id);
          if (error) throw error;
        } else if (op.op === 'complete_session') {
          const { error } = await supabase
            .from('workout_logs')
            .update({ completed_at: op.payload.completed_at })
            .eq('id', op.payload.id)
            .eq('user_id', op.payload.user_id);
          if (error) throw error;
        }

        // Pop from the live queue cleanly in case more ops were appended during await
        const latestQueue = readWorkoutQueue(userId);
        const remaining = latestQueue.filter((item) => item.id !== op.id);
        writeWorkoutQueue(userId, remaining);
        syncedCount += 1;
      } catch (err) {
        if (isNetworkOrTransientError(err)) {
          return {
            syncedCount,
            remainingCount: readWorkoutQueue(userId).length,
            offline: true,
            lastError: 'Pending upload — will sync automatically when online.',
          };
        }

        // Permanent validation/conflict error: drop only the failing op so queue cannot wedge.
        lastError =
          err instanceof Error
            ? err.message
            : typeof err === 'object' && err !== null && 'message' in err
            ? String((err as { message: unknown }).message)
            : 'Sync error.';
        const latestQueue = readWorkoutQueue(userId);
        writeWorkoutQueue(
          userId,
          latestQueue.filter((item) => item.id !== op.id)
        );
      }
    }
  })();

  inFlightFlushes.set(userId, run);
  try {
    return await run;
  } finally {
    inFlightFlushes.delete(userId);
  }
}
