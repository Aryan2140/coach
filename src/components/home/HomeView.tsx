'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Activity, Calendar, Settings } from 'lucide-react';
import {
  computeElapsedMs,
  computeRemainingMs,
  formatDurationClock,
  getModalityMeta,
  readCardioTimerState,
  type CardioTimerState,
} from '@/lib/cardio';
import { FriendsHomeWidget } from '@/components/home/FriendsHomeWidget';
import { MacroProgressWidget } from '@/components/home/MacroProgressWidget';
import { NextMealWidget } from '@/components/home/NextMealWidget';
import { RemainingMacrosCard } from '@/components/home/RemainingMacrosCard';
import { SetupChecklistCard } from '@/components/home/SetupChecklistCard';
import { TodaySplitWidget } from '@/components/home/TodaySplitWidget';
import type { HomeWidgetId } from '@/lib/homeLayout';
import { needsInitialMacroSetup } from '@/lib/tdeeCalculator';
import { resolveExerciseWeightMode } from '@/lib/units';
import {
  readCachedFriendsOverview,
  useFriendsOverview,
} from '@/lib/useFriendsOverview';
import { useHomeLayout } from '@/lib/useHomeLayout';
import {
  EndOfPhaseModal,
  PhaseQuickActionSheet,
  PhaseSetupModal,
} from '@/components/nutrition/NutritionPhaseModals';
import {
  useAppData,
  useWorkoutSession,
} from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { useQuickActions } from '@/components/providers/QuickActionProvider';
import { SplitShareModal } from '@/components/settings/SplitShareModal';
import { AppShell } from '@/components/shell/AppShell';
import { SwitchSplitModal } from '@/components/workout/SwitchSplitModal';
import {
  aggregateDailyNutrition,
  computeRemainingMacros,
  getResolvedMacroTargets,
  getScheduledMealsForDate,
  type ScheduledMealItem,
} from '@/lib/nutrition';
import { formatPhasePillText, isActiveDeloadPhase } from '@/lib/nutritionCoach';
import {
  deleteNutritionLog,
  logScheduledMeal,
} from '@/lib/nutritionMutations';
import {
  evaluateSplitProgression,
  generateDailyPriorityGoal,
  type LoggedSetInput,
} from '@/lib/progressionEngine';
import { getTodayIsoDate, isSplitScheduledOnDate } from '@/lib/schedule';
import { createClient } from '@/lib/supabase/client';
import { useNutritionPhase } from '@/lib/useNutritionPhase';
import { useUndoToast } from '@/lib/useUndoToast';
import {
  getActiveSplitQueue,
  getResumeSetIndex,
  getTargetSetsForSplitExercise,
  isSessionFromTodayOrActive,
} from '@/lib/workoutHelpers';
import type { NutritionLog } from '@/types/database';

export function HomeView() {
  const router = useRouter();
  const {
    preferences,
    sessionMode,
    setSessionMode,
    activeSplitOverrideId,
    setActiveSplitOverrideId,
    activeWorkoutLogId,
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
    upsertSplit,
    addExercises,
  } = useAppData();
  const {
    setExerciseIdx,
    setSetIdx,
    setSessionCompleted,
    setSwitchedExerciseId,
    loggedSlots,
    exerciseSetCursors,
  } = useWorkoutSession();
  const { openLogMacros, openCreateSplit } = useQuickActions();
  const { undoState, showUndo, clearUndo } = useUndoToast(4000);

  const [shareMode, setShareMode] = useState<'import' | null>(null);
  const [switchSplitOpen, setSwitchSplitOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [phaseQuickOpen, setPhaseQuickOpen] = useState(false);
  const [phaseSetupOpen, setPhaseSetupOpen] = useState(false);
  const [endPhaseOpen, setEndPhaseOpen] = useState(false);

  const homeLayout = useHomeLayout(userId);
  const cachedFriends = readCachedFriendsOverview(userId);
  const friendsEnabledOnHome =
    Boolean(userId) &&
    !homeLayout.hidden.friends &&
    cachedFriends?.settings.home_friends_widget_enabled !== false;

  const { data: friendsOverview, loading: friendsLoading } = useFriendsOverview(
    friendsEnabledOnHome,
    userId
  );

  const {
    activePhase,
    templates: phaseTemplates,
    progress: phaseProgress,
    busy: phaseBusy,
    todayIso: phaseTodayIso,
    startPhase,
    togglePausePhase,
    extendPhaseWeeks,
    updatePhaseTargets,
    startQueuedPhase,
  } = useNutritionPhase(userId);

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

  const activeSplitExercises = useMemo(
    () => getActiveSplitQueue(selectedSplit, splitExercises, sessionMode),
    [selectedSplit, splitExercises, sessionMode]
  );

  const dailyGoal = useMemo(() => {
    const targetSplit = selectedSplit ?? scheduledTodaySplits[0] ?? null;
    if (!targetSplit || activeSplitExercises.length === 0) {
      return generateDailyPriorityGoal([], preferences);
    }
    const items = activeSplitExercises.map((se) => {
      const ex = exercisesById.get(se.exercise_id);
      const allSessions = historyByExercise[se.exercise_id] ?? [];
      const priorSessions = allSessions.filter(
        (sess) => !isSessionFromTodayOrActive(sess, todayIso, activeWorkoutLogId)
      );
      const todayLoggedSets: LoggedSetInput[] = [];
      for (const sess of allSessions) {
        if (!isSessionFromTodayOrActive(sess, todayIso, activeWorkoutLogId)) continue;
        for (const s of sess.sets) {
          if (s.isWarmup) continue;
          if (s.splitExerciseId && s.splitExerciseId !== se.id) continue;
          todayLoggedSets.push(s);
        }
      }
      return {
        config: {
          exerciseId: se.exercise_id,
          exerciseName: ex?.name ?? 'Exercise',
          targetSets: getTargetSetsForSplitExercise(
            se,
            sessionMode,
            targetSplit.short_enabled
          ),
          repMin: se.rep_min,
          repMax: se.rep_max,
          weightStepKg: Number(se.weight_step_kg),
        },
        primaryMuscle: ex?.primary_muscle,
        secondaryMuscles: ex?.secondary_muscles,
        equipment: ex?.equipment,
        movementPattern: ex?.movement_pattern,
        sortOrder: se.sort_order,
        sessions: priorSessions,
        todayLoggedSets,
      };
    });
    const evaluation = evaluateSplitProgression({
      splitId: targetSplit.id,
      splitName: targetSplit.name,
      plan: targetSplit.progression_plan ?? null,
      exercises: items,
      currentDateIso: todayIso,
    });
    return generateDailyPriorityGoal(items, preferences, {
      splitId: targetSplit.id,
      splitName: targetSplit.name,
      plan: targetSplit.progression_plan ?? null,
      evaluation,
    });
  }, [
    activeSplitExercises,
    activeWorkoutLogId,
    exercisesById,
    historyByExercise,
    preferences,
    scheduledTodaySplits,
    selectedSplit,
    sessionMode,
    todayIso,
  ]);

  const handleOpenCoachWorkout = (focusExerciseId?: string | null) => {
    if (!selectedSplit) {
      router.push('/workout');
      return;
    }
    setActiveSplitOverrideId(selectedSplit.id);
    setSwitchedExerciseId(null);
    if (focusExerciseId) {
      const idx = activeSplitExercises.findIndex(
        (se) => se.exercise_id === focusExerciseId
      );
      if (idx >= 0) {
        const se = activeSplitExercises[idx];
        const totalSets = getTargetSetsForSplitExercise(
          se,
          sessionMode,
          selectedSplit.short_enabled
        );
        const resumeIdx = getResumeSetIndex(
          se.id,
          totalSets,
          loggedSlots,
          exerciseSetCursors[se.id]
        );
        setExerciseIdx(idx);
        setSetIdx(resumeIdx);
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
    [
      foodById,
      mealIngredients,
      mealSchedules,
      meals,
      resolvedTargets.profileId,
      todayIso,
      todayLogs,
    ]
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

  const [cardioTimer, setCardioTimer] = useState<CardioTimerState | null>(null);
  const [cardioNowMs, setCardioNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!userId) return;
    const sync = () => {
      const s = readCardioTimerState(userId);
      setCardioTimer(s?.running ? s : null);
      setCardioNowMs(Date.now());
    };
    sync();
    const id = window.setInterval(sync, 1000);
    return () => window.clearInterval(id);
  }, [userId]);

  const dateLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const handleCycleSplit = (delta: -1 | 1) => {
    if (splits.length <= 1) return;
    const currentIdx = selectedSplit
      ? splits.findIndex((s) => s.id === selectedSplit.id)
      : 0;
    const safeIdx = currentIdx >= 0 ? currentIdx : 0;
    const nextIdx = (safeIdx + delta + splits.length) % splits.length;
    setActiveSplitOverrideId(splits[nextIdx].id);
  };

  return (
    <AppShell
      title="Today"
      compactBottomClearance
      subtitle={
        pendingWorkoutSyncCount > 0
          ? `${dateLabel} · ${isOffline ? 'Offline' : 'Syncing'} (${pendingWorkoutSyncCount})`
          : dateLabel
      }
      rightSlot={
        <Link
          href="/settings?section=themes"
          aria-label="Theme Settings"
          className="w-11 h-11 min-w-11 min-h-11 rounded-full glass-button flex items-center justify-center text-muted hover:text-ink transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Settings className="w-4 h-4" aria-hidden="true" />
        </Link>
      }
    >
      {activePhase && (
        <div className="mb-2.5 flex items-center">
          <button
            type="button"
            onClick={() => {
              if (phaseProgress?.isEnded) {
                setEndPhaseOpen(true);
              } else {
                setPhaseQuickOpen(true);
              }
            }}
            className={`h-8 max-w-full px-3 rounded-full glass-button text-[11px] font-medium inline-flex items-center gap-1.5 tabular-nums transition-colors truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              phaseProgress?.isEnded
                ? 'border-accent/50 text-ink'
                : 'text-ink hover:border-line-strong'
            }`}
          >
            <Calendar className="w-3 h-3 text-muted shrink-0" aria-hidden="true" />
            <span className="truncate">
              {formatPhasePillText(activePhase, phaseTodayIso)}
            </span>
          </button>
        </div>
      )}

      {cardioTimer && (
        <Link
          href="/cardio"
          className="mb-2.5 flex items-center justify-between rounded-2xl glass-card px-3.5 py-2 text-[12px] font-medium text-ink hover:border-line-strong transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <Activity className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
            <span className="truncate">
              {getModalityMeta(cardioTimer.modality).shortLabel} running
            </span>
          </span>
          <span className="font-semibold text-accent tabular-nums shrink-0">
            {formatDurationClock(
              cardioTimer.mode === 'countdown'
                ? Math.ceil(computeRemainingMs(cardioTimer, cardioNowMs) / 1000)
                : Math.floor(computeElapsedMs(cardioTimer, cardioNowMs) / 1000)
            )}
          </span>
        </Link>
      )}

      {actionError && (
        <div
          role="alert"
          className="mb-2.5 rounded-xl bg-danger/10 border border-danger/35 px-3 py-2 text-[12px] text-danger"
        >
          {actionError}
        </div>
      )}

      <SetupChecklistCard
        userId={userId}
        hasSplit={splits.length > 0}
        hasCustomMacros={!needsInitialMacroSetup(preferences)}
        onCreateSplit={openCreateSplit}
      />

      <div className="flex flex-col gap-2.5 sm:gap-3 md:grid md:grid-cols-2 md:gap-3">
        {homeLayout.order.map((widgetId: HomeWidgetId) => {
          if (homeLayout.hidden[widgetId]) return null;

          if (widgetId === 'today_split') {
            return (
              <div
                key="today_split"
                className={
                  preferences.nutrition_mode !== 'meal_plan' ||
                  homeLayout.hidden.next_meal
                    ? 'md:col-span-2'
                    : ''
                }
              >
                <TodaySplitWidget
                  splits={splits}
                  selectedSplit={selectedSplit}
                  dailyGoal={dailyGoal}
                  isDeloadActive={isActiveDeloadPhase(activePhase, phaseTodayIso)}
                  activeExerciseCount={activeSplitExercises.length}
                  sessionMode={sessionMode}
                  onSetSessionMode={setSessionMode}
                  onCycleSplit={handleCycleSplit}
                  onOpenSwitchSplit={() => setSwitchSplitOpen(true)}
                  onOpenWorkout={() => handleOpenCoachWorkout(null)}
                  onCreateSplit={openCreateSplit}
                  onImportSplit={() => setShareMode('import')}
                />
              </div>
            );
          }

          if (widgetId === 'friends') {
            if (!friendsEnabledOnHome) {
              return null;
            }
            if (friendsOverview?.settings.home_friends_widget_enabled === false) {
              return null;
            }
            if (!friendsOverview) {
              if (!friendsLoading) return null;
              return (
                <div
                  key="friends"
                  data-testid="widget-friends-skeleton"
                  className="md:col-span-2 rounded-2xl glass-card p-4 space-y-2.5 animate-pulse"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="h-3.5 w-16 rounded bg-recessed" />
                    <div className="h-7 w-16 rounded-full bg-recessed" />
                  </div>
                  <div className="h-4 w-3/4 rounded bg-recessed" />
                  <div className="h-3 w-1/2 rounded bg-recessed" />
                </div>
              );
            }
            return (
              <div key="friends" className="md:col-span-2">
                <FriendsHomeWidget overview={friendsOverview} />
              </div>
            );
          }

          if (widgetId === 'next_meal') {
            if (preferences.nutrition_mode !== 'meal_plan') return null;
            return (
              <NextMealWidget
                key="next_meal"
                nextMeal={nextMeal}
                hasScheduledMealsToday={scheduledMealsToday.length > 0}
                undoState={undoState}
                onCompleteMeal={handleCompleteNextMeal}
                onUndoMeal={handleUndoMeal}
              />
            );
          }

          if (widgetId === 'macro_progress') {
            return (
              <div key="macro_progress" className="md:col-span-2">
                <MacroProgressWidget
                  totals={totals}
                  resolvedTargets={resolvedTargets}
                  customNutrients={preferences.custom_nutrients ?? []}
                  onOpenLogMacros={openLogMacros}
                />
              </div>
            );
          }

          if (widgetId === 'remaining_macros') {
            return (
              <div key="remaining_macros" className="md:col-span-2">
                <RemainingMacrosCard remaining={remaining} />
              </div>
            );
          }

          return null;
        })}
      </div>

      <SwitchSplitModal
        isOpen={switchSplitOpen}
        onClose={() => setSwitchSplitOpen(false)}
        splits={splits}
        splitExercises={splitExercises}
        activeSplitId={selectedSplit?.id ?? null}
        title={selectedSplit ? 'Change Split' : 'Start a Split'}
        onSelectSplit={(splitId) => {
          setActiveSplitOverrideId(splitId);
        }}
        onCreateSplit={openCreateSplit}
        onImportSplit={() => setShareMode('import')}
      />

      <SplitShareModal
        mode={shareMode}
        split={null}
        splitExercises={[]}
        exercises={exercises}
        onClose={() => setShareMode(null)}
        onImported={({
          split,
          splitExercises: rows,
          createdCustomExercises,
        }) => {
          if (createdCustomExercises.length) {
            addExercises(createdCustomExercises);
          }
          upsertSplit(split, rows);
          setActiveSplitOverrideId(split.id);
        }}
      />

      <PhaseQuickActionSheet
        isOpen={phaseQuickOpen}
        onClose={() => setPhaseQuickOpen(false)}
        phase={activePhase}
        todayIso={phaseTodayIso}
        busy={phaseBusy}
        onTogglePause={togglePausePhase}
        onAdjustWeeks={extendPhaseWeeks}
        onUpdateTargets={updatePhaseTargets}
        onSwitchPhase={() => {
          setPhaseQuickOpen(false);
          setPhaseSetupOpen(true);
        }}
        onOpenEndFlow={() => {
          setPhaseQuickOpen(false);
          setEndPhaseOpen(true);
        }}
      />

      <EndOfPhaseModal
        isOpen={endPhaseOpen}
        onClose={() => setEndPhaseOpen(false)}
        phase={activePhase}
        busy={phaseBusy}
        onExtendWeeks={async (weeks) => {
          await extendPhaseWeeks(weeks);
          setEndPhaseOpen(false);
        }}
        onSwitchToSetup={() => {
          setEndPhaseOpen(false);
          setPhaseSetupOpen(true);
        }}
        onStartRamp={async (input) => {
          await startPhase(input);
          setEndPhaseOpen(false);
        }}
        onStartQueued={async () => {
          await startQueuedPhase();
          setEndPhaseOpen(false);
        }}
      />

      <PhaseSetupModal
        isOpen={phaseSetupOpen}
        onClose={() => setPhaseSetupOpen(false)}
        templates={phaseTemplates}
        busy={phaseBusy}
        nutritionLogs={nutritionLogs}
        todayIso={phaseTodayIso}
        onSave={async (input) => {
          await startPhase(input);
          setPhaseSetupOpen(false);
        }}
      />
    </AppShell>
  );
}
