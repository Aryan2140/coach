'use client';

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { AppDataSnapshot } from '@/lib/appDataTypes';
import type { ExerciseSessionHistory } from '@/lib/progressionEngine';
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
    setNumber: s.set_number,
    weightKg: Number(s.weight_kg),
    reps: s.reps,
    isEstimated: s.is_estimated,
    isWarmup: s.is_warmup,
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

  // Replace a re-logged set (same set number) instead of duplicating it.
  const session = existing[idx];
  const sets = session.sets.some((x) => x.setNumber === nextSet.setNumber)
    ? session.sets.map((x) => (x.setNumber === nextSet.setNumber ? nextSet : x))
    : [...session.sets, nextSet];
  const copy = [...existing];
  copy[idx] = { ...session, sets };
  return { ...prev, [s.exercise_id]: copy };
}

/* ------------------------------------------------------------------ */
/* App data store                                                      */
/* ------------------------------------------------------------------ */

interface AppDataContextValue extends AppDataSnapshot {
  // Training
  upsertSplit: (split: Split, splitExercises?: SplitExercise[]) => void;
  removeSplit: (splitId: string) => void;
  addExercises: (exercises: Exercise[]) => void;
  recordSetLog: (setLog: SetLog) => void;
  // Nutrition
  upsertNutritionLog: (log: NutritionLog) => void;
  replaceNutritionLog: (tempId: string, log: NutritionLog) => void;
  removeNutritionLog: (logId: string) => void;
  upsertFoodItem: (item: FoodItem) => void;
  removeFoodItem: (itemId: string) => void;
  upsertMeal: (meal: Meal, ingredients: MealIngredient[], schedule: MealSchedule | null) => void;
  removeMeal: (mealId: string) => void;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

/* ------------------------------------------------------------------ */
/* In-progress workout session (survives tab switches)                 */
/* ------------------------------------------------------------------ */

export interface LoggedSlotRecord {
  setLogId: string;
  weightKg: number;
  reps: number;
  isEstimated: boolean;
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
  resetCursor: () => void;
}

const WorkoutSessionContext = createContext<WorkoutSessionContextValue | null>(null);

export function AppDataProvider({
  initialData,
  children,
}: {
  initialData: AppDataSnapshot;
  children: React.ReactNode;
}) {
  const { userId } = initialData;
  const [splits, setSplits] = useState(initialData.splits);
  const [splitExercises, setSplitExercises] = useState(initialData.splitExercises);
  const [exercises, setExercises] = useState(initialData.exercises);
  const [historyByExercise, setHistoryByExercise] = useState(initialData.historyByExercise);
  const [foodItems, setFoodItems] = useState(initialData.foodItems);
  const [meals, setMeals] = useState(initialData.meals);
  const [mealIngredients, setMealIngredients] = useState(initialData.mealIngredients);
  const [mealSchedules, setMealSchedules] = useState(initialData.mealSchedules);
  const [nutritionLogs, setNutritionLogs] = useState(initialData.nutritionLogs);

  const upsertSplit = useCallback((split: Split, rows?: SplitExercise[]) => {
    setSplits((prev) => upsertById(prev, split));
    if (rows) {
      setSplitExercises((prev) => [...prev.filter((se) => se.split_id !== split.id), ...rows]);
    }
  }, []);

  const removeSplit = useCallback((splitId: string) => {
    setSplits((prev) => prev.filter((s) => s.id !== splitId));
    setSplitExercises((prev) => prev.filter((se) => se.split_id !== splitId));
  }, []);

  const addExercises = useCallback((list: Exercise[]) => {
    if (list.length === 0) return;
    setExercises((prev) => list.reduce((acc, ex) => upsertById(acc, ex), prev));
  }, []);

  const recordSetLog = useCallback((setLog: SetLog) => {
    setHistoryByExercise((prev) => applySetLog(prev, setLog));
  }, []);

  const upsertNutritionLog = useCallback((log: NutritionLog) => {
    setNutritionLogs((prev) => upsertById(prev, log, true));
  }, []);

  const replaceNutritionLog = useCallback((tempId: string, log: NutritionLog) => {
    setNutritionLogs((prev) => prev.map((l) => (l.id === tempId ? log : l)));
  }, []);

  const removeNutritionLog = useCallback((logId: string) => {
    setNutritionLogs((prev) => prev.filter((l) => l.id !== logId));
  }, []);

  const upsertFoodItem = useCallback((item: FoodItem) => {
    setFoodItems((prev) => upsertById(prev, item, true));
  }, []);

  const removeFoodItem = useCallback((itemId: string) => {
    setFoodItems((prev) => prev.filter((f) => f.id !== itemId));
    setMealIngredients((prev) => prev.filter((i) => i.food_item_id !== itemId));
  }, []);

  const upsertMeal = useCallback(
    (meal: Meal, ingredients: MealIngredient[], schedule: MealSchedule | null) => {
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
    setMeals((prev) => prev.filter((m) => m.id !== mealId));
    setMealIngredients((prev) => prev.filter((i) => i.meal_id !== mealId));
    setMealSchedules((prev) => prev.filter((s) => s.meal_id !== mealId));
  }, []);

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
      removeSplit,
      addExercises,
      recordSetLog,
      upsertNutritionLog,
      replaceNutritionLog,
      removeNutritionLog,
      upsertFoodItem,
      removeFoodItem,
      upsertMeal,
      removeMeal,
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
      removeSplit,
      addExercises,
      recordSetLog,
      upsertNutritionLog,
      replaceNutritionLog,
      removeNutritionLog,
      upsertFoodItem,
      removeFoodItem,
      upsertMeal,
      removeMeal,
    ]
  );

  // Workout cursor lives here so leaving the Workout tab mid-session keeps progress.
  const [exerciseIdx, setExerciseIdx] = useState(0);
  const [setIdx, setSetIdx] = useState(0);
  const [sessionCompleted, setSessionCompleted] = useState(false);
  const [loggedSlots, setLoggedSlots] = useState<Record<string, LoggedSlotRecord>>({});
  const [slotOverrides, setSlotOverrides] = useState<Record<string, SlotOverride>>({});

  const resetCursor = useCallback(() => {
    setExerciseIdx(0);
    setSetIdx(0);
    setSessionCompleted(false);
  }, []);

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
      resetCursor,
    }),
    [exerciseIdx, setIdx, sessionCompleted, loggedSlots, slotOverrides, resetCursor]
  );

  return (
    <AppDataContext.Provider value={dataValue}>
      <WorkoutSessionContext.Provider value={sessionValue}>{children}</WorkoutSessionContext.Provider>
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
