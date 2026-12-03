'use client';

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Flame, Search, Utensils, X, Zap } from 'lucide-react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { SplitBuilderModal } from '@/components/workout/SplitBuilderModal';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { createClient } from '@/lib/supabase/client';
import { emitAppDataUpdated } from '@/lib/events';
import { computeMealTotals, MEAL_SLOT_LABELS } from '@/lib/nutrition';
import { logCustomNutritionEntry } from '@/lib/nutritionMutations';
import { getTodayIsoDate } from '@/lib/schedule';
import { kjToKcal, lbsToKg } from '@/lib/units';
import type {
  Exercise,
  FoodItem,
  Meal,
  MealIngredient,
  SetLog,
  WorkoutLog,
} from '@/types/database';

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
  const router = useRouter();
  const { preferences, activeWorkoutLogId, setActiveWorkoutLogId } = usePreferences();

  const [activeAction, setActiveAction] = useState<ActiveAction>(null);

  // Lazy cached data for global modals
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [meals, setMeals] = useState<Meal[]>([]);
  const [mealIngredients, setMealIngredients] = useState<MealIngredient[]>([]);
  const [foodItems, setFoodItems] = useState<FoodItem[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // Nutrition modal state
  const [nutritionTab, setNutritionTab] = useState<'saved' | 'custom' | 'totals'>('custom');
  const [macroLabel, setMacroLabel] = useState('');
  const [macroEnergy, setMacroEnergy] = useState('500');
  const [macroProtein, setMacroProtein] = useState('40');
  const [macroCarbs, setMacroCarbs] = useState('50');
  const [macroFat, setMacroFat] = useState('15');
  const [macroMicros, setMacroMicros] = useState<Record<string, string>>({});
  const [macroEstimated, setMacroEstimated] = useState(false);
  const [savingNutrition, setSavingNutrition] = useState(false);

  // Unscheduled exercise modal state
  const [exSearch, setExSearch] = useState('');
  const [selectedExId, setSelectedExId] = useState('');
  const [exWeight, setExWeight] = useState('60');
  const [exReps, setExReps] = useState('10');
  const [exEstimated, setExEstimated] = useState(false);
  const [savingEx, setSavingEx] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadExercisesIfNeeded = useCallback(async () => {
    if (exercises.length > 0) return;
    setLoadingData(true);
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from('exercises')
        .select('*')
        .order('primary_muscle', { ascending: true })
        .order('name', { ascending: true });
      const list = (data as Exercise[]) ?? [];
      setExercises(list);
      if (list[0] && !selectedExId) {
        setSelectedExId(list[0].id);
      }
    } finally {
      setLoadingData(false);
    }
  }, [exercises.length, selectedExId]);

  const loadMealsIfNeeded = useCallback(async () => {
    setLoadingData(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const [mealsRes, ingRes, foodRes] = await Promise.all([
        supabase
          .from('meals')
          .select('*')
          .eq('user_id', user.id)
          .eq('is_archived', false)
          .order('name', { ascending: true }),
        supabase.from('meal_ingredients').select('*').eq('user_id', user.id),
        supabase
          .from('food_items')
          .select('*')
          .eq('user_id', user.id)
          .eq('is_archived', false),
      ]);
      setMeals((mealsRes.data as Meal[]) ?? []);
      setMealIngredients((ingRes.data as MealIngredient[]) ?? []);
      setFoodItems((foodRes.data as FoodItem[]) ?? []);
    } finally {
      setLoadingData(false);
    }
  }, []);

  const openLogMacros = useCallback(() => {
    setActionError(null);
    setMacroEstimated(false);
    setMacroLabel('');
    if (preferences.nutrition_mode === 'meal_plan') {
      setNutritionTab('saved');
      void loadMealsIfNeeded();
    } else {
      setNutritionTab('custom');
    }
    setActiveAction('nutrition');
  }, [loadMealsIfNeeded, preferences.nutrition_mode]);

  const openLogUnscheduled = useCallback(() => {
    setActionError(null);
    setExEstimated(false);
    setExSearch('');
    void loadExercisesIfNeeded();
    setActiveAction('unscheduled');
  }, [loadExercisesIfNeeded]);

  const openCreateSplit = useCallback(() => {
    setActionError(null);
    void loadExercisesIfNeeded();
    setActiveAction('new-split');
  }, [loadExercisesIfNeeded]);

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

  const handleQuickSavedMeal = async (meal: Meal, totals: ReturnType<typeof computeMealTotals>) => {
    setSavingNutrition(true);
    setActionError(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const created = await logCustomNutritionEntry(supabase, user.id, {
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

      emitAppDataUpdated({ scope: 'nutrition', nutritionLog: created });
      router.refresh();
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
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const rawEnergy = Math.max(0, Number(macroEnergy) || 0);
      const baseKcal =
        preferences.primary_energy_unit === 'kj' ? kjToKcal(rawEnergy) : rawEnergy;

      const micros: Record<string, number> = {};
      for (const def of preferences.custom_nutrients ?? []) {
        const val = Number(macroMicros[def.key]);
        if (Number.isFinite(val) && val > 0) {
          micros[def.key] = val;
        }
      }

      const defaultLabel =
        nutritionTab === 'totals' ? 'Daily Totals Adjustment' : 'Custom Meal';

      const created = await logCustomNutritionEntry(supabase, user.id, {
        logged_date: getTodayIsoDate(),
        entry_type: 'macro_log',
        label: macroLabel.trim() || defaultLabel,
        energy_kcal: Number(baseKcal.toFixed(2)),
        protein_g: Math.max(0, Number(macroProtein) || 0),
        carbs_g: Math.max(0, Number(macroCarbs) || 0),
        fat_g: Math.max(0, Number(macroFat) || 0),
        micros,
        is_estimated: macroEstimated,
      });

      emitAppDataUpdated({ scope: 'nutrition', nutritionLog: created });
      router.refresh();
      closeModal();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to log macros.');
    } finally {
      setSavingNutrition(false);
    }
  };

  const handleQuickUnscheduledSet = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = selectedExId || filteredExercises[0]?.id;
    if (!targetId) return;

    setSavingEx(true);
    setActionError(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const ex = exercises.find((item) => item.id === targetId);
      const rawWeight = Math.max(0, Number(exWeight) || 0);
      const weightKg =
        preferences.primary_mass_unit === 'lbs' ? lbsToKg(rawWeight) : rawWeight;
      const reps = Math.max(0, Math.round(Number(exReps) || 0));

      let workoutLogId = activeWorkoutLogId;
      let createdWorkout: WorkoutLog | undefined;

      if (!workoutLogId) {
        const { data: wData, error: wErr } = await supabase
          .from('workout_logs')
          .insert({
            user_id: user.id,
            title: ex?.name ?? 'Unscheduled Exercise',
            session_type: 'unscheduled',
            completed_at: new Date().toISOString(),
          })
          .select('*')
          .single<WorkoutLog>();
        if (wErr || !wData) throw new Error(wErr?.message || 'Failed to create workout log.');
        workoutLogId = wData.id;
        createdWorkout = wData;
        setActiveWorkoutLogId(wData.id);
      }

      const { data: existingSets } = await supabase
        .from('set_logs')
        .select('set_number')
        .eq('workout_log_id', workoutLogId)
        .eq('exercise_id', targetId);

      const nextSetNum =
        (existingSets ?? []).reduce((max, s) => Math.max(max, Number(s.set_number) || 0), 0) + 1;

      const { data: sData, error: sErr } = await supabase
        .from('set_logs')
        .insert({
          user_id: user.id,
          workout_log_id: workoutLogId,
          exercise_id: targetId,
          set_number: nextSetNum,
          weight_kg: Number(weightKg.toFixed(3)),
          reps,
          is_estimated: exEstimated,
        })
        .select('*')
        .single<SetLog>();

      if (sErr || !sData) throw new Error(sErr?.message || 'Failed to log set.');

      emitAppDataUpdated({
        scope: 'workout',
        workoutLog: createdWorkout,
        setLog: sData,
      });
      router.refresh();
      closeModal();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to log exercise.');
    } finally {
      setSavingEx(false);
    }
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
      ? lbsToKg(Math.max(0, Number(exWeight) || 0))
      : Math.max(0, Number(exWeight) || 0);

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
            className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4"
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-2xl bg-[#141418] border border-white/[0.10] p-4 space-y-3.5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4 text-[#FF5A5F]" />
                  <h2 className="text-[15px] font-semibold text-[#F5F5F7]">
                    {preferences.nutrition_mode === 'meal_plan'
                      ? 'Log Meal or Macros'
                      : 'Log Daily Macros'}
                  </h2>
                </div>
                <button type="button" onClick={closeModal} className="text-[#8E8E98]">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {preferences.nutrition_mode === 'meal_plan' ? (
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0A0A0C] border border-white/[0.07]">
                  <button
                    type="button"
                    onClick={() => setNutritionTab('saved')}
                    className={`h-8 rounded-lg text-[12px] font-medium ${
                      nutritionTab === 'saved'
                        ? 'bg-[#141418] border border-white/[0.10] text-[#00E5FF]'
                        : 'text-[#8E8E98]'
                    }`}
                  >
                    Saved Meals
                  </button>
                  <button
                    type="button"
                    onClick={() => setNutritionTab('custom')}
                    className={`h-8 rounded-lg text-[12px] font-medium ${
                      nutritionTab !== 'saved'
                        ? 'bg-[#141418] border border-white/[0.10] text-[#FF5A5F]'
                        : 'text-[#8E8E98]'
                    }`}
                  >
                    Custom Macros
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0A0A0C] border border-white/[0.07]">
                  <button
                    type="button"
                    onClick={() => setNutritionTab('custom')}
                    className={`h-8 rounded-lg text-[12px] font-medium ${
                      nutritionTab === 'custom'
                        ? 'bg-[#141418] border border-white/[0.10] text-[#FF5A5F]'
                        : 'text-[#8E8E98]'
                    }`}
                  >
                    Quick Meal
                  </button>
                  <button
                    type="button"
                    onClick={() => setNutritionTab('totals')}
                    className={`h-8 rounded-lg text-[12px] font-medium ${
                      nutritionTab === 'totals'
                        ? 'bg-[#141418] border border-white/[0.10] text-[#B8FF3B]'
                        : 'text-[#8E8E98]'
                    }`}
                  >
                    Add to Totals
                  </button>
                </div>
              )}

              {actionError && (
                <div className="rounded-xl bg-[#FF5A5F]/10 border border-[#FF5A5F]/35 px-3 py-2 text-[12px] text-[#FF5A5F]">
                  {actionError}
                </div>
              )}

              {nutritionTab === 'saved' && preferences.nutrition_mode === 'meal_plan' ? (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {loadingData ? (
                    <div className="text-[12px] font-mono text-[#8E8E98] py-6 text-center">
                      Loading saved meals…
                    </div>
                  ) : mealSummaries.length === 0 ? (
                    <div className="rounded-xl bg-[#0A0A0C] border border-dashed border-white/[0.10] p-4 text-center space-y-2">
                      <p className="text-[12px] text-[#8E8E98]">No saved meals yet.</p>
                      <button
                        type="button"
                        onClick={() => setNutritionTab('custom')}
                        className="text-[12px] font-mono text-[#00E5FF]"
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
                        className="w-full rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-3 flex items-center justify-between gap-3 hover:border-[#B8FF3B]/45 text-left transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-[#F5F5F7] truncate flex items-center gap-1.5">
                            <Utensils className="w-3.5 h-3.5 text-[#B8FF3B] shrink-0" />
                            <span>{meal.name}</span>
                          </div>
                          <div className="text-[11px] font-mono text-[#8E8E98] mt-0.5">
                            {MEAL_SLOT_LABELS[meal.meal_slot]} · P {Math.round(totals.protein_g)}g · C{' '}
                            {Math.round(totals.carbs_g)}g · F {Math.round(totals.fat_g)}g
                          </div>
                        </div>
                        <div className="shrink-0 flex items-center gap-2">
                          <UnitDisplay
                            type="energy"
                            value={totals.energy_kcal}
                            className="text-[12px]"
                          />
                          <Check className="w-4 h-4 text-[#B8FF3B]" />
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
                      className="w-full h-10 px-3 rounded-xl bg-[#0A0A0C] border border-white/[0.09] text-[13px] text-[#F5F5F7] placeholder:text-[#8E8E98]/60 focus:outline-none focus:border-[#FF5A5F]"
                    />
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-2.5">
                      <label className="block text-[10px] font-mono uppercase text-[#8E8E98] mb-0.5">
                        Energy ({preferences.primary_energy_unit === 'kj' ? 'kJ' : 'kcal'})
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        inputMode="numeric"
                        value={macroEnergy}
                        onChange={(e) => setMacroEnergy(e.target.value)}
                        className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
                      />
                    </div>
                    <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-2.5">
                      <label className="block text-[10px] font-mono uppercase text-[#00E5FF] mb-0.5">
                        Protein (g)
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        inputMode="decimal"
                        value={macroProtein}
                        onChange={(e) => setMacroProtein(e.target.value)}
                        className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
                      />
                    </div>
                    <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-2.5">
                      <label className="block text-[10px] font-mono uppercase text-[#B8FF3B] mb-0.5">
                        Carbs (g)
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        inputMode="decimal"
                        value={macroCarbs}
                        onChange={(e) => setMacroCarbs(e.target.value)}
                        className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
                      />
                    </div>
                    <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-2.5">
                      <label className="block text-[10px] font-mono uppercase text-[#FF5A5F] mb-0.5">
                        Fat (g)
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        inputMode="decimal"
                        value={macroFat}
                        onChange={(e) => setMacroFat(e.target.value)}
                        className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
                      />
                    </div>
                  </div>

                  {(preferences.custom_nutrients ?? []).length > 0 && (
                    <div className="grid grid-cols-2 gap-2">
                      {preferences.custom_nutrients.map((def) => (
                        <div
                          key={def.key}
                          className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-2.5"
                        >
                          <label className="block text-[10px] font-mono uppercase text-[#8E8E98] mb-0.5">
                            {def.label} ({def.unit})
                          </label>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            inputMode="decimal"
                            placeholder="0"
                            value={macroMicros[def.key] ?? ''}
                            onChange={(e) =>
                              setMacroMicros((prev) => ({
                                ...prev,
                                [def.key]: e.target.value,
                              }))
                            }
                            className="w-full bg-transparent text-[14px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setMacroEstimated((p) => !p)}
                    className={`w-full h-9 px-3 rounded-xl border text-[11px] font-mono flex items-center justify-between ${
                      macroEstimated
                        ? 'bg-[#B8FF3B]/10 border-[#B8FF3B]/45 text-[#B8FF3B]'
                        : 'bg-[#0A0A0C] border-white/[0.08] text-[#8E8E98]'
                    }`}
                  >
                    <span>Mark as Estimated</span>
                    <span>{macroEstimated ? 'TRUE' : 'FALSE'}</span>
                  </button>

                  <button
                    type="submit"
                    disabled={savingNutrition}
                    className="w-full h-11 rounded-xl bg-[#FF5A5F] text-[#0A0A0C] text-[14px] font-semibold disabled:opacity-60"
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
            className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4"
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-[#141418] border border-white/[0.10] p-4 space-y-3.5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Zap className="w-4 h-4 text-[#00E5FF]" />
                  <h2 className="text-[15px] font-semibold text-[#F5F5F7]">
                    Log Unscheduled Exercise
                  </h2>
                </div>
                <button type="button" onClick={closeModal} className="text-[#8E8E98]">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {actionError && (
                <div className="rounded-xl bg-[#FF5A5F]/10 border border-[#FF5A5F]/35 px-3 py-2 text-[12px] text-[#FF5A5F]">
                  {actionError}
                </div>
              )}

              <form onSubmit={handleQuickUnscheduledSet} className="space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#8E8E98] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={exSearch}
                    onChange={(e) => setExSearch(e.target.value)}
                    placeholder="Filter exercises…"
                    className="w-full h-9 pl-9 pr-3 rounded-xl bg-[#0A0A0C] border border-white/[0.08] text-[13px] text-[#F5F5F7] placeholder:text-[#8E8E98]/60 focus:outline-none focus:border-[#00E5FF]/50"
                  />
                </div>

                <select
                  value={selectedExId}
                  onChange={(e) => setSelectedExId(e.target.value)}
                  disabled={loadingData}
                  className="w-full h-11 px-3 rounded-xl bg-[#0A0A0C] border border-white/[0.09] text-[13px] text-[#F5F5F7] focus:outline-none focus:border-[#00E5FF]"
                >
                  {filteredExercises.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name} ({ex.primary_muscle})
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-3">
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[10px] font-mono uppercase text-[#8E8E98]">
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
                    <input
                      type="number"
                      step="any"
                      min="0"
                      inputMode="decimal"
                      value={exWeight}
                      onChange={(e) => setExWeight(e.target.value)}
                      className="w-full bg-transparent text-[16px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
                    />
                  </div>

                  <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-3">
                    <label className="block text-[10px] font-mono uppercase text-[#8E8E98] mb-1">
                      Reps
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      inputMode="numeric"
                      value={exReps}
                      onChange={(e) => setExReps(e.target.value)}
                      className="w-full bg-transparent text-[16px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setExEstimated((prev) => !prev)}
                  className={`w-full h-9 px-3.5 rounded-xl border text-[11px] font-mono flex items-center justify-between ${
                    exEstimated
                      ? 'bg-[#B8FF3B]/10 border-[#B8FF3B]/40 text-[#B8FF3B]'
                      : 'bg-[#0A0A0C] border-white/[0.08] text-[#8E8E98]'
                  }`}
                >
                  <span>Mark as Estimated</span>
                  <span>{exEstimated ? 'TRUE' : 'FALSE'}</span>
                </button>

                <button
                  type="submit"
                  disabled={savingEx || loadingData}
                  className="w-full h-11 rounded-xl bg-[#00E5FF] text-[#0A0A0C] text-[14px] font-semibold disabled:opacity-60"
                >
                  {savingEx ? 'Logging…' : 'Log Set'}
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
          onExerciseCreated={(ex) => setExercises((prev) => [ex, ...prev])}
          onSaved={({ split, splitExercises }) => {
            emitAppDataUpdated({ scope: 'splits', split, splitExercises });
            router.refresh();
            closeModal();
          }}
        />
      )}
    </QuickActionContext.Provider>
  );
}
