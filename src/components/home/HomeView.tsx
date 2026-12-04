'use client';

import React, { useMemo, useRef, useState } from 'react';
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
import { useAppData, useWorkoutSession } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { accentColorVar } from '@/lib/accentColors';
import { createClient } from '@/lib/supabase/client';
import { useUndoToast } from '@/lib/useUndoToast';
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
import { generateDailyPriorityGoal } from '@/lib/progressionEngine';
import {
  formatRecurrenceSummary,
  getTodayIsoDate,
  isSplitScheduledOnDate,
} from '@/lib/schedule';
import type { NutritionLog } from '@/types/database';

const GOAL_BADGE_LABELS: Record<string, string> = {
  close_to_jump: 'Unlock Jump',
  stalled: 'Break Plateau',
  progression: 'Weight Jump',
  baseline: 'Baseline Focus',
  rest: 'Recovery',
};

export function HomeView() {
  const router = useRouter();
  const {
    preferences,
    sessionMode,
    setSessionMode,
    activeSplitOverrideId,
    setActiveSplitOverrideId,
  } = usePreferences();
  const {
    userId,
    splits,
    splitExercises,
    exercises,
    historyByExercise,
    nutritionLogs,
    foodItems,
    meals,
    mealIngredients,
    mealSchedules,
    pendingWorkoutSyncCount,
    isOffline,
    upsertNutritionLog,
    replaceNutritionLog,
    removeNutritionLog,
  } = useAppData();
  const { setExerciseIdx, setSetIdx, setSessionCompleted } = useWorkoutSession();
  const { undoState, showUndo, clearUndo } = useUndoToast();
  const [actionError, setActionError] = useState<string | null>(null);

  const todayIso = getTodayIsoDate();

  const exercisesById = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );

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
        sessionMode === 'short' && selectedSplit.short_enabled ? se.include_in_short : true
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
        exerciseName: exercisesById.get(se.exercise_id)?.name ?? 'Exercise',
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
    exercisesById,
    historyByExercise,
    preferences,
    scheduledTodaySplits,
    selectedSplit,
    sessionMode,
  ]);

  const handleOpenCoachWorkout = (focusExerciseId?: string | null) => {
    if (!selectedSplit) {
      router.push('/workout');
      return;
    }
    setActiveSplitOverrideId(selectedSplit.id);
    if (focusExerciseId) {
      const idx = activeSplitExercises.findIndex((se) => se.exercise_id === focusExerciseId);
      if (idx >= 0) {
        setExerciseIdx(idx);
        setSetIdx(0);
        setSessionCompleted(false);
      }
    }
    router.push('/workout');
  };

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
    () => new Map(foodItems.map((f) => [f.id, f])),
    [foodItems]
  );

  const nextMealCardRef = useRef<HTMLDivElement | null>(null);

  const scheduledMealsToday = useMemo(
    () =>
      getScheduledMealsForDate(
        meals,
        mealIngredients,
        foodById,
        mealSchedules,
        todayLogs,
        todayIso,
        resolvedTargets.profileId
      ),
    [foodById, mealIngredients, mealSchedules, meals, resolvedTargets.profileId, todayIso, todayLogs]
  );

  const nextMeal = useMemo(
    () => scheduledMealsToday.find((m) => !m.isCompleted) ?? null,
    [scheduledMealsToday]
  );

  const handleCompleteNextMeal = async (item: ScheduledMealItem) => {
    setActionError(null);
    const tempId = `optimistic-${Date.now()}`;
    const optimistic: NutritionLog = {
      id: tempId,
      user_id: userId,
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

    upsertNutritionLog(optimistic);

    try {
      const supabase = createClient();
      const saved = await logScheduledMeal(supabase, userId, item, todayIso);
      replaceNutritionLog(tempId, saved);
      showUndo(saved.id, item.meal.name);
    } catch (err) {
      removeNutritionLog(tempId);
      setActionError(err instanceof Error ? err.message : 'Failed to log meal.');
    }
  };

  const handleUndoMeal = async () => {
    if (!undoState) return;
    const targetId = undoState.logId;
    clearUndo();
    removeNutritionLog(targetId);

    try {
      const supabase = createClient();
      await deleteNutritionLog(supabase, userId, targetId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to undo meal.');
    }
  };

  const energyPct =
    resolvedTargets.energy_kcal > 0
      ? Math.min(100, Math.round((totals.energy_kcal / resolvedTargets.energy_kcal) * 100))
      : 0;

  const macroBars = [
    {
      key: 'protein',
      label: 'Protein',
      val: totals.protein_g,
      target: resolvedTargets.protein_g,
      unit: 'g',
      color: 'var(--accent-cyan)',
    },
    {
      key: 'carbs',
      label: 'Carbs',
      val: totals.carbs_g,
      target: resolvedTargets.carbs_g,
      unit: 'g',
      color: 'var(--accent-lime)',
    },
    {
      key: 'fat',
      label: 'Fat',
      val: totals.fat_g,
      target: resolvedTargets.fat_g,
      unit: 'g',
      color: 'var(--accent-coral)',
    },
    ...(preferences.custom_nutrients ?? []).map((def) => ({
      key: def.key,
      label: def.label,
      val: totals.micros[def.key] ?? 0,
      target: resolvedTargets.custom_targets[def.key] ?? def.target,
      unit: def.unit,
      color: accentColorVar(def.color),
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
      subtitle={
        pendingWorkoutSyncCount > 0
          ? `${dateLabel} · ${isOffline ? 'Offline' : 'Syncing'} (${pendingWorkoutSyncCount})`
          : dateLabel
      }
      compactHeader
      rightSlot={
        <Link
          href="/settings"
          aria-label="Unit Settings"
          className="w-10 h-10 rounded-xl bg-surface border border-line flex items-center justify-center text-muted hover:text-ink"
        >
          <SlidersHorizontal className="w-4 h-4" />
        </Link>
      }
    >
      {actionError && (
        <div className="mb-2.5 rounded-xl bg-danger/10 border border-danger/35 px-3 py-2 text-[12px] text-danger">
          {actionError}
        </div>
      )}

      <div className="flex flex-col gap-3">
        {/* 1. PROMINENT HERO CARD: COACH · DAILY PRIORITY */}
        <section
          data-testid="widget-priority-goal"
          className="rounded-2xl bg-accent/10 border-2 border-accent/45 p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-accent text-on-accent flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </span>
              <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-accent truncate">
                Coach · Daily Priority
              </span>
            </div>
            <span className="px-2 py-0.5 rounded-md bg-accent/15 border border-accent/35 text-[9px] font-mono font-semibold uppercase text-accent shrink-0">
              {GOAL_BADGE_LABELS[dailyGoal.category] ?? 'Priority'}
            </span>
          </div>

          <p className="text-[16px] sm:text-[17px] font-bold text-ink leading-snug">
            {dailyGoal.headline}
          </p>

          {selectedSplit && (
            <button
              type="button"
              onClick={() => handleOpenCoachWorkout(dailyGoal.focusExerciseId)}
              className="w-full h-11 px-4 rounded-xl bg-accent text-on-accent text-[13px] font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.99] transition-transform"
            >
              <span>
                {dailyGoal.focusExerciseName
                  ? `Train ${dailyGoal.focusExerciseName}`
                  : `Start ${selectedSplit.name}`}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </section>

        {/* 2. TODAY'S SPLIT WIDGET (Spacious touch targets separating mode switch & Workout nav) */}
        <section
          data-testid="widget-today-split"
          className="rounded-2xl bg-surface border border-line p-3.5 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Dumbbell className="w-3.5 h-3.5 text-accent shrink-0" />
              <span className="text-[10px] font-mono uppercase tracking-wider text-muted">
                {selectedSplit
                  ? isSplitScheduledOnDate(selectedSplit, todayIso)
                    ? "Today's Split"
                    : 'Selected Split'
                  : 'Rest Day'}
              </span>
            </div>
            {selectedSplit && (
              <span className="text-[11px] font-mono text-muted shrink-0">
                {activeSplitExercises.length} exercises ·{' '}
                {formatRecurrenceSummary(selectedSplit)}
              </span>
            )}
          </div>

          {selectedSplit ? (
            <>
              <div className="text-[16px] font-semibold text-ink truncate">
                {selectedSplit.name}
              </div>

              <div className="flex items-center gap-2.5 pt-0.5">
                {selectedSplit.short_enabled && (
                  <div className="inline-flex rounded-xl bg-canvas border border-line p-1 gap-0.5 shrink-0">
                    {(['regular', 'short'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setSessionMode(m)}
                        className={`h-9 min-w-[68px] px-3 rounded-lg text-[11px] font-mono uppercase transition-colors ${
                          sessionMode === m
                            ? 'bg-positive text-on-positive font-semibold'
                            : 'text-muted'
                        }`}
                      >
                        {m === 'regular' ? 'Regular' : 'Short'}
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => handleOpenCoachWorkout(null)}
                  className="flex-1 h-11 px-4 rounded-xl bg-canvas border border-line-strong text-ink text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 hover:border-accent/45"
                >
                  <span>Open Workout</span>
                  <ArrowRight className="w-4 h-4 text-accent" />
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between gap-2.5">
              <span className="text-[13px] font-medium text-ink">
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
                  className="h-10 px-3 rounded-xl bg-canvas border border-line-strong text-[12px] font-mono text-accent focus:outline-none"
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
                  className="h-10 px-3 rounded-xl bg-secondary/15 border border-secondary/40 text-secondary text-[12px] font-mono inline-flex items-center"
                >
                  + Create Split
                </Link>
              )}
            </div>
          )}
        </section>

        {/* 3. NEXT MEAL WIDGET (Highlighted above Daily Macros, hidden in Overall Macros Only mode) */}
        {preferences.nutrition_mode === 'meal_plan' && (
          <section
            data-testid="widget-next-meal"
            className="relative overflow-hidden rounded-2xl bg-positive/10 border border-positive/40 p-3.5 space-y-2"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Utensils className="w-3.5 h-3.5 text-positive" />
                <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-positive">
                  Next Meal
                </span>
              </div>
              {nextMeal?.schedule.scheduled_time && (
                <span className="text-[10px] font-mono text-ink font-semibold">
                  {formatTimeShort(nextMeal.schedule.scheduled_time)}
                </span>
              )}
            </div>

            {nextMeal ? (
              <div ref={nextMealCardRef} className="overflow-hidden rounded-xl">
                <motion.div
                  drag="x"
                  dragDirectionLock
                  dragMomentum={false}
                  dragConstraints={{ left: 0, right: 320 }}
                  dragElastic={0.05}
                  onDragEnd={(_e, info) => {
                    const width = nextMealCardRef.current?.offsetWidth ?? 320;
                    if (info.offset.x >= width * 0.85) {
                      void handleCompleteNextMeal(nextMeal);
                    }
                  }}
                  className="rounded-xl bg-canvas border border-positive/25 px-3 py-2.5 space-y-2 cursor-grab active:cursor-grabbing"
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold text-ink">
                        {nextMeal.meal.name}
                      </div>
                      <div className="text-[11px] font-mono text-muted flex items-center gap-1.5 flex-wrap">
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
                      className="h-9 px-3.5 rounded-lg bg-positive text-on-positive text-[12px] font-semibold inline-flex items-center gap-1 shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Log</span>
                    </button>
                  </div>

                  {nextMeal.ingredients.length > 0 && (
                    <div className="pt-1.5 border-t border-line flex flex-wrap gap-1.5">
                      {nextMeal.ingredients.map((ing) => (
                        <span
                          key={ing.id}
                          className="px-2 py-0.5 rounded-md bg-surface border border-line text-[11px] font-mono text-ink/90"
                        >
                          {ing.quantity}× {ing.foodItem.name}
                        </span>
                      ))}
                    </div>
                  )}
                </motion.div>
              </div>
            ) : (
              <div className="rounded-xl bg-canvas border border-line px-3 py-2.5 flex items-center justify-between">
                <span className="text-[12px] text-muted">
                  {scheduledMealsToday.length > 0
                    ? 'All meals logged for today.'
                    : 'No meals scheduled today.'}
                </span>
                <Link
                  href="/nutrition"
                  className="text-[12px] font-mono text-positive hover:underline"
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
                  className="absolute inset-x-0 bottom-0 bg-elevated border-t border-positive/50 px-3 py-2 flex items-center justify-between gap-2"
                >
                  <span className="text-[11px] font-mono text-ink truncate">
                    Logged {undoState.mealName}
                  </span>
                  <button
                    type="button"
                    onClick={handleUndoMeal}
                    className="px-2.5 py-1 rounded-md bg-positive text-on-positive text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Undo</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        )}

        {/* 4. MACRO PROGRESS BARS WIDGET */}
        <section
          data-testid="widget-macro-progress"
          className="rounded-2xl bg-surface border border-line p-3.5 space-y-2"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 min-w-0">
              <Flame className="w-3.5 h-3.5 text-danger shrink-0" />
              <span className="text-[10px] font-mono uppercase tracking-wider text-muted">
                Daily Macros
              </span>
              {resolvedTargets.profileName && (
                <span
                  className="px-2 py-0.5 rounded text-[9px] font-mono uppercase border border-line-strong"
                  style={{ color: accentColorVar(resolvedTargets.profileColor) }}
                >
                  {resolvedTargets.profileName}
                </span>
              )}
            </div>
            <div className="text-[11px] font-mono text-muted flex items-baseline gap-1 shrink-0">
              <UnitDisplay
                type="energy"
                value={totals.energy_kcal}
                primaryClassName="text-[12px] font-mono font-semibold text-ink tabular-nums"
                secondaryClassName="text-[11px] font-mono text-muted tabular-nums"
              />
              <span>/</span>
              <UnitDisplay
                type="energy"
                value={resolvedTargets.energy_kcal}
                primaryClassName="text-[11px] font-mono text-muted tabular-nums"
                secondaryClassName="text-[10px] font-mono text-muted/80 tabular-nums"
              />
            </div>
          </div>

          <div className="h-1.5 rounded-full bg-canvas overflow-hidden border border-line">
            <div
              className="h-full rounded-full bg-positive transition-all duration-300"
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
                    <span className="text-muted">{m.label}</span>
                    <span className="text-ink tabular-nums">
                      {Math.round(m.val)}
                      <span className="text-muted">
                        /{Math.round(m.target)}
                        {m.unit}
                      </span>
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-canvas overflow-hidden">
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
      </div>

      {/* REMAINING MACROS BREAKDOWN */}
      <section
        data-testid="widget-remaining-macros"
        className="mt-3 rounded-2xl bg-surface border border-line p-4 space-y-3"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[12px] font-mono uppercase tracking-wider text-muted">
            Remaining Today
          </h2>
          <Link href="/nutrition" className="text-[11px] font-mono text-accent hover:underline">
            Full Log →
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl bg-canvas border border-line p-3">
            <div className="text-[10px] font-mono uppercase text-muted">Energy</div>
            <div className="mt-1">
              {remaining.energy_kcal >= 0 ? (
                <UnitDisplay
                  type="energy"
                  value={remaining.energy_kcal}
                  primaryClassName="text-[15px] font-mono font-semibold text-positive tabular-nums"
                />
              ) : (
                <span className="text-[14px] font-mono font-semibold text-danger tabular-nums">
                  +<UnitDisplay type="energy" value={Math.abs(remaining.energy_kcal)} /> over
                </span>
              )}
            </div>
          </div>

          {[
            { label: 'Protein', rem: remaining.protein_g, color: 'var(--accent-cyan)' },
            { label: 'Carbs', rem: remaining.carbs_g, color: 'var(--accent-lime)' },
            { label: 'Fat', rem: remaining.fat_g, color: 'var(--accent-coral)' },
          ].map((m) => (
            <div key={m.label} className="rounded-xl bg-canvas border border-line p-3">
              <div className="text-[10px] font-mono uppercase" style={{ color: m.color }}>
                {m.label}
              </div>
              <div
                className={`text-[15px] font-mono font-semibold mt-1 tabular-nums ${
                  m.rem >= 0 ? 'text-ink' : 'text-danger'
                }`}
              >
                {m.rem >= 0
                  ? `${Math.round(m.rem)}g left`
                  : `+${Math.round(Math.abs(m.rem))}g over`}
              </div>
            </div>
          ))}
        </div>

        {remaining.custom.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {remaining.custom.map((c) => (
              <div
                key={c.key}
                className="rounded-xl bg-canvas border border-line p-2.5 flex items-center justify-between"
              >
                <span className="text-[11px] font-mono text-muted truncate">{c.label}</span>
                <span
                  className={`text-[12px] font-mono font-semibold tabular-nums ${
                    c.remaining >= 0 ? 'text-ink' : 'text-danger'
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
