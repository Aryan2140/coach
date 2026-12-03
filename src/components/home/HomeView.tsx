'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Dumbbell,
  Flame,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { AppShell } from '@/components/shell/AppShell';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { accentHex } from '@/components/nutrition/NutritionSettingsPanel';
import { createClient } from '@/lib/supabase/client';
import { subscribeAppDataUpdated } from '@/lib/events';
import {
  aggregateDailyNutrition,
  computeRemainingMacros,
  formatTimeShort,
  getResolvedMacroTargets,
  getScheduledMealsForDate,
  MEAL_SLOT_LABELS,
  type ScheduledMealItem,
} from '@/lib/nutrition';
import { deleteNutritionLog, logScheduledMeal } from '@/lib/nutritionMutations';
import {
  generateDailyPriorityGoal,
  type ExerciseSessionHistory,
} from '@/lib/progressionEngine';
import {
  formatRecurrenceSummary,
  getTodayIsoDate,
  isSplitScheduledOnDate,
} from '@/lib/schedule';
import type {
  FoodItem,
  Meal,
  MealIngredient,
  MealSchedule,
  NutritionLog,
  Split,
  SplitExercise,
} from '@/types/database';

interface HomeViewProps {
  initialSplits: Split[];
  initialSplitExercises: (SplitExercise & { exercise_name?: string })[];
  initialHistoryByExercise: Record<string, ExerciseSessionHistory[]>;
  initialMeals: Meal[];
  initialMealIngredients: MealIngredient[];
  initialFoodItems: FoodItem[];
  initialMealSchedules: MealSchedule[];
  initialNutritionLogs: NutritionLog[];
}

export function HomeView({
  initialSplits,
  initialSplitExercises,
  initialHistoryByExercise,
  initialMeals,
  initialMealIngredients,
  initialFoodItems,
  initialMealSchedules,
  initialNutritionLogs,
}: HomeViewProps) {
  const router = useRouter();
  const {
    preferences,
    sessionMode,
    setSessionMode,
    activeSplitOverrideId,
    setActiveSplitOverrideId,
  } = usePreferences();

  const [splits, setSplits] = useState(initialSplits);
  const [splitExercises, setSplitExercises] = useState(initialSplitExercises);
  const [historyByExercise, setHistoryByExercise] = useState(initialHistoryByExercise);
  const [nutritionLogs, setNutritionLogs] = useState(initialNutritionLogs);

  const [undoState, setUndoState] = useState<{
    logId: string;
    mealName: string;
  } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  useEffect(() => {
    return subscribeAppDataUpdated((detail) => {
      if (detail.scope === 'nutrition') {
        if (detail.nutritionLog) {
          setNutritionLogs((prev) =>
            prev.some((l) => l.id === detail.nutritionLog!.id)
              ? prev
              : [detail.nutritionLog!, ...prev]
          );
        }
        if (detail.updatedNutritionLog) {
          setNutritionLogs((prev) =>
            prev.map((l) =>
              l.id === detail.updatedNutritionLog!.id ? detail.updatedNutritionLog! : l
            )
          );
        }
        if (detail.deletedNutritionLogId) {
          setNutritionLogs((prev) =>
            prev.filter((l) => l.id !== detail.deletedNutritionLogId)
          );
        }
      }

      if (detail.scope === 'splits' && detail.split) {
        setSplits((prev) => {
          const exists = prev.some((s) => s.id === detail.split!.id);
          return exists
            ? prev.map((s) => (s.id === detail.split!.id ? detail.split! : s))
            : [...prev, detail.split!];
        });
        if (detail.splitExercises) {
          setSplitExercises((prev) => [
            ...prev.filter((se) => se.split_id !== detail.split!.id),
            ...detail.splitExercises!,
          ]);
        }
      }

      if (detail.scope === 'workout' && detail.setLog) {
        const s = detail.setLog;
        setHistoryByExercise((prev) => {
          const existing = prev[s.exercise_id] ?? [];
          const wId = s.workout_log_id;
          const idx = existing.findIndex((sess) => sess.workoutLogId === wId);
          const nextSet = {
            setNumber: s.set_number,
            weightKg: Number(s.weight_kg),
            reps: s.reps,
            isEstimated: s.is_estimated,
            isWarmup: s.is_warmup,
          };
          if (idx >= 0) {
            const copy = [...existing];
            copy[idx] = { ...copy[idx], sets: [...copy[idx].sets, nextSet] };
            return { ...prev, [s.exercise_id]: copy };
          }
          return {
            ...prev,
            [s.exercise_id]: [
              { workoutLogId: wId, startedAt: s.logged_at, sets: [nextSet] },
              ...existing,
            ],
          };
        });
      }
    });
  }, []);

  const todayIso = getTodayIsoDate();

  const scheduledTodaySplits = useMemo(
    () => splits.filter((s) => isSplitScheduledOnDate(s, todayIso)),
    [splits, todayIso]
  );

  const selectedSplit = useMemo(() => {
    if (activeSplitOverrideId) {
      const match = splits.find((s) => s.id === activeSplitOverrideId);
      if (match) return match;
    }
    return scheduledTodaySplits[0] ?? null;
  }, [activeSplitOverrideId, scheduledTodaySplits, splits]);

  const activeSplitExercises = useMemo(() => {
    if (!selectedSplit) return [];
    return splitExercises
      .filter((se) => se.split_id === selectedSplit.id && se.is_active)
      .sort((a, b) => a.sort_order - b.sort_order)
      .filter((se) =>
        sessionMode === 'short' && selectedSplit.short_enabled
          ? se.include_in_short
          : true
      );
  }, [selectedSplit, sessionMode, splitExercises]);

  const dailyGoal = useMemo(() => {
    const targetSplit = selectedSplit ?? scheduledTodaySplits[0] ?? null;
    if (!targetSplit) {
      return generateDailyPriorityGoal([], preferences);
    }
    const items = activeSplitExercises.map((se) => ({
      config: {
        exerciseId: se.exercise_id,
        exerciseName: se.exercise_name ?? 'Exercise',
        targetSets:
          sessionMode === 'short' && targetSplit.short_enabled
            ? se.short_target_sets ?? Math.max(1, se.target_sets - 1)
            : se.target_sets,
        repMin: se.rep_min,
        repMax: se.rep_max,
        weightStepKg: Number(se.weight_step_kg),
      },
      sessions: historyByExercise[se.exercise_id] ?? [],
    }));
    return generateDailyPriorityGoal(items, preferences);
  }, [
    activeSplitExercises,
    historyByExercise,
    preferences,
    scheduledTodaySplits,
    selectedSplit,
    sessionMode,
  ]);

  const todayLogs = useMemo(
    () => nutritionLogs.filter((l) => l.logged_date === todayIso),
    [nutritionLogs, todayIso]
  );

  const resolvedTargets = useMemo(
    () => getResolvedMacroTargets(preferences, todayIso),
    [preferences, todayIso]
  );

  const totals = useMemo(() => aggregateDailyNutrition(todayLogs), [todayLogs]);
  const remaining = useMemo(
    () => computeRemainingMacros(totals, preferences, todayIso),
    [preferences, todayIso, totals]
  );

  const foodById = useMemo(
    () => new Map(initialFoodItems.map((f) => [f.id, f])),
    [initialFoodItems]
  );

  const scheduledMealsToday = useMemo(
    () =>
      getScheduledMealsForDate(
        initialMeals,
        initialMealIngredients,
        foodById,
        initialMealSchedules,
        todayLogs,
        todayIso
      ),
    [
      foodById,
      initialMealIngredients,
      initialMealSchedules,
      initialMeals,
      todayIso,
      todayLogs,
    ]
  );

  const nextMeal = useMemo(
    () => scheduledMealsToday.find((m) => !m.isCompleted) ?? null,
    [scheduledMealsToday]
  );

  const handleCompleteNextMeal = async (item: ScheduledMealItem) => {
    const tempId = `optimistic-${Date.now()}`;
    const optimistic: NutritionLog = {
      id: tempId,
      user_id: item.meal.user_id,
      logged_date: todayIso,
      logged_at: new Date().toISOString(),
      entry_type: 'meal_log',
      meal_id: item.meal.id,
      food_item_id: null,
      label: item.meal.name,
      servings: 1,
      energy_kcal: item.totals.energy_kcal,
      protein_g: item.totals.protein_g,
      carbs_g: item.totals.carbs_g,
      fat_g: item.totals.fat_g,
      micros: item.totals.micros,
      is_estimated: false,
      notes: null,
      created_at: new Date().toISOString(),
    };

    setNutritionLogs((prev) => [optimistic, ...prev]);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const saved = await logScheduledMeal(supabase, user.id, item, todayIso);
      setNutritionLogs((prev) => prev.map((l) => (l.id === tempId ? saved : l)));

      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      setUndoState({ logId: saved.id, mealName: item.meal.name });
      undoTimerRef.current = setTimeout(() => {
        setUndoState(null);
        undoTimerRef.current = null;
      }, 4000);

      router.refresh();
    } catch {
      setNutritionLogs((prev) => prev.filter((l) => l.id !== tempId));
    }
  };

  const handleUndoMeal = async () => {
    if (!undoState) return;
    const targetId = undoState.logId;
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoState(null);
    setNutritionLogs((prev) => prev.filter((l) => l.id !== targetId));

    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    await deleteNutritionLog(supabase, user.id, targetId);
    router.refresh();
  };

  const energyPct =
    resolvedTargets.energy_kcal > 0
      ? Math.min(
          100,
          Math.round((totals.energy_kcal / resolvedTargets.energy_kcal) * 100)
        )
      : 0;

  const macroBars = [
    {
      key: 'protein',
      label: 'Protein',
      val: totals.protein_g,
      target: resolvedTargets.protein_g,
      unit: 'g',
      color: '#00E5FF',
    },
    {
      key: 'carbs',
      label: 'Carbs',
      val: totals.carbs_g,
      target: resolvedTargets.carbs_g,
      unit: 'g',
      color: '#B8FF3B',
    },
    {
      key: 'fat',
      label: 'Fat',
      val: totals.fat_g,
      target: resolvedTargets.fat_g,
      unit: 'g',
      color: '#FF5A5F',
    },
    ...(preferences.custom_nutrients ?? []).map((def) => ({
      key: def.key,
      label: def.label,
      val: totals.micros[def.key] ?? 0,
      target: resolvedTargets.custom_targets[def.key] ?? def.target,
      unit: def.unit,
      color: accentHex(def.color),
    })),
  ];

  const dateLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  return (
    <AppShell
      title="Today"
      subtitle={dateLabel}
      compactHeader
      rightSlot={
        <Link
          href="/settings"
          aria-label="Unit Settings"
          className="w-8 h-8 rounded-lg bg-[#141418] border border-white/[0.08] flex items-center justify-center text-[#8E8E98] hover:text-[#F5F5F7]"
        >
          <SlidersHorizontal className="w-4 h-4" />
        </Link>
      }
    >
      {/* STRICT ABOVE-THE-FOLD CONTAINER (iPhone 16 Pro 100dvh minus header & bottom nav) */}
      <div className="min-h-[calc(100dvh-136px)] flex flex-col justify-between gap-2.5">
        {/* 1. TODAY'S SPLIT WIDGET */}
        <section
          data-testid="widget-today-split"
          className="rounded-2xl bg-[#141418] border border-white/[0.08] p-3 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Dumbbell className="w-3.5 h-3.5 text-[#00E5FF] shrink-0" />
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#8E8E98]">
                {selectedSplit
                  ? isSplitScheduledOnDate(selectedSplit, todayIso)
                    ? "Today's Split"
                    : 'Selected Split'
                  : 'Rest Day'}
              </span>
            </div>

            {selectedSplit?.short_enabled && (
              <div className="inline-flex rounded-lg bg-[#0A0A0C] border border-white/[0.08] p-0.5 shrink-0">
                {(['regular', 'short'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSessionMode(m)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-mono uppercase transition-colors ${
                      sessionMode === m
                        ? 'bg-[#B8FF3B] text-[#0A0A0C] font-semibold'
                        : 'text-[#8E8E98]'
                    }`}
                  >
                    {m === 'regular' ? 'Regular' : 'Short'}
                  </button>
                ))}
              </div>
            )}
          </div>

          {selectedSplit ? (
            <div className="flex items-center justify-between gap-2.5">
              <div className="min-w-0">
                <div className="text-[15px] font-semibold text-[#F5F5F7] truncate">
                  {selectedSplit.name}
                </div>
                <div className="text-[11px] font-mono text-[#8E8E98]">
                  {activeSplitExercises.length} exercises ·{' '}
                  {formatRecurrenceSummary(selectedSplit)}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveSplitOverrideId(selectedSplit.id);
                  router.push('/workout');
                }}
                className="h-8 px-3 rounded-xl bg-[#00E5FF] text-[#0A0A0C] text-[12px] font-semibold inline-flex items-center gap-1 shrink-0"
              >
                <span>Train</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-[#F5F5F7]">
                Recovery Day — no split scheduled
              </span>
              {splits.length > 0 ? (
                <select
                  aria-label="Start any split"
                  defaultValue=""
                  onChange={(e) => {
                    if (!e.target.value) return;
                    setActiveSplitOverrideId(e.target.value);
                    router.push('/workout');
                  }}
                  className="h-8 px-2.5 rounded-xl bg-[#0A0A0C] border border-white/[0.10] text-[11px] font-mono text-[#00E5FF] focus:outline-none"
                >
                  <option value="" disabled>
                    Start Split…
                  </option>
                  {splits.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              ) : (
                <Link
                  href="/settings"
                  className="h-8 px-2.5 rounded-xl bg-[#9D6BFF]/15 border border-[#9D6BFF]/40 text-[#9D6BFF] text-[11px] font-mono inline-flex items-center"
                >
                  + Create Split
                </Link>
              )}
            </div>
          )}
        </section>

        {/* 2. MACRO PROGRESS BARS WIDGET */}
        <section
          data-testid="widget-macro-progress"
          className="rounded-2xl bg-[#141418] border border-white/[0.08] p-3 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Flame className="w-3.5 h-3.5 text-[#FF5A5F] shrink-0" />
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#8E8E98]">
                Daily Macros
              </span>
              {resolvedTargets.profileName && (
                <span
                  className="px-1.5 py-0.5 rounded text-[9px] font-mono uppercase truncate border border-white/[0.10]"
                  style={{ color: accentHex(resolvedTargets.profileColor) }}
                >
                  {resolvedTargets.profileName}
                </span>
              )}
            </div>
            <div className="text-[11px] font-mono text-[#8E8E98] flex items-baseline gap-1 shrink-0">
              <UnitDisplay
                type="energy"
                value={totals.energy_kcal}
                primaryClassName="text-[12px] font-mono font-semibold text-[#F5F5F7] tabular-nums"
                secondaryClassName="text-[11px] font-mono text-[#8E8E98] tabular-nums"
              />
              <span>/</span>
              <UnitDisplay
                type="energy"
                value={resolvedTargets.energy_kcal}
                primaryClassName="text-[11px] font-mono text-[#8E8E98] tabular-nums"
                secondaryClassName="text-[10px] font-mono text-[#8E8E98]/80 tabular-nums"
              />
            </div>
          </div>

          <div className="h-1.5 rounded-full bg-[#0A0A0C] overflow-hidden border border-white/[0.05]">
            <div
              className="h-full rounded-full bg-[#B8FF3B] transition-all duration-300"
              style={{ width: `${energyPct}%` }}
            />
          </div>

          <div className="space-y-1.5 pt-0.5">
            {macroBars.map((m) => {
              const pct =
                m.target > 0 ? Math.min(100, Math.round((m.val / m.target) * 100)) : 0;
              return (
                <div key={m.key} className="space-y-0.5">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-[#8E8E98]">{m.label}</span>
                    <span className="text-[#F5F5F7] tabular-nums">
                      {Math.round(m.val)}
                      <span className="text-[#8E8E98]">
                        /{Math.round(m.target)}
                        {m.unit}
                      </span>
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#0A0A0C] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${pct}%`, backgroundColor: m.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 3. NEXT MEAL WIDGET (Hidden automatically in Overall Macros Only mode) */}
        {preferences.nutrition_mode === 'meal_plan' && (
          <section
            data-testid="widget-next-meal"
            className="relative overflow-hidden rounded-2xl bg-[#141418] border border-white/[0.08] p-3 space-y-2"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Utensils className="w-3.5 h-3.5 text-[#B8FF3B]" />
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#8E8E98]">
                  Next Meal
                </span>
              </div>
              {nextMeal?.schedule.scheduled_time && (
                <span className="text-[10px] font-mono text-[#00E5FF]">
                  {formatTimeShort(nextMeal.schedule.scheduled_time)}
                </span>
              )}
            </div>

            {nextMeal ? (
              <motion.div
                drag="x"
                dragConstraints={{ left: 0, right: 110 }}
                dragElastic={0.18}
                onDragEnd={(_e, info) => {
                  if (info.offset.x > 65) {
                    void handleCompleteNextMeal(nextMeal);
                  }
                }}
                className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] px-3 py-2 flex items-center justify-between gap-2.5 cursor-grab active:cursor-grabbing"
              >
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-[#F5F5F7] truncate">
                    {nextMeal.meal.name}
                  </div>
                  <div className="text-[11px] font-mono text-[#8E8E98] flex items-center gap-1.5 flex-wrap">
                    <span>{MEAL_SLOT_LABELS[nextMeal.meal.meal_slot]}</span>
                    <span>·</span>
                    <UnitDisplay
                      type="energy"
                      value={nextMeal.totals.energy_kcal}
                      className="text-[11px]"
                    />
                    <span>·</span>
                    <span>
                      P{Math.round(nextMeal.totals.protein_g)} C
                      {Math.round(nextMeal.totals.carbs_g)} F
                      {Math.round(nextMeal.totals.fat_g)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleCompleteNextMeal(nextMeal)}
                  aria-label={`Log ${nextMeal.meal.name}`}
                  className="h-8 px-3 rounded-lg bg-[#B8FF3B] text-[#0A0A0C] text-[12px] font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Log</span>
                </button>
              </motion.div>
            ) : (
              <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.06] px-3 py-2 flex items-center justify-between">
                <span className="text-[12px] text-[#8E8E98]">
                  {scheduledMealsToday.length > 0
                    ? 'All meals logged for today.'
                    : 'No meals scheduled today.'}
                </span>
                <Link
                  href="/nutrition"
                  className="text-[11px] font-mono text-[#B8FF3B] hover:underline"
                >
                  Manage
                </Link>
              </div>
            )}

            {/* 4-Second Slide-Up Undo Bar */}
            <AnimatePresence>
              {undoState && (
                <motion.div
                  data-testid="home-meal-undo-bar"
                  initial={{ y: '100%', opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: '100%', opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-x-0 bottom-0 bg-[#1B1B22] border-t border-[#B8FF3B]/50 px-3 py-2 flex items-center justify-between gap-2"
                >
                  <span className="text-[11px] font-mono text-[#F5F5F7] truncate">
                    Logged {undoState.mealName}
                  </span>
                  <button
                    type="button"
                    onClick={handleUndoMeal}
                    className="px-2.5 py-1 rounded-md bg-[#B8FF3B] text-[#0A0A0C] text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Undo</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        )}

        {/* 4. DAILY PRIORITY GOAL WIDGET */}
        <section
          data-testid="widget-priority-goal"
          className="rounded-2xl bg-[#141418] border border-white/[0.08] p-3 space-y-1"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#00E5FF]" />
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#00E5FF]">
                Daily Priority Goal
              </span>
            </div>
            <Link
              href="/workout"
              className="text-[10px] font-mono text-[#8E8E98] hover:text-[#00E5FF]"
            >
              Workout →
            </Link>
          </div>
          <p className="text-[13px] font-medium text-[#F5F5F7] leading-snug">
            {dailyGoal.headline}
          </p>
        </section>
      </div>

      {/* BELOW-THE-FOLD: REMAINING MACROS BREAKDOWN */}
      <section
        data-testid="widget-remaining-macros"
        className="mt-5 rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-3"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[12px] font-mono uppercase tracking-wider text-[#8E8E98]">
            Remaining Today
          </h2>
          <Link href="/nutrition" className="text-[11px] font-mono text-[#00E5FF] hover:underline">
            Full Log →
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-3">
            <div className="text-[10px] font-mono uppercase text-[#8E8E98]">Energy</div>
            <div className="mt-1">
              {remaining.energy_kcal >= 0 ? (
                <UnitDisplay
                  type="energy"
                  value={remaining.energy_kcal}
                  primaryClassName="text-[15px] font-mono font-semibold text-[#B8FF3B] tabular-nums"
                />
              ) : (
                <span className="text-[14px] font-mono font-semibold text-[#FF5A5F] tabular-nums">
                  +<UnitDisplay type="energy" value={Math.abs(remaining.energy_kcal)} /> over
                </span>
              )}
            </div>
          </div>

          {[
            { label: 'Protein', rem: remaining.protein_g, color: '#00E5FF' },
            { label: 'Carbs', rem: remaining.carbs_g, color: '#B8FF3B' },
            { label: 'Fat', rem: remaining.fat_g, color: '#FF5A5F' },
          ].map((m) => (
            <div
              key={m.label}
              className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-3"
            >
              <div className="text-[10px] font-mono uppercase" style={{ color: m.color }}>
                {m.label}
              </div>
              <div
                className={`text-[15px] font-mono font-semibold mt-1 tabular-nums ${
                  m.rem >= 0 ? 'text-[#F5F5F7]' : 'text-[#FF5A5F]'
                }`}
              >
                {m.rem >= 0 ? `${Math.round(m.rem)}g left` : `+${Math.round(Math.abs(m.rem))}g over`}
              </div>
            </div>
          ))}
        </div>

        {remaining.custom.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {remaining.custom.map((c) => (
              <div
                key={c.key}
                className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-2.5 flex items-center justify-between"
              >
                <span className="text-[11px] font-mono text-[#8E8E98] truncate">{c.label}</span>
                <span
                  className={`text-[12px] font-mono font-semibold tabular-nums ${
                    c.remaining >= 0 ? 'text-[#F5F5F7]' : 'text-[#FF5A5F]'
                  }`}
                >
                  {c.remaining >= 0
                    ? `${Math.round(c.remaining)}${c.unit}`
                    : `+${Math.round(Math.abs(c.remaining))}${c.unit}`}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </AppShell>
  );
}
