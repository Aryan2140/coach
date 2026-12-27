'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  enqueueWorkoutOp,
  flushWorkoutQueue,
  readDeadLetterQueue,
  readWorkoutQueue,
  writeDeadLetterQueue,
  writeWorkoutQueue,
  type WorkoutSyncOp,
} from '@/lib/offlineWorkoutQueue';
import { createClient } from '@/lib/supabase/client';

export function useOfflineWorkoutSync(params: {
  userId: string;
  onHydrateSavedQueue?: (savedQueue: WorkoutSyncOp[]) => void;
}) {
  const { userId, onHydrateSavedQueue } = params;

  const [isOffline, setIsOffline] = useState(false);
  const [pendingWorkoutSyncCount, setPendingWorkoutSyncCount] = useState(0);
  const [deadLetterCount, setDeadLetterCount] = useState(0);
  const [isSyncingWorkouts, setIsSyncingWorkouts] = useState(false);
  const [workoutSyncNote, setWorkoutSyncNote] = useState<string | null>(null);

  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryAttemptRef = useRef(0);
  const scheduleRetryRef = useRef<() => void>(() => {});
  const onHydrateSavedQueueRef = useRef(onHydrateSavedQueue);

  useEffect(() => {
    onHydrateSavedQueueRef.current = onHydrateSavedQueue;
  }, [onHydrateSavedQueue]);

  const triggerWorkoutSync = useCallback(async () => {
    if (!userId || typeof window === 'undefined') return;
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }

    const queue = readWorkoutQueue(userId);
    setPendingWorkoutSyncCount(queue.length);
    setDeadLetterCount(readDeadLetterQueue(userId).length);
    if (queue.length === 0) {
      setWorkoutSyncNote(null);
      retryAttemptRef.current = 0;
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsOffline(true);
      setWorkoutSyncNote('Offline. Saved on device.');
      return;
    }

    setIsSyncingWorkouts(true);
    try {
      const supabase = createClient();
      const res = await flushWorkoutQueue(supabase, userId);
      setPendingWorkoutSyncCount(res.remainingCount);
      setDeadLetterCount(res.deadLetterCount ?? readDeadLetterQueue(userId).length);
      setIsOffline(res.offline);
      setWorkoutSyncNote(res.lastError);

      if (res.remainingCount === 0) {
        retryAttemptRef.current = 0;
        setWorkoutSyncNote(null);
      } else {
        const delays = [3000, 8000, 20000];
        const delayMs = delays[Math.min(retryAttemptRef.current, delays.length - 1)];
        retryAttemptRef.current += 1;
        retryTimerRef.current = setTimeout(() => {
          scheduleRetryRef.current();
        }, delayMs);
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message ? err.message : 'Unable to sync workouts right now.';
      console.warn('[useOfflineWorkoutSync] Sync error:', msg);
      setWorkoutSyncNote(msg);
    } finally {
      setIsSyncingWorkouts(false);
    }
  }, [userId]);

  useEffect(() => {
    scheduleRetryRef.current = () => {
      void triggerWorkoutSync();
    };
  }, [triggerWorkoutSync]);

  const queueWorkoutSyncOp = useCallback(
    (op: WorkoutSyncOp) => {
      if (!userId) return;
      const existing = readWorkoutQueue(userId);
      const next = enqueueWorkoutOp(existing, op);
      writeWorkoutQueue(userId, next);
      setPendingWorkoutSyncCount(next.length);
      if (next.length > 0) {
        void triggerWorkoutSync();
      } else {
        setWorkoutSyncNote(null);
      }
    },
    [triggerWorkoutSync, userId]
  );

  const retryDeadLetterOps = useCallback(async () => {
    if (!userId || typeof window === 'undefined') return;
    const deadLetters = readDeadLetterQueue(userId);
    if (deadLetters.length === 0) {
      setDeadLetterCount(0);
      return;
    }

    const existing = readWorkoutQueue(userId);
    let merged: WorkoutSyncOp[] = [];
    for (const entry of deadLetters) {
      merged = enqueueWorkoutOp(merged, entry.op);
    }
    for (const op of existing) {
      merged = enqueueWorkoutOp(merged, op);
    }

    writeDeadLetterQueue(userId, []);
    writeWorkoutQueue(userId, merged);
    setDeadLetterCount(0);
    setPendingWorkoutSyncCount(merged.length);
    retryAttemptRef.current = 0;
    await triggerWorkoutSync();
  }, [triggerWorkoutSync, userId]);

  const dismissDeadLetterOps = useCallback(() => {
    if (!userId || typeof window === 'undefined') return;
    writeDeadLetterQueue(userId, []);
    setDeadLetterCount(0);
  }, [userId]);

  useEffect(() => {
    if (!userId || typeof window === 'undefined') return;

    const bootstrapAsync = async () => {
      await Promise.resolve();
      const online = typeof navigator === 'undefined' ? true : navigator.onLine;
      setIsOffline(!online);
      setDeadLetterCount(readDeadLetterQueue(userId).length);

      const savedQueue = readWorkoutQueue(userId);
      if (savedQueue.length > 0) {
        onHydrateSavedQueueRef.current?.(savedQueue);
        setPendingWorkoutSyncCount(savedQueue.length);
        void triggerWorkoutSync();
      }
    };

    void bootstrapAsync();

    const handleOnline = () => {
      setIsOffline(false);
      retryAttemptRef.current = 0;
      void triggerWorkoutSync();
    };
    const handleOffline = () => {
      setIsOffline(true);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void triggerWorkoutSync();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, [triggerWorkoutSync, userId]);

  return {
    isOffline,
    pendingWorkoutSyncCount,
    deadLetterCount,
    isSyncingWorkouts,
    workoutSyncNote,
    queueWorkoutSyncOp,
    triggerWorkoutSync,
    retryDeadLetterOps,
    dismissDeadLetterOps,
  };
}
