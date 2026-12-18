'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  readStaticExercisesCache,
  updateCachedAppDataSnapshot,
  writeStaticExercisesCache,
} from '@/lib/appDataCache';
import { fetchExtendedHistory } from '@/lib/appSessionLoader';
import { createClient } from '@/lib/supabase/client';
import type { AppDataSnapshot } from '@/lib/appDataTypes';
import type { ExerciseSessionHistory } from '@/lib/progressionEngine';
import {
  enqueueWorkoutOp,
  flushWorkoutQueue,
  readPersistedActiveSession,
  readWorkoutQueue,
  writePersistedActiveSession,
  writeWorkoutQueue,
  type WorkoutSyncOp,
} from '@/lib/offlineWorkoutQueue';
import { computeSplitPlanHash } from '@/lib/splitProgressionPlanner';
import type {
  Exercise,
  FoodItem,
  Meal,
  MealIngredient,
  MealSchedule,
  NutritionLog,
  SetLog,
  Split,
  SplitExercise,
  SplitProgressionPlan,
} from '@/types/database';

/* ------------------------------------------------------------------ */
/* Pure list helpers                                                   */
/* ------------------------------------------------------------------ */

function upsertById<T extends { id: string }>(list: T[], item: T, prepend = false): T[] {
  const idx = list.findIndex((x) => x.id === item.id);
  if (idx === -1) return prepend ? [item, ...list] : [...list, item];
  const copy = [...list];
  copy[idx] = item;
  return copy;
}

function applySetLog(
  prev: Record<string, ExerciseSessionHistory[]>,
  s: SetLog
): Record<string, ExerciseSessionHistory[]> {
  const nextSet = {
    setLogId: s.id,
    setNumber: s.set_number,
    weightKg: Number(s.weight_kg),
    reps: s.reps,
    isEstimated: s.is_estimated,
    isWarmup: s.is_warmup,
    loggedAt: s.logged_at,
    splitExerciseId: s.split_exercise_id ?? null,
  };
  const existing = prev[s.exercise_id] ?? [];
  const idx = existing.findIndex((sess) => sess.workoutLogId === s.workout_log_id);

  if (idx === -1) {
    return {
      ...prev,
      [s.exercise_id]: [
        { workoutLogId: s.workout_log_id, startedAt: s.logged_at, sets: [nextSet] },
        ...existing,
      ],
    };
  }

  const session = existing[idx];
  const sets = session.sets.some(
    (x) => (x.setLogId && x.setLogId === nextSet.setLogId) || x.setNumber === nextSet.setNumber
  )
    ? session.sets.map((x) =>
        (x.setLogId && x.setLogId === nextSet.setLogId) || x.setNumber === nextSet.setNumber
          ? nextSet
          : x
      )
    : [...session.sets, nextSet];
  const copy = [...existing];
  copy[idx] = { ...session, sets };
  return { ...prev, [s.exercise_id]: copy };
}

function removeSetsFromHistory(
  prev: Record<string, ExerciseSessionHistory[]>,
  setLogIds: Set<string>
): Record<string, ExerciseSessionHistory[]> {
  if (setLogIds.size === 0) return prev;
  const next: Record<string, ExerciseSessionHistory[]> = {};
  for (const [exId, sessions] of Object.entries(prev)) {
    const filteredSessions = sessions
      .map((sess) => ({
        ...sess,
        sets: sess.sets.filter((s) => !s.setLogId || !setLogIds.has(s.setLogId)),
      }))
      .filter((sess) => sess.sets.length > 0);
    if (filteredSessions.length > 0) {
      next[exId] = filteredSessions;
    }
  }
  return next;
}

function applyQueueOpsToHistory(
  base: Record<string, ExerciseSessionHistory[]>,
  queue: WorkoutSyncOp[]
): Record<string, ExerciseSessionHistory[]> {
  let next = base;
  for (const op of queue) {
    if (op.op === 'upsert_set') {
      next = applySetLog(next, { ...op.payload, rir: null });
    } else if (op.op === 'delete_set') {
      next = removeSetsFromHistory(next, new Set([op.payload.id]));
    }
  }
  return next;
}

/* ------------------------------------------------------------------ */
/* App data store + offline background sync                            */
/* ------------------------------------------------------------------ */

interface AppDataContextValue extends AppDataSnapshot {
  // Training
  upsertSplit: (split: Split, splitExercises?: SplitExercise[]) => void;
  addSplitsBatch: (
    newSplits: Split[],
    newSplitExercises: SplitExercise[],
    newExercises?: Exercise[]
  ) => void;
  removeSplit: (splitId: string) => void;
  removeSplitsBatch: (splitIds: string[]) => void;
  addExercises: (exercises: Exercise[]) => void;
  exercisesLoaded: boolean;
  ensureExercisesLoaded: () => Promise<void>;
  extendedHistoryLoaded: boolean;
  ensureExtendedHistoryLoaded: () => Promise<void>;
  recordSetLog: (setLog: SetLog) => void;
  removeSetLogs: (setLogIds: string[]) => void;
  queueWorkoutSyncOp: (op: WorkoutSyncOp) => void;
  triggerWorkoutSync: () => Promise<void>;
  pendingWorkoutSyncCount: number;
  isSyncingWorkouts: boolean;
  isOffline: boolean;
  workoutSyncNote: string | null;
  // Nutrition
  upsertNutritionLog: (log: NutritionLog) => void;
  replaceNutritionLog: (tempId: string, log: NutritionLog) => void;
  removeNutritionLog: (logId: string) => void;
  upsertFoodItem: (item: FoodItem) => void;
  removeFoodItem: (itemId: string) => void;
  upsertMeal: (meal: Meal, ingredients: MealIngredient[], schedule: MealSchedule | null) => void;
  removeMeal: (mealId: string) => void;
  addNutritionBatch: (
    createdFoods: FoodItem[],
    importedMeals: Array<{
      meal: Meal;
      ingredients: MealIngredient[];
      schedule: MealSchedule;
    }>
  ) => void;
  removeNutritionBatch: (mealIds: string[], foodIds: string[]) => void;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

/* ------------------------------------------------------------------ */
/* In-progress workout session (survives tab switches & reloads)       */
/* ------------------------------------------------------------------ */

export interface LoggedSlotRecord {
  setLogId: string;
  weightKg: number;
  reps: number;
  isEstimated: boolean;
  loggedAt?: string;
}

export type SlotOverride = { weightKg?: number; reps?: number; isEstimated?: boolean };

interface WorkoutSessionContextValue {
  exerciseIdx: number;
  setExerciseIdx: React.Dispatch<React.SetStateAction<number>>;
  setIdx: number;
  setSetIdx: React.Dispatch<React.SetStateAction<number>>;
  sessionCompleted: boolean;
  setSessionCompleted: React.Dispatch<React.SetStateAction<boolean>>;
  loggedSlots: Record<string, LoggedSlotRecord>;
  setLoggedSlots: React.Dispatch<React.SetStateAction<Record<string, LoggedSlotRecord>>>;
  slotOverrides: Record<string, SlotOverride>;
  setSlotOverrides: React.Dispatch<React.SetStateAction<Record<string, SlotOverride>>>;
  switchedExerciseId: string | null;
  setSwitchedExerciseId: React.Dispatch<React.SetStateAction<string | null>>;
  switchedSetIdx: number;
  setSwitchedSetIdx: React.Dispatch<React.SetStateAction<number>>;
  exerciseSetCursors: Record<string, number>;
  setExerciseSetCursors: React.Dispatch<React.SetStateAction<Record<string, number>>>;
  pendingFocusExerciseId: string | null;
  setPendingFocusExerciseId: React.Dispatch<React.SetStateAction<string | null>>;
  resetCursor: () => void;
}

const WorkoutSessionContext = createContext<WorkoutSessionContextValue | null>(null);

export function AppDataProvider({
  initialData,
  freshData = null,
  children,
}: {
  initialData: AppDataSnapshot;
  freshData?: AppDataSnapshot | null;
  children: React.ReactNode;
}) {
  const { userId } = initialData;
  const [splits, setSplits] = useState(initialData.splits);
  const [splitExercises, setSplitExercises] = useState(initialData.splitExercises);
  const [exercises, setExercises] = useState(initialData.exercises);
  const [historyByExercise, setHistoryByExercise] = useState(() =>
    typeof window !== 'undefined'
      ? applyQueueOpsToHistory(initialData.historyByExercise, readWorkoutQueue(userId))
      : initialData.historyByExercise
  );
  const [foodItems, setFoodItems] = useState(initialData.foodItems);
  const [meals, setMeals] = useState(initialData.meals);
  const [mealIngredients, setMealIngredients] = useState(initialData.mealIngredients);
  const [mealSchedules, setMealSchedules] = useState(initialData.mealSchedules);
  const [nutritionLogs, setNutritionLogs] = useState(initialData.nutritionLogs);

  const [exercisesLoaded, setExercisesLoaded] = useState(false);
  const exercisesPromiseRef = useRef<Promise<void> | null>(null);
  const [extendedHistoryLoaded, setExtendedHistoryLoaded] = useState(false);
  const extendedHistoryPromiseRef = useRef<Promise<void> | null>(null);
  const [appliedFresh, setAppliedFresh] = useState<AppDataSnapshot | null>(null);
  const [dirtySlices, setDirtySlices] = useState<{
    splits?: boolean;
    nutrition?: boolean;
  }>({});

  if (freshData && appliedFresh !== freshData) {
    setAppliedFresh(freshData);
    if (!dirtySlices.splits) {
      setSplits((prev) => {
        const prevById = new Map(prev.map((s) => [s.id, s]));
        return freshData.splits.map((sp) => {
          const existing = prevById.get(sp.id);
          if (!sp.progression_plan && existing?.progression_plan) {
            return {
              ...sp,
              progression_plan: existing.progression_plan,
              progression_plan_hash: existing.progression_plan_hash,
            };
          }
          return sp;
        });
      });
      setSplitExercises(freshData.splitExercises);
    }
    setExercises((prev) => {
      if (prev.length === 0) return freshData.exercises;
      const byId = new Map(prev.map((e) => [e.id, e]));
      for (const ex of freshData.exercises) {
        byId.set(ex.id, ex);
      }
      return Array.from(byId.values()).sort(
        (a, b) =>
          a.primary_muscle.localeCompare(b.primary_muscle) || a.name.localeCompare(b.name)
      );
    });
    const pendingQueue = typeof window !== 'undefined' ? readWorkoutQueue(userId) : [];
    setHistoryByExercise(applyQueueOpsToHistory(freshData.historyByExercise, pendingQueue));
    if (!dirtySlices.nutrition) {
      setFoodItems(freshData.foodItems);
      setMeals(freshData.meals);
      setMealIngredients(freshData.mealIngredients);
      setMealSchedules(freshData.mealSchedules);
      setNutritionLogs(freshData.nutritionLogs);
    }
  }

  const ensureExercisesLoaded = useCallback(async () => {
    if (exercisesLoaded) return;
    if (exercisesPromiseRef.current) {
      await exercisesPromiseRef.current;
      return;
    }
    const promise = (async () => {
      const cachedStatic = readStaticExercisesCache();
      const supabase = createClient();
      const { data } = cachedStatic
        ? await supabase
            .from('exercises')
            .select('*')
            .eq('user_id', userId)
            .order('primary_muscle', { ascending: true })
            .order('name', { ascending: true })
        : await supabase
            .from('exercises')
            .select('*')
            .order('primary_muscle', { ascending: true })
            .order('name', { ascending: true });

      const fetched = (data as Exercise[] | null) ?? [];
      if (!cachedStatic && fetched.length > 0) {
        writeStaticExercisesCache(fetched);
      }
      const combined = cachedStatic ? [...cachedStatic, ...fetched] : fetched;
      if (combined.length > 0) {
        setExercises((prev) => {
          const byId = new Map(prev.map((e) => [e.id, e]));
          for (const ex of combined) {
            byId.set(ex.id, ex);
          }
          return Array.from(byId.values()).sort(
            (a, b) =>
              a.primary_muscle.localeCompare(b.primary_muscle) ||
              a.name.localeCompare(b.name)
          );
        });
        setExercisesLoaded(true);
      }
    })();
    exercisesPromiseRef.current = promise;
    try {
      await promise;
    } finally {
      exercisesPromiseRef.current = null;
    }
  }, [exercisesLoaded, userId]);

  const ensureExtendedHistoryLoaded = useCallback(async () => {
    if (extendedHistoryLoaded || !userId) return;
    if (extendedHistoryPromiseRef.current) {
      await extendedHistoryPromiseRef.current;
      return;
    }
    const promise = (async () => {
      const supabase = createClient();
      const extended = await fetchExtendedHistory(supabase, userId);
      const pendingQueue = typeof window !== 'undefined' ? readWorkoutQueue(userId) : [];
      setHistoryByExercise(applyQueueOpsToHistory(extended.historyByExercise, pendingQueue));
      setNutritionLogs((prev) => {
        const byId = new Map<string, NutritionLog>();
        for (const row of extended.nutritionLogs) byId.set(row.id, row);
        for (const row of prev) byId.set(row.id, row);
        return Array.from(byId.values()).sort((a, b) =>
          b.logged_at.localeCompare(a.logged_at)
        );
      });
      setExtendedHistoryLoaded(true);
    })();
    extendedHistoryPromiseRef.current = promise;
    try {
      await promise;
    } finally {
      extendedHistoryPromiseRef.current = null;
    }
  }, [extendedHistoryLoaded, userId]);

  const [pendingWorkoutSyncCount, setPendingWorkoutSyncCount] = useState(0);
  const [isSyncingWorkouts, setIsSyncingWorkouts] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [workoutSyncNote, setWorkoutSyncNote] = useState<string | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryAttemptRef = useRef(0);

  // Workout cursor lives here so leaving the Workout tab mid-session keeps progress.
  const [exerciseIdx, setExerciseIdx] = useState(0);
  const [setIdx, setSetIdx] = useState(0);
  const [sessionCompleted, setSessionCompleted] = useState(false);
  const [loggedSlots, setLoggedSlots] = useState<Record<string, LoggedSlotRecord>>({});
  const [slotOverrides, setSlotOverrides] = useState<Record<string, SlotOverride>>({});
  const [switchedExerciseId, setSwitchedExerciseId] = useState<string | null>(null);
  const [switchedSetIdx, setSwitchedSetIdx] = useState(0);
  const [exerciseSetCursors, setExerciseSetCursors] = useState<Record<string, number>>({});
  const [pendingFocusExerciseId, setPendingFocusExerciseId] = useState<string | null>(null);
  const sessionHydratedRef = useRef(false);

  const resetCursor = useCallback(() => {
    setExerciseIdx(0);
    setSetIdx(0);
    setSessionCompleted(false);
    setSwitchedExerciseId(null);
    setSwitchedSetIdx(0);
    setExerciseSetCursors({});
  }, []);

  const scheduleRetryRef = useRef<() => void>(() => {});

  const triggerWorkoutSync = useCallback(async () => {
    if (!userId || typeof window === 'undefined') return;
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }

    const queue = readWorkoutQueue(userId);
    setPendingWorkoutSyncCount(queue.length);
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

  // Hydrate offline queue / session recovery & watch connectivity globally
  useEffect(() => {
    if (!userId || typeof window === 'undefined') return;

    const bootstrapAsync = async () => {
      await Promise.resolve();
      const online = typeof navigator === 'undefined' ? true : navigator.onLine;
      setIsOffline(!online);

      const savedQueue = readWorkoutQueue(userId);
      if (savedQueue.length > 0) {
        setHistoryByExercise((prev) => applyQueueOpsToHistory(prev, savedQueue));
        setPendingWorkoutSyncCount(savedQueue.length);
        void triggerWorkoutSync();
      }

      const savedSession = readPersistedActiveSession(userId);
      if (savedSession && !savedSession.sessionCompleted) {
        setLoggedSlots((prev) =>
          Object.keys(prev).length === 0 ? savedSession.loggedSlots : prev
        );
        setExerciseIdx((prev) => (prev === 0 ? savedSession.exerciseIdx : prev));
        setSetIdx((prev) => (prev === 0 ? savedSession.setIdx : prev));
        if (savedSession.switchedExerciseId) {
          setSwitchedExerciseId((prev) => prev ?? savedSession.switchedExerciseId ?? null);
          setSwitchedSetIdx((prev) =>
            prev === 0 ? savedSession.switchedSetIdx ?? 0 : prev
          );
        }
        if (savedSession.exerciseSetCursors) {
          setExerciseSetCursors((prev) =>
            Object.keys(prev).length === 0 ? savedSession.exerciseSetCursors ?? {} : prev
          );
        }
      }
      sessionHydratedRef.current = true;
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

  const upsertSplit = useCallback((split: Split, rows?: SplitExercise[]) => {
    setDirtySlices((prev) => (prev.splits ? prev : { ...prev, splits: true }));
    setSplits((prev) => upsertById(prev, split));
    if (rows) {
      setSplitExercises((prev) => [...prev.filter((se) => se.split_id !== split.id), ...rows]);
    }
  }, []);

  const addSplitsBatch = useCallback(
    (
      newSplits: Split[],
      newRows: SplitExercise[],
      newExercises: Exercise[] = []
    ) => {
      if (newSplits.length === 0 && newRows.length === 0 && newExercises.length === 0) {
        return;
      }
      setDirtySlices((prev) => (prev.splits ? prev : { ...prev, splits: true }));
      if (newSplits.length > 0) {
        setSplits((prev) => newSplits.reduce((acc, sp) => upsertById(acc, sp), prev));
      }
      if (newRows.length > 0) {
        const splitIdSet = new Set(newSplits.map((s) => s.id));
        setSplitExercises((prev) => [
          ...prev.filter((se) => !splitIdSet.has(se.split_id)),
          ...newRows,
        ]);
      }
      if (newExercises.length > 0) {
        setExercises((prev) =>
          newExercises.reduce((acc, ex) => upsertById(acc, ex), prev)
        );
      }
    },
    []
  );

  const removeSplit = useCallback((splitId: string) => {
    setDirtySlices((prev) => (prev.splits ? prev : { ...prev, splits: true }));
    setSplits((prev) => prev.filter((s) => s.id !== splitId));
    setSplitExercises((prev) => prev.filter((se) => se.split_id !== splitId));
  }, []);

  const removeSplitsBatch = useCallback((splitIds: string[]) => {
    if (splitIds.length === 0) return;
    const idSet = new Set(splitIds);
    setDirtySlices((prev) => (prev.splits ? prev : { ...prev, splits: true }));
    setSplits((prev) => prev.filter((s) => !idSet.has(s.id)));
    setSplitExercises((prev) => prev.filter((se) => !idSet.has(se.split_id)));
  }, []);

  const addExercises = useCallback((list: Exercise[]) => {
    if (list.length === 0) return;
    setExercises((prev) => list.reduce((acc, ex) => upsertById(acc, ex), prev));
  }, []);

  const recordSetLog = useCallback((setLog: SetLog) => {
    setHistoryByExercise((prev) => applySetLog(prev, setLog));
  }, []);

  const removeSetLogs = useCallback((setLogIds: string[]) => {
    if (setLogIds.length === 0) return;
    const idSet = new Set(setLogIds);
    setHistoryByExercise((prev) => removeSetsFromHistory(prev, idSet));
  }, []);

  const upsertNutritionLog = useCallback((log: NutritionLog) => {
    setDirtySlices((prev) => (prev.nutrition ? prev : { ...prev, nutrition: true }));
    setNutritionLogs((prev) => upsertById(prev, log, true));
  }, []);

  const replaceNutritionLog = useCallback((tempId: string, log: NutritionLog) => {
    setDirtySlices((prev) => (prev.nutrition ? prev : { ...prev, nutrition: true }));
    setNutritionLogs((prev) => prev.map((l) => (l.id === tempId ? log : l)));
  }, []);

  const removeNutritionLog = useCallback((logId: string) => {
    setDirtySlices((prev) => (prev.nutrition ? prev : { ...prev, nutrition: true }));
    setNutritionLogs((prev) => prev.filter((l) => l.id !== logId));
  }, []);

  const upsertFoodItem = useCallback((item: FoodItem) => {
    setDirtySlices((prev) => (prev.nutrition ? prev : { ...prev, nutrition: true }));
    setFoodItems((prev) => upsertById(prev, item, true));
  }, []);

  const removeFoodItem = useCallback((itemId: string) => {
    setDirtySlices((prev) => (prev.nutrition ? prev : { ...prev, nutrition: true }));
    setFoodItems((prev) => prev.filter((f) => f.id !== itemId));
    setMealIngredients((prev) => prev.filter((i) => i.food_item_id !== itemId));
  }, []);

  const upsertMeal = useCallback(
    (meal: Meal, ingredients: MealIngredient[], schedule: MealSchedule | null) => {
      setDirtySlices((prev) => (prev.nutrition ? prev : { ...prev, nutrition: true }));
      setMeals((prev) => upsertById(prev, meal));
      setMealIngredients((prev) => [...prev.filter((i) => i.meal_id !== meal.id), ...ingredients]);
      setMealSchedules((prev) => [
        ...prev.filter((s) => s.meal_id !== meal.id),
        ...(schedule ? [schedule] : []),
      ]);
    },
    []
  );

  const removeMeal = useCallback((mealId: string) => {
    setDirtySlices((prev) => (prev.nutrition ? prev : { ...prev, nutrition: true }));
    setMeals((prev) => prev.filter((m) => m.id !== mealId));
    setMealIngredients((prev) => prev.filter((i) => i.meal_id !== mealId));
    setMealSchedules((prev) => prev.filter((s) => s.meal_id !== mealId));
  }, []);

  const addNutritionBatch = useCallback(
    (
      createdFoods: FoodItem[],
      importedMeals: Array<{
        meal: Meal;
        ingredients: MealIngredient[];
        schedule: MealSchedule;
      }>
    ) => {
      if (createdFoods.length === 0 && importedMeals.length === 0) return;
      setDirtySlices((prev) => (prev.nutrition ? prev : { ...prev, nutrition: true }));
      if (createdFoods.length > 0) {
        setFoodItems((prev) =>
          createdFoods.reduce((acc, f) => upsertById(acc, f, true), prev)
        );
      }
      if (importedMeals.length > 0) {
        const mealIdSet = new Set(importedMeals.map((m) => m.meal.id));
        const newMeals = importedMeals.map((m) => m.meal);
        const newIngs = importedMeals.flatMap((m) => m.ingredients);
        const newScheds = importedMeals.map((m) => m.schedule);
        setMeals((prev) => newMeals.reduce((acc, m) => upsertById(acc, m), prev));
        setMealIngredients((prev) => [
          ...prev.filter((i) => !mealIdSet.has(i.meal_id)),
          ...newIngs,
        ]);
        setMealSchedules((prev) => [
          ...prev.filter((s) => !mealIdSet.has(s.meal_id)),
          ...newScheds,
        ]);
      }
    },
    []
  );

  const removeNutritionBatch = useCallback((mealIds: string[], foodIds: string[]) => {
    if (mealIds.length === 0 && foodIds.length === 0) return;
    const mealIdSet = new Set(mealIds);
    const foodIdSet = new Set(foodIds);
    setDirtySlices((prev) => (prev.nutrition ? prev : { ...prev, nutrition: true }));
    if (mealIdSet.size > 0) {
      setMeals((prev) => prev.filter((m) => !mealIdSet.has(m.id)));
      setMealSchedules((prev) => prev.filter((s) => !mealIdSet.has(s.meal_id)));
    }
    if (foodIdSet.size > 0) {
      setFoodItems((prev) => prev.filter((f) => !foodIdSet.has(f.id)));
    }
    if (mealIdSet.size > 0 || foodIdSet.size > 0) {
      setMealIngredients((prev) =>
        prev.filter(
          (i) => !mealIdSet.has(i.meal_id) && !foodIdSet.has(i.food_item_id)
        )
      );
    }
  }, []);

  const attemptedSplitPlanKeysRef = useRef<Set<string>>(new Set());

  // Generate and persist a science-based Gemini progression plan once per split layout
  // (covers both newly saved/edited/imported splits and one-time backfill of already-saved splits).
  useEffect(() => {
    if (!userId || typeof window === 'undefined' || isOffline) return;

    const pending: Array<{ splitId: string; planHash: string }> = [];
    for (const split of splits) {
      if (!split.is_active) continue;
      const activeRows = splitExercises.filter(
        (se) => se.split_id === split.id && se.is_active
      );
      if (activeRows.length === 0) continue;

      const planHash = computeSplitPlanHash(
        activeRows.map((se) => ({
          exerciseId: se.exercise_id,
          sortOrder: se.sort_order,
          targetSets: se.target_sets,
          repMin: se.rep_min,
          repMax: se.rep_max,
          weightStepKg: Number(se.weight_step_kg) || 2.5,
        }))
      );

      const alreadyPlanned =
        Boolean(split.progression_plan) && split.progression_plan_hash === planHash;
      if (alreadyPlanned) continue;

      const attemptKey = `${split.id}:${planHash}`;
      if (attemptedSplitPlanKeysRef.current.has(attemptKey)) continue;

      pending.push({ splitId: split.id, planHash });
    }

    if (pending.length === 0) return;

    for (const item of pending) {
      attemptedSplitPlanKeysRef.current.add(`${item.splitId}:${item.planHash}`);
    }

    let cancelled = false;

    const runBackfill = async () => {
      for (const item of pending) {
        if (cancelled) return;
        try {
          const res = await fetch('/api/plan-split-progression', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ splitId: item.splitId }),
          });
          if (!res.ok) continue;
          const json = (await res.json()) as {
            plan?: SplitProgressionPlan;
            planHash?: string;
          };
          if (cancelled || !json.plan || !json.planHash) continue;

          setSplits((prev) =>
            prev.map((sp) =>
              sp.id === item.splitId
                ? {
                    ...sp,
                    progression_plan: json.plan ?? sp.progression_plan,
                    progression_plan_hash: json.planHash ?? sp.progression_plan_hash,
                  }
                : sp
            )
          );
        } catch {
          // Non-fatal: deterministic planner handles progression offline seamlessly
        }
      }
    };

    void runBackfill();

    return () => {
      cancelled = true;
    };
  }, [isOffline, splitExercises, splits, userId]);

  // Keep user-scoped local cache in sync across in-session mutations so reloads never show stale data
  useEffect(() => {
    if (!userId) return;
    updateCachedAppDataSnapshot(userId, {
      userId,
      splits,
      splitExercises,
      exercises,
      historyByExercise,
      foodItems,
      meals,
      mealIngredients,
      mealSchedules,
      nutritionLogs,
    });
  }, [
    userId,
    splits,
    splitExercises,
    exercises,
    historyByExercise,
    foodItems,
    meals,
    mealIngredients,
    mealSchedules,
    nutritionLogs,
  ]);

  // Keep lightweight active-session recovery synced while logged slots exist, deleting when completed
  useEffect(() => {
    if (!userId || !sessionHydratedRef.current) return;
    if (sessionCompleted || Object.keys(loggedSlots).length === 0) {
      writePersistedActiveSession(userId, null);
      return;
    }
    const firstSlot = Object.values(loggedSlots)[0];
    if (!firstSlot) return;
    writePersistedActiveSession(userId, {
      workoutLogId: null,
      activeSplitId: null,
      sessionMode: 'regular',
      exerciseIdx,
      setIdx,
      sessionCompleted,
      switchedExerciseId,
      switchedSetIdx,
      exerciseSetCursors,
      loggedSlots,
    });
  }, [
    exerciseIdx,
    exerciseSetCursors,
    loggedSlots,
    sessionCompleted,
    setIdx,
    switchedExerciseId,
    switchedSetIdx,
    userId,
  ]);

  const dataValue = useMemo<AppDataContextValue>(
    () => ({
      userId,
      splits,
      splitExercises,
      exercises,
      historyByExercise,
      foodItems,
      meals,
      mealIngredients,
      mealSchedules,
      nutritionLogs,
      upsertSplit,
      addSplitsBatch,
      removeSplit,
      removeSplitsBatch,
      addExercises,
      exercisesLoaded,
      ensureExercisesLoaded,
      extendedHistoryLoaded,
      ensureExtendedHistoryLoaded,
      recordSetLog,
      removeSetLogs,
      queueWorkoutSyncOp,
      triggerWorkoutSync,
      pendingWorkoutSyncCount,
      isSyncingWorkouts,
      isOffline,
      workoutSyncNote,
      upsertNutritionLog,
      replaceNutritionLog,
      removeNutritionLog,
      upsertFoodItem,
      removeFoodItem,
      upsertMeal,
      removeMeal,
      addNutritionBatch,
      removeNutritionBatch,
    }),
    [
      userId,
      splits,
      splitExercises,
      exercises,
      historyByExercise,
      foodItems,
      meals,
      mealIngredients,
      mealSchedules,
      nutritionLogs,
      upsertSplit,
      addSplitsBatch,
      removeSplit,
      removeSplitsBatch,
      addExercises,
      exercisesLoaded,
      ensureExercisesLoaded,
      extendedHistoryLoaded,
      ensureExtendedHistoryLoaded,
      recordSetLog,
      removeSetLogs,
      queueWorkoutSyncOp,
      triggerWorkoutSync,
      pendingWorkoutSyncCount,
      isSyncingWorkouts,
      isOffline,
      workoutSyncNote,
      upsertNutritionLog,
      replaceNutritionLog,
      removeNutritionLog,
      upsertFoodItem,
      removeFoodItem,
      upsertMeal,
      removeMeal,
      addNutritionBatch,
      removeNutritionBatch,
    ]
  );

  const sessionValue = useMemo<WorkoutSessionContextValue>(
    () => ({
      exerciseIdx,
      setExerciseIdx,
      setIdx,
      setSetIdx,
      sessionCompleted,
      setSessionCompleted,
      loggedSlots,
      setLoggedSlots,
      slotOverrides,
      setSlotOverrides,
      switchedExerciseId,
      setSwitchedExerciseId,
      switchedSetIdx,
      setSwitchedSetIdx,
      exerciseSetCursors,
      setExerciseSetCursors,
      pendingFocusExerciseId,
      setPendingFocusExerciseId,
      resetCursor,
    }),
    [
      exerciseIdx,
      setIdx,
      sessionCompleted,
      loggedSlots,
      slotOverrides,
      switchedExerciseId,
      switchedSetIdx,
      exerciseSetCursors,
      pendingFocusExerciseId,
      resetCursor,
    ]
  );

  return (
    <AppDataContext.Provider value={dataValue}>
      <WorkoutSessionContext.Provider value={sessionValue}>
        {children}
      </WorkoutSessionContext.Provider>
    </AppDataContext.Provider>
  );
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used within AppDataProvider');
  return ctx;
}

export function useWorkoutSession() {
  const ctx = useContext(WorkoutSessionContext);
  if (!ctx) throw new Error('useWorkoutSession must be used within AppDataProvider');
  return ctx;
}
