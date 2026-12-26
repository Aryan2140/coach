import type { SupabaseClient } from '@supabase/supabase-js';
import type { SessionType, WeightMode } from '@/types/database';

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
        weight_mode?: WeightMode;
        plate_level?: number | null;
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
  switchedExerciseId?: string | null;
  switchedSetIdx?: number;
  exerciseSetCursors?: Record<string, number>;
  loggedSlots: Record<
    string,
    {
      setLogId: string;
      weightKg: number;
      weightMode?: WeightMode;
      plateLevel?: number | null;
      reps: number;
      isEstimated: boolean;
      loggedAt?: string;
    }
  >;
}

export interface DeadLetterWorkoutOp {
  op: WorkoutSyncOp;
  error: string;
  failedAt: string;
}

const QUEUE_KEY_PREFIX = 'coach_workout_queue_v1:';
const DEAD_LETTER_KEY_PREFIX = 'coach_workout_dead_letter_v1:';
const SESSION_KEY_PREFIX = 'coach_active_session_v1:';
export const MAX_QUEUE_OPS = 250;
export const MAX_DEAD_LETTER_OPS = 100;

const VALID_OPS = new Set<WorkoutSyncOp['op']>([
  'start_session',
  'upsert_set',
  'delete_set',
  'complete_session',
]);

function isValidOpForUser(item: unknown, userId: string): item is WorkoutSyncOp {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  const candidate = item as {
    id?: unknown;
    op?: unknown;
    payload?: { user_id?: unknown; id?: unknown };
  };
  if (typeof candidate.id !== 'string' || !candidate.id) return false;
  if (typeof candidate.op !== 'string' || !VALID_OPS.has(candidate.op as WorkoutSyncOp['op'])) {
    return false;
  }
  if (!candidate.payload || typeof candidate.payload !== 'object') return false;
  return candidate.payload.user_id === userId && typeof candidate.payload.id === 'string';
}

export function getQueueStorageKey(userId: string): string {
  return `${QUEUE_KEY_PREFIX}${userId}`;
}

export function getDeadLetterStorageKey(userId: string): string {
  return `${DEAD_LETTER_KEY_PREFIX}${userId}`;
}

export function getSessionStorageKey(userId: string): string {
  return `${SESSION_KEY_PREFIX}${userId}`;
}

/**
 * Bounds the queue to `maxOps` while preserving any older `start_session` ops
 * referenced by retained `upsert_set` or `complete_session` ops.
 */
export function truncateWorkoutQueue(
  queue: WorkoutSyncOp[],
  maxOps: number = MAX_QUEUE_OPS
): WorkoutSyncOp[] {
  const safeMax = Math.max(1, Math.floor(maxOps));
  if (queue.length <= safeMax) return queue;

  const tailStart = queue.length - safeMax;
  const tail = queue.slice(tailStart);

  const referencedLogIds = new Set<string>();
  for (const item of tail) {
    if (item.op === 'upsert_set') {
      referencedLogIds.add(item.payload.workout_log_id);
    } else if (item.op === 'complete_session') {
      referencedLogIds.add(item.payload.id);
    }
  }

  const requiredStartIndices: number[] = [];
  for (let i = 0; i < tailStart; i++) {
    const item = queue[i];
    if (item.op === 'start_session' && referencedLogIds.has(item.payload.id)) {
      requiredStartIndices.push(i);
    }
  }

  if (requiredStartIndices.length === 0) {
    console.warn(
      `[offlineWorkoutQueue] Queue exceeded ${safeMax} ops; dropping ${tailStart} oldest ops.`
    );
    return tail;
  }

  const keptStarts = requiredStartIndices.slice(-safeMax);
  const remainingSlots = Math.max(0, safeMax - keptStarts.length);
  const keptTail = remainingSlots > 0 ? tail.slice(-remainingSlots) : [];

  console.warn(
    `[offlineWorkoutQueue] Queue exceeded ${safeMax} ops; preserved ${keptStarts.length} start_session op(s) and dropped ${queue.length - keptStarts.length - keptTail.length} oldest op(s).`
  );

  return [...keptStarts.map((idx) => queue[idx]), ...keptTail];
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
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is WorkoutSyncOp => isValidOpForUser(item, userId));
  } catch {
    return [];
  }
}

export function writeWorkoutQueue(userId: string, queue: WorkoutSyncOp[]): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    const key = getQueueStorageKey(userId);
    const validForUser = truncateWorkoutQueue(
      queue.filter((item) => isValidOpForUser(item, userId)),
      MAX_QUEUE_OPS
    );
    if (validForUser.length === 0) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(validForUser));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function readDeadLetterQueue(userId: string): DeadLetterWorkoutOp[] {
  if (typeof window === 'undefined' || !userId) return [];
  try {
    const raw = window.localStorage.getItem(getDeadLetterStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is DeadLetterWorkoutOp => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
      const entry = item as Partial<DeadLetterWorkoutOp>;
      return (
        isValidOpForUser(entry.op, userId) &&
        typeof entry.error === 'string' &&
        typeof entry.failedAt === 'string'
      );
    });
  } catch {
    return [];
  }
}

export function writeDeadLetterQueue(
  userId: string,
  entries: DeadLetterWorkoutOp[]
): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    const key = getDeadLetterStorageKey(userId);
    const valid = entries
      .filter((entry) => isValidOpForUser(entry?.op, userId))
      .slice(-MAX_DEAD_LETTER_OPS);
    if (valid.length === 0) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(valid));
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

export function clearWorkoutStorageForUser(userId: string): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.removeItem(getQueueStorageKey(userId));
    window.localStorage.removeItem(getDeadLetterStorageKey(userId));
    window.localStorage.removeItem(getSessionStorageKey(userId));
  } catch {
    // Ignore storage quota errors
  }
}

export function purgeAllOfflineWorkoutStorage(userId?: string): void {
  if (typeof window === 'undefined') return;
  if (userId) {
    clearWorkoutStorageForUser(userId);
  }
  try {
    const storage = window.localStorage;
    if (typeof storage.length === 'number' && typeof storage.key === 'function') {
      const keysToRemove: string[] = [];
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (
          key &&
          (key.startsWith(QUEUE_KEY_PREFIX) ||
            key.startsWith(DEAD_LETTER_KEY_PREFIX) ||
            key.startsWith(SESSION_KEY_PREFIX))
        ) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        storage.removeItem(key);
      }
    }
  } catch {
    // Ignore storage access errors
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

export function isAuthError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const status = 'status' in err ? Number((err as { status: unknown }).status) : NaN;
  if (status === 401) return true;

  const code =
    'code' in err ? String((err as { code: unknown }).code ?? '').toUpperCase() : '';
  if (code === 'PGRST301' || code === 'PGRST302' || code === '401') return true;

  const message =
    err instanceof Error
      ? err.message
      : 'message' in err
      ? String((err as { message: unknown }).message ?? '')
      : '';
  const lower = message.toLowerCase();
  return (
    lower.includes('jwt expired') ||
    lower.includes('invalid jwt') ||
    lower.includes('not authenticated') ||
    lower.includes('unauthorized') ||
    lower.includes('auth session missing')
  );
}

const inFlightFlushes = new Map<string, Promise<FlushResult>>();

export interface FlushResult {
  syncedCount: number;
  remainingCount: number;
  deadLetterCount?: number;
  offline: boolean;
  lastError: string | null;
}

export async function flushWorkoutQueue(
  supabase: SupabaseClient,
  userId: string
): Promise<FlushResult> {
  if (!userId) {
    return { syncedCount: 0, remainingCount: 0, deadLetterCount: 0, offline: false, lastError: null };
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
        return {
          syncedCount,
          remainingCount: 0,
          deadLetterCount: readDeadLetterQueue(userId).length,
          offline: false,
          lastError,
        };
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return {
          syncedCount,
          remainingCount: currentQueue.length,
          deadLetterCount: readDeadLetterQueue(userId).length,
          offline: true,
          lastError: 'Offline. Saved on device until connection returns.',
        };
      }

      const op = currentQueue[0];
      if (op.payload.user_id !== userId) {
        const latestQueue = readWorkoutQueue(userId);
        writeWorkoutQueue(
          userId,
          latestQueue.filter((item) => item.id !== op.id)
        );
        continue;
      }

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

        const latestQueue = readWorkoutQueue(userId);
        const remaining = latestQueue.filter((item) => item.id !== op.id);
        writeWorkoutQueue(userId, remaining);
        syncedCount += 1;
      } catch (err) {
        if (isNetworkOrTransientError(err)) {
          return {
            syncedCount,
            remainingCount: readWorkoutQueue(userId).length,
            deadLetterCount: readDeadLetterQueue(userId).length,
            offline: true,
            lastError: 'Pending upload. Syncs automatically when online.',
          };
        }

        if (isAuthError(err)) {
          return {
            syncedCount,
            remainingCount: readWorkoutQueue(userId).length,
            deadLetterCount: readDeadLetterQueue(userId).length,
            offline: false,
            lastError: 'Session expired. Sign in again to finish syncing your workout.',
          };
        }

        lastError =
          err instanceof Error
            ? err.message
            : typeof err === 'object' && err !== null && 'message' in err
            ? String((err as { message: unknown }).message)
            : 'Sync error.';

        // Preserve permanently failed ops in dead-letter storage instead of discarding them.
        const deadLetters = readDeadLetterQueue(userId);
        writeDeadLetterQueue(userId, [
          ...deadLetters,
          { op, error: lastError, failedAt: new Date().toISOString() },
        ]);
        console.warn('[offlineWorkoutQueue] Moved failed op to dead-letter queue:', op.op, op.id, lastError);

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
