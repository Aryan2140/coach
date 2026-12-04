'use client';

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Flame, Search, Utensils, X, Zap } from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { SplitBuilderModal } from '@/components/workout/SplitBuilderModal';
import { NumericInput } from '@/components/ui/NumericInput';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { createClient } from '@/lib/supabase/client';
import { computeMealTotals, MEAL_SLOT_LABELS } from '@/lib/nutrition';
import { logCustomNutritionEntry } from '@/lib/nutritionMutations';
import { getTodayIsoDate } from '@/lib/schedule';
import { kjToKcal, lbsToKg } from '@/lib/units';
import type { Meal, SetLog } from '@/types/database';

type ActiveAction = 'nutrition' | 'unscheduled' | 'new-split' | null;

interface QuickActionContextValue {
  openLogMacros: () => void;
  openLogUnscheduled: () => void;
  openCreateSplit: () => void;
}

const QuickActionContext = createContext<QuickActionContextValue | null>(null);

export function useQuickActions() {
  const ctx = useContext(QuickActionContext);
  if (!ctx) {
    throw new Error('useQuickActions must be used within QuickActionProvider');
  }
  return ctx;
}

export function QuickActionProvider({ children }: { children: React.ReactNode }) {
  const { preferences, activeWorkoutLogId, setActiveWorkoutLogId } = usePreferences();
  const {
    userId,
    exercises,
    historyByExercise,
    meals,
    mealIngredients,
    foodItems,
    upsertNutritionLog,
    recordSetLog,
    queueWorkoutSyncOp,
    upsertSplit,
    addExercises,
  } = useAppData();

  const [activeAction, setActiveAction] = useState<ActiveAction>(null);

  // Nutrition modal state
  const [nutritionTab, setNutritionTab] = useState<'saved' | 'custom' | 'totals'>('custom');
  const [macroLabel, setMacroLabel] = useState('');
  const [macroEnergy, setMacroEnergy] = useState(500);
  const [macroProtein, setMacroProtein] = useState(40);
  const [macroCarbs, setMacroCarbs] = useState(50);
  const [macroFat, setMacroFat] = useState(15);
  const [macroMicros, setMacroMicros] = useState<Record<string, number>>({});
  const [macroEstimated, setMacroEstimated] = useState(false);
  const [savingNutrition, setSavingNutrition] = useState(false);

  // Unscheduled exercise modal state
  const [exSearch, setExSearch] = useState('');
  const [selectedExId, setSelectedExId] = useState('');
  const [exWeight, setExWeight] = useState(60);
  const [exReps, setExReps] = useState(10);
  const [exEstimated, setExEstimated] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const openLogMacros = useCallback(() => {
    setActionError(null);
    setMacroEstimated(false);
    setMacroLabel('');
    setNutritionTab(preferences.nutrition_mode === 'meal_plan' ? 'saved' : 'custom');
    setActiveAction('nutrition');
  }, [preferences.nutrition_mode]);

  const openLogUnscheduled = useCallback(() => {
    setActionError(null);
    setExEstimated(false);
    setExSearch('');
    if (!selectedExId && exercises[0]) {
      setSelectedExId(exercises[0].id);
    }
    setActiveAction('unscheduled');
  }, [exercises, selectedExId]);

  const openCreateSplit = useCallback(() => {
    setActionError(null);
    setActiveAction('new-split');
  }, []);

  const closeModal = () => {
    setActiveAction(null);
    setActionError(null);
  };

  const foodById = useMemo(() => new Map(foodItems.map((f) => [f.id, f])), [foodItems]);

  const mealSummaries = useMemo(() => {
    return meals.map((meal) => {
      const ings = mealIngredients
        .filter((i) => i.meal_id === meal.id)
        .map((i) => ({
          quantity: Number(i.quantity) || 1,
          foodItem: foodById.get(i.food_item_id)!,
        }))
        .filter((i) => Boolean(i.foodItem));
      return {
        meal,
        totals: computeMealTotals(ings),
      };
    });
  }, [foodById, mealIngredients, meals]);

  const filteredExercises = useMemo(() => {
    const q = exSearch.trim().toLowerCase();
    const list = q
      ? exercises.filter(
          (ex) =>
            ex.name.toLowerCase().includes(q) ||
            ex.primary_muscle.toLowerCase().includes(q) ||
            ex.equipment.toLowerCase().includes(q)
        )
      : exercises;
    return list.slice(0, 40);
  }, [exSearch, exercises]);

  const handleQuickSavedMeal = async (
    meal: Meal,
    totals: ReturnType<typeof computeMealTotals>
  ) => {
    setSavingNutrition(true);
    setActionError(null);
    try {
      const supabase = createClient();
      const created = await logCustomNutritionEntry(supabase, userId, {
        logged_date: getTodayIsoDate(),
        entry_type: 'meal_log',
        meal_id: meal.id,
        label: meal.name,
        energy_kcal: totals.energy_kcal,
        protein_g: totals.protein_g,
        carbs_g: totals.carbs_g,
        fat_g: totals.fat_g,
        micros: totals.micros,
        is_estimated: false,
      });

      upsertNutritionLog(created);
      closeModal();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to log meal.');
    } finally {
      setSavingNutrition(false);
    }
  };

  const handleQuickCustomNutrition = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingNutrition(true);
    setActionError(null);
    try {
      const supabase = createClient();
      const rawEnergy = Math.max(0, macroEnergy || 0);
      const baseKcal =
        preferences.primary_energy_unit === 'kj' ? kjToKcal(rawEnergy) : rawEnergy;

      const micros: Record<string, number> = {};
      for (const def of preferences.custom_nutrients ?? []) {
        const val = macroMicros[def.key];
        if (Number.isFinite(val) && val > 0) {
          micros[def.key] = val;
        }
      }

      const defaultLabel =
        nutritionTab === 'totals' ? 'Daily Totals Adjustment' : 'Custom Meal';

      const created = await logCustomNutritionEntry(supabase, userId, {
        logged_date: getTodayIsoDate(),
        entry_type: 'macro_log',
        label: macroLabel.trim() || defaultLabel,
        energy_kcal: Number(baseKcal.toFixed(2)),
        protein_g: Math.max(0, macroProtein || 0),
        carbs_g: Math.max(0, macroCarbs || 0),
        fat_g: Math.max(0, macroFat || 0),
        micros,
        is_estimated: macroEstimated,
      });

      upsertNutritionLog(created);
      closeModal();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to log macros.');
    } finally {
      setSavingNutrition(false);
    }
  };

  const handleQuickUnscheduledSet = (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = selectedExId || filteredExercises[0]?.id;
    if (!targetId) return;

    const ex = exercises.find((item) => item.id === targetId);
    const rawWeight = Math.max(0, exWeight || 0);
    const weightKg =
      preferences.primary_mass_unit === 'lbs' ? lbsToKg(rawWeight) : rawWeight;
    const reps = Math.max(0, Math.round(exReps || 0));
    const nowIso = new Date().toISOString();

    let workoutLogId = activeWorkoutLogId;
    if (!workoutLogId) {
      workoutLogId = crypto.randomUUID();
      setActiveWorkoutLogId(workoutLogId);
      queueWorkoutSyncOp({
        id: crypto.randomUUID(),
        op: 'start_session',
        payload: {
          id: workoutLogId,
          user_id: userId,
          split_id: null,
          title: ex?.name ?? 'Unscheduled Exercise',
          session_type: 'unscheduled',
          started_at: nowIso,
        },
      });
    }

    const existingSess = (historyByExercise[targetId] ?? []).find(
      (s) => s.workoutLogId === workoutLogId
    );
    const nextSetNum =
      (existingSess?.sets ?? []).reduce(
        (max, s) => Math.max(max, Number(s.setNumber) || 0),
        0
      ) + 1;

    const setId = crypto.randomUUID();
    const optimisticSet: SetLog = {
      id: setId,
      user_id: userId,
      workout_log_id: workoutLogId,
      exercise_id: targetId,
      split_exercise_id: null,
      set_number: nextSetNum,
      weight_kg: Number(weightKg.toFixed(3)),
      reps,
      rir: null,
      is_estimated: exEstimated,
      is_warmup: false,
      logged_at: nowIso,
    };

    recordSetLog(optimisticSet);
    queueWorkoutSyncOp({
      id: crypto.randomUUID(),
      op: 'upsert_set',
      payload: {
        id: optimisticSet.id,
        user_id: optimisticSet.user_id,
        workout_log_id: optimisticSet.workout_log_id,
        exercise_id: optimisticSet.exercise_id,
        split_exercise_id: null,
        set_number: optimisticSet.set_number,
        weight_kg: optimisticSet.weight_kg,
        reps: optimisticSet.reps,
        is_estimated: optimisticSet.is_estimated,
        is_warmup: false,
        logged_at: optimisticSet.logged_at,
      },
    });

    setExEstimated(false);
    closeModal();
  };

  const value = useMemo(
    () => ({
      openLogMacros,
      openLogUnscheduled,
      openCreateSplit,
    }),
    [openLogMacros, openLogUnscheduled, openCreateSplit]
  );

  const selectedWeightBaseKg =
    preferences.primary_mass_unit === 'lbs'
      ? lbsToKg(Math.max(0, exWeight || 0))
      : Math.max(0, exWeight || 0);

  return (
    <QuickActionContext.Provider value={value}>
      {children}

      {/* 1. Log Custom Meal / Macros Bottom Sheet */}
      <AnimatePresence>
        {activeAction === 'nutrition' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeModal}
            className="fixed inset-0 z-[60] bg-[var(--bg-overlay)] backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4"
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-2xl bg-surface border border-line-strong p-4 space-y-3.5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4 text-danger" />
                  <h2 className="text-[15px] font-semibold text-ink">
                    {preferences.nutrition_mode === 'meal_plan'
                      ? 'Log Meal or Macros'
                      : 'Log Daily Macros'}
                  </h2>
                </div>
                <button type="button" onClick={closeModal} className="text-muted hover:text-ink">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {preferences.nutrition_mode === 'meal_plan' ? (
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-canvas border border-line">
                  <button
                    type="button"
                    onClick={() => setNutritionTab('saved')}
                    className={`h-8 rounded-lg text-[12px] font-medium ${
                      nutritionTab === 'saved'
                        ? 'bg-surface border border-line-strong text-accent'
                        : 'text-muted'
                    }`}
                  >
                    Saved Meals
                  </button>
                  <button
                    type="button"
                    onClick={() => setNutritionTab('custom')}
                    className={`h-8 rounded-lg text-[12px] font-medium ${
                      nutritionTab !== 'saved'
                        ? 'bg-surface border border-line-strong text-danger'
                        : 'text-muted'
                    }`}
                  >
                    Custom Macros
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-canvas border border-line">
                  <button
                    type="button"
                    onClick={() => setNutritionTab('custom')}
                    className={`h-8 rounded-lg text-[12px] font-medium ${
                      nutritionTab === 'custom'
                        ? 'bg-surface border border-line-strong text-danger'
                        : 'text-muted'
                    }`}
                  >
                    Quick Meal
                  </button>
                  <button
                    type="button"
                    onClick={() => setNutritionTab('totals')}
                    className={`h-8 rounded-lg text-[12px] font-medium ${
                      nutritionTab === 'totals'
                        ? 'bg-surface border border-line-strong text-positive'
                        : 'text-muted'
                    }`}
                  >
                    Add to Totals
                  </button>
                </div>
              )}

              {actionError && (
                <div className="rounded-xl bg-danger/10 border border-danger/35 px-3 py-2 text-[12px] text-danger">
                  {actionError}
                </div>
              )}

              {nutritionTab === 'saved' && preferences.nutrition_mode === 'meal_plan' ? (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {mealSummaries.length === 0 ? (
                    <div className="rounded-xl bg-canvas border border-dashed border-line-strong p-4 text-center space-y-2">
                      <p className="text-[12px] text-muted">No saved meals yet.</p>
                      <button
                        type="button"
                        onClick={() => setNutritionTab('custom')}
                        className="text-[12px] font-mono text-accent"
                      >
                        Log Custom Macros Instead →
                      </button>
                    </div>
                  ) : (
                    mealSummaries.map(({ meal, totals }) => (
                      <button
                        key={meal.id}
                        type="button"
                        disabled={savingNutrition}
                        onClick={() => handleQuickSavedMeal(meal, totals)}
                        className="w-full rounded-xl bg-canvas border border-line p-3 flex items-center justify-between gap-3 hover:border-positive/45 text-left transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-ink truncate flex items-center gap-1.5">
                            <Utensils className="w-3.5 h-3.5 text-positive shrink-0" />
                            <span>{meal.name}</span>
                          </div>
                          <div className="text-[11px] font-mono text-muted mt-0.5">
                            {MEAL_SLOT_LABELS[meal.meal_slot]} · P {Math.round(totals.protein_g)}g ·
                            C {Math.round(totals.carbs_g)}g · F {Math.round(totals.fat_g)}g
                          </div>
                        </div>
                        <div className="shrink-0 flex items-center gap-2">
                          <UnitDisplay
                            type="energy"
                            value={totals.energy_kcal}
                            className="text-[12px]"
                          />
                          <Check className="w-4 h-4 text-positive" />
                        </div>
                      </button>
                    ))
                  )}
                </div>
              ) : (
                <form onSubmit={handleQuickCustomNutrition} className="space-y-3">
                  {nutritionTab !== 'totals' && (
                    <input
                      type="text"
                      value={macroLabel}
                      onChange={(e) => setMacroLabel(e.target.value)}
                      placeholder="Label (e.g. Chicken Rice Bowl, Shake…)"
                      className="w-full h-10 px-3 rounded-xl bg-canvas border border-line-strong text-[13px] text-ink placeholder:text-muted/60 focus:outline-none focus:border-danger"
                    />
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-canvas border border-line p-2.5">
                      <label className="block text-[10px] font-mono uppercase text-muted mb-0.5">
                        Energy ({preferences.primary_energy_unit === 'kj' ? 'kJ' : 'kcal'})
                      </label>
                      <NumericInput
                        integer
                        min={0}
                        max={50000}
                        value={macroEnergy}
                        fallback={macroEnergy}
                        aria-label="Quick energy"
                        onLiveChange={setMacroEnergy}
                        onCommit={setMacroEnergy}
                        className="w-full bg-transparent text-[15px] font-mono font-semibold text-ink focus:outline-none tabular-nums"
                      />
                    </div>
                    <div className="rounded-xl bg-canvas border border-line p-2.5">
                      <label className="block text-[10px] font-mono uppercase text-accent mb-0.5">
                        Protein (g)
                      </label>
                      <NumericInput
                        min={0}
                        max={1000}
                        decimals={1}
                        value={macroProtein}
                        fallback={macroProtein}
                        aria-label="Quick protein"
                        onLiveChange={setMacroProtein}
                        onCommit={setMacroProtein}
                        className="w-full bg-transparent text-[15px] font-mono font-semibold text-ink focus:outline-none tabular-nums"
                      />
                    </div>
                    <div className="rounded-xl bg-canvas border border-line p-2.5">
                      <label className="block text-[10px] font-mono uppercase text-positive mb-0.5">
                        Carbs (g)
                      </label>
                      <NumericInput
                        min={0}
                        max={2000}
                        decimals={1}
                        value={macroCarbs}
                        fallback={macroCarbs}
                        aria-label="Quick carbs"
                        onLiveChange={setMacroCarbs}
                        onCommit={setMacroCarbs}
                        className="w-full bg-transparent text-[15px] font-mono font-semibold text-ink focus:outline-none tabular-nums"
                      />
                    </div>
                    <div className="rounded-xl bg-canvas border border-line p-2.5">
                      <label className="block text-[10px] font-mono uppercase text-danger mb-0.5">
                        Fat (g)
                      </label>
                      <NumericInput
                        min={0}
                        max={1000}
                        decimals={1}
                        value={macroFat}
                        fallback={macroFat}
                        aria-label="Quick fat"
                        onLiveChange={setMacroFat}
                        onCommit={setMacroFat}
                        className="w-full bg-transparent text-[15px] font-mono font-semibold text-ink focus:outline-none tabular-nums"
                      />
                    </div>
                  </div>

                  {(preferences.custom_nutrients ?? []).length > 0 && (
                    <div className="grid grid-cols-2 gap-2">
                      {preferences.custom_nutrients.map((def) => {
                        const val = macroMicros[def.key] ?? 0;
                        return (
                          <div
                            key={def.key}
                            className="rounded-xl bg-canvas border border-line p-2.5"
                          >
                            <label className="block text-[10px] font-mono uppercase text-muted mb-0.5">
                              {def.label} ({def.unit})
                            </label>
                            <NumericInput
                              min={0}
                              max={10000}
                              decimals={1}
                              value={val}
                              fallback={val}
                              placeholder="0"
                              aria-label={`Quick ${def.label}`}
                              onLiveChange={(v) =>
                                setMacroMicros((prev) => ({ ...prev, [def.key]: v }))
                              }
                              onCommit={(v) =>
                                setMacroMicros((prev) => ({ ...prev, [def.key]: v }))
                              }
                              className="w-full bg-transparent text-[14px] font-mono font-semibold text-ink focus:outline-none tabular-nums"
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setMacroEstimated((p) => !p)}
                    className={`w-full h-9 px-3 rounded-xl border text-[11px] font-mono flex items-center justify-between ${
                      macroEstimated
                        ? 'bg-positive/10 border-positive/45 text-positive'
                        : 'bg-canvas border-line text-muted'
                    }`}
                  >
                    <span>Mark as Estimated</span>
                    <span>{macroEstimated ? 'TRUE' : 'FALSE'}</span>
                  </button>

                  <button
                    type="submit"
                    disabled={savingNutrition}
                    className="w-full h-11 rounded-xl bg-danger text-on-danger text-[14px] font-semibold disabled:opacity-60"
                  >
                    {savingNutrition ? 'Logging…' : 'Save Entry'}
                  </button>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2. Log Unscheduled Exercise Modal */}
      <AnimatePresence>
        {activeAction === 'unscheduled' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeModal}
            className="fixed inset-0 z-[60] bg-[var(--bg-overlay)] backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4"
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-surface border border-line-strong p-4 space-y-3.5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Zap className="w-4 h-4 text-accent" />
                  <h2 className="text-[15px] font-semibold text-ink">
                    Log Unscheduled Exercise
                  </h2>
                </div>
                <button type="button" onClick={closeModal} className="text-muted hover:text-ink">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {actionError && (
                <div className="rounded-xl bg-danger/10 border border-danger/35 px-3 py-2 text-[12px] text-danger">
                  {actionError}
                </div>
              )}

              <form onSubmit={handleQuickUnscheduledSet} className="space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={exSearch}
                    onChange={(e) => setExSearch(e.target.value)}
                    placeholder="Filter exercises…"
                    className="w-full h-9 pl-9 pr-3 rounded-xl bg-canvas border border-line text-[13px] text-ink placeholder:text-muted/60 focus:outline-none focus:border-accent/50"
                  />
                </div>

                <select
                  value={selectedExId || filteredExercises[0]?.id || ''}
                  onChange={(e) => setSelectedExId(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-canvas border border-line-strong text-[13px] text-ink focus:outline-none focus:border-accent"
                >
                  {filteredExercises.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name} ({ex.primary_muscle})
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-canvas border border-line p-3">
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[10px] font-mono uppercase text-muted">
                        Weight ({preferences.primary_mass_unit})
                      </label>
                      {preferences.show_kg && preferences.show_lbs && (
                        <UnitDisplay
                          type="mass"
                          value={selectedWeightBaseKg}
                          className="text-[10px]"
                        />
                      )}
                    </div>
                    <NumericInput
                      min={0}
                      max={1000}
                      decimals={2}
                      value={exWeight}
                      fallback={exWeight}
                      aria-label="Unscheduled exercise weight"
                      onLiveChange={setExWeight}
                      onCommit={setExWeight}
                      className="w-full bg-transparent text-[16px] font-mono font-semibold text-ink focus:outline-none tabular-nums"
                    />
                  </div>

                  <div className="rounded-xl bg-canvas border border-line p-3">
                    <label className="block text-[10px] font-mono uppercase text-muted mb-1">
                      Reps
                    </label>
                    <NumericInput
                      integer
                      min={1}
                      max={100}
                      value={exReps}
                      fallback={exReps}
                      aria-label="Unscheduled exercise reps"
                      onLiveChange={setExReps}
                      onCommit={setExReps}
                      className="w-full bg-transparent text-[16px] font-mono font-semibold text-ink focus:outline-none tabular-nums"
                    />
                  </div>
                </div>

                <label
                  className={`w-full h-10 px-3.5 rounded-xl border text-[12px] font-medium flex items-center justify-between cursor-pointer select-none ${
                    exEstimated
                      ? 'bg-positive/10 border-positive/40 text-positive'
                      : 'bg-canvas border-line text-muted'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={exEstimated}
                      onChange={(e) => setExEstimated(e.target.checked)}
                      className="w-4 h-4 accent-[var(--accent-cyan)] rounded"
                    />
                    <span>Estimated set</span>
                  </span>
                  <span className="text-[10px] font-mono uppercase">
                    {exEstimated ? 'On' : 'Off'}
                  </span>
                </label>

                <button
                  type="submit"
                  className="w-full h-11 rounded-xl bg-accent text-on-accent text-[14px] font-semibold"
                >
                  Log Set
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 3. Create New Split Modal */}
      {activeAction === 'new-split' && (
        <SplitBuilderModal
          isOpen
          editingSplit={null}
          existingSplitExercises={[]}
          exercises={exercises}
          onClose={closeModal}
          onExerciseCreated={(ex) => addExercises([ex])}
          onSaved={({ split, splitExercises }) => {
            upsertSplit(split, splitExercises);
            closeModal();
          }}
        />
      )}
    </QuickActionContext.Provider>
  );
}
