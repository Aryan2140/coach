'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Dumbbell, Plus, Settings, Share2 } from 'lucide-react';
import { AppShell } from '@/components/shell/AppShell';
import { FeatureTipBanner } from '@/components/ui/FeatureTipBanner';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { SmartEmptyState } from '@/components/ui/SmartEmptyState';
import { useAppData, useWorkoutSession } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { useQuickActions } from '@/components/providers/QuickActionProvider';
import { isCardioFinisherActive } from '@/lib/cardio';
import { selectBestInRangePreFill } from '@/lib/progressionQueries';
import {
  cancelRestTimerPush,
  scheduleRestTimerPush,
} from '@/lib/notifications';
import {
  adjustRestDuration,
  clampRestSeconds,
  computeRestRemainingMs,
  computeRestRemainingSeconds,
  formatRestClock,
  isRestTimerRunning,
  readRestTimerState,
  startRestTimer,
  stopRestTimer,
  writeRestTimerState,
  type RestTimerState,
} from '@/lib/restTimer';
import { ActiveSetCard } from '@/components/workout/ActiveSetCard';
import { ExerciseInfoModal } from '@/components/workout/ExerciseInfoModal';
import { ExerciseLibraryModal } from '@/components/workout/ExerciseLibraryModal';
import { ExerciseListModal } from '@/components/workout/ExerciseListModal';
import { ExerciseSwitcherDrawer } from '@/components/workout/ExerciseSwitcherDrawer';
import { LoggedSetsDrawer, type LoggedExerciseGroup } from '@/components/workout/LoggedSetsDrawer';
import { OfflineSyncBanner } from '@/components/workout/OfflineSyncBanner';
import { SplitBuilderModal } from '@/components/workout/SplitBuilderModal';
import { SwitchSplitModal } from '@/components/workout/SwitchSplitModal';
import { WorkoutSessionComplete } from '@/components/workout/WorkoutSessionComplete';
import { WorkoutSlideControls } from '@/components/workout/WorkoutSlideControls';
import { SplitShareModal } from '@/components/settings/SplitShareModal';
import {
  buildCoachAdviceSentence,
  calculateNextSessionTarget,
  evaluateSplitProgression,
  type LoggedSetInput,
} from '@/lib/progressionEngine';
import {
  applyDeloadToExerciseTarget,
  getDeloadTargetSets,
  isActiveDeloadPhase,
} from '@/lib/nutritionCoach';
import { getTodayIsoDate, isSplitScheduledOnDate } from '@/lib/schedule';
import { lbsToKg } from '@/lib/units';
import {
  computeFriendE1RM,
  didSetBeatPrEvent,
  selectWorkoutPrChasePill,
} from '@/lib/friends';
import { emitFriendsUpdated, useFriendsOverview } from '@/lib/useFriendsOverview';
import { useNutritionPhase } from '@/lib/useNutritionPhase';
import {
  buildExerciseListItems,
  getActiveSplitQueue,
  getRememberedExerciseDefault,
  getResumeSetIndex,
  getSetProgressionHighlight,
  getTargetSetsForSplitExercise,
  hydrateTodaySplitLoggedSlots,
  isSessionFromTodayOrActive,
  saveRememberedExerciseDefault,
  toLocalIsoDate,
  type ExerciseListItem,
} from '@/lib/workoutHelpers';
import {
  normalizeExerciseWeightModes,
  normalizeWeightMode,
  resolveExerciseWeightMode,
} from '@/lib/units';
import type { Exercise, SetLog, Split, SplitExercise, WeightMode } from '@/types/database';

export function WorkoutView() {
  const {
    preferences,
    updatePreferences,
    sessionMode,
    setSessionMode,
    activeSplitOverrideId,
    setActiveSplitOverrideId,
    activeWorkoutLogId,
    setActiveWorkoutLogId,
  } = usePreferences();
  const {
    userId,
    splits,
    splitExercises,
    exercises,
    historyByExercise,
    upsertSplit,
    addExercises,
    recordSetLog,
    removeSetLogs,
    queueWorkoutSyncOp,
    triggerWorkoutSync,
    pendingWorkoutSyncCount,
    isSyncingWorkouts,
    isOffline,
  } = useAppData();
  const {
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
    resetCursor,
  } = useWorkoutSession();
  const { openLogUnscheduled } = useQuickActions();
  const { activePhase, todayIso: phaseTodayIso } = useNutritionPhase(userId);
  const { data: friendsOverview } = useFriendsOverview(Boolean(userId), userId);
  const isDeloadActive = isActiveDeloadPhase(activePhase, phaseTodayIso);
  const router = useRouter();

  const [direction, setDirection] = useState(1);
  const [deleteToast, setDeleteToast] = useState<string | null>(null);
  const [prBeatBanner, setPrBeatBanner] = useState<string | null>(null);
  const [manualSessionReset, setManualSessionReset] = useState(false);

  const [infoExercise, setInfoExercise] = useState<Exercise | null>(null);
  const [switchSheetOpen, setSwitchSheetOpen] = useState(false);
  const [splitSwitcherOpen, setSplitSwitcherOpen] = useState(false);
  const [loggedSheetOpen, setLoggedSheetOpen] = useState(false);
  const [exerciseListOpen, setExerciseListOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingSplit, setEditingSplit] = useState<Split | null>(null);
  const [shareMode, setShareMode] = useState<'import' | 'export' | null>(null);

  const [restTimer, setRestTimer] = useState<RestTimerState>(() =>
    readRestTimerState(userId)
  );
  const [restNowMs, setRestNowMs] = useState(() => Date.now());
  const [skipConfirmOpen, setSkipConfirmOpen] = useState(false);

  const restIsRunning = isRestTimerRunning(restTimer, restNowMs);
  const restRemainingSeconds = computeRestRemainingSeconds(restTimer, restNowMs);

  useEffect(() => {
    if (restTimer.startedAtMs === null) return;

    const tick = () => {
      const now = Date.now();
      setRestNowMs(now);
      if (computeRestRemainingMs(restTimer, now) <= 0) {
        const stopped = stopRestTimer(restTimer);
        setRestTimer(stopped);
        writeRestTimerState(userId, stopped);
        setSkipConfirmOpen(false);
        if (document.visibilityState === 'visible') {
          void cancelRestTimerPush();
        }
      }
    };

    const id = window.setInterval(tick, 250);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        tick();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', tick);

    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', tick);
    };
  }, [restTimer, userId]);

  const exercisesById = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );

  const todayIso = getTodayIsoDate();

  const activeSplit = useMemo(() => {
    if (activeSplitOverrideId) {
      const override = splits.find((s) => s.id === activeSplitOverrideId);
      if (override) return override;
    }
    const scheduled = splits.find((s) => isSplitScheduledOnDate(s, todayIso));
    return scheduled ?? splits[0] ?? null;
  }, [activeSplitOverrideId, splits, todayIso]);

  const activeQueue = useMemo(
    () => getActiveSplitQueue(activeSplit, splitExercises, sessionMode),
    [activeSplit, sessionMode, splitExercises]
  );

  // Merge today's synced history slots with in-memory loggedSlots so switching exercises,
  // reloading, or checking another split never loses set completion state.
  const effectiveLoggedSlots = useMemo(() => {
    if (manualSessionReset) return loggedSlots;
    const hydrated = hydrateTodaySplitLoggedSlots(
      activeQueue,
      historyByExercise,
      todayIso,
      activeWorkoutLogId
    );
    // Also hydrate unscheduled sets logged today for any switched exercise
    const unscheduledSlots: typeof loggedSlots = {};
    for (const [exId, sessions] of Object.entries(historyByExercise)) {
      let count = 0;
      const todayUnschedSets: Array<{
        setLogId: string;
        weightKg: number;
        reps: number;
        isEstimated: boolean;
        loggedAt: string;
        setNumber: number;
      }> = [];
      for (const sess of sessions) {
        if (!isSessionFromTodayOrActive(sess, todayIso, activeWorkoutLogId)) continue;
        for (const s of sess.sets) {
          if (!s.setLogId || s.isWarmup) continue;
          if (s.splitExerciseId !== null && s.splitExerciseId !== undefined) continue;
          todayUnschedSets.push({
            setLogId: s.setLogId,
            weightKg: Number(s.weightKg),
            reps: s.reps,
            isEstimated: s.isEstimated,
            loggedAt: s.loggedAt ?? sess.startedAt,
            setNumber: s.setNumber,
          });
        }
      }
      todayUnschedSets.sort(
        (a, b) =>
          new Date(a.loggedAt).getTime() - new Date(b.loggedAt).getTime() ||
          a.setNumber - b.setNumber
      );
      for (const s of todayUnschedSets) {
        const key = `unscheduled:${exId}:${count}`;
        unscheduledSlots[key] = {
          setLogId: s.setLogId,
          weightKg: s.weightKg,
          reps: s.reps,
          isEstimated: s.isEstimated,
          loggedAt: s.loggedAt,
        };
        count += 1;
      }
    }
    return { ...hydrated, ...unscheduledSlots, ...loggedSlots };
  }, [
    activeQueue,
    activeWorkoutLogId,
    historyByExercise,
    loggedSlots,
    manualSessionReset,
    todayIso,
  ]);

  // Resolve switched (unscheduled / infinity sets) exercise if active
  const switchedExercise = useMemo(
    () => (switchedExerciseId ? exercisesById.get(switchedExerciseId) ?? null : null),
    [exercisesById, switchedExerciseId]
  );

  // If the switched exercise already exists in any split, inherit its config (weights/reps/rest/advice)
  const matchedSplitExerciseForSwitched = useMemo<SplitExercise | null>(() => {
    if (!switchedExercise) return null;
    const inActiveSplit =
      activeSplit &&
      splitExercises.find(
        (se) => se.split_id === activeSplit.id && se.exercise_id === switchedExercise.id && se.is_active
      );
    if (inActiveSplit) return inActiveSplit;
    const inAnyActiveSplit = splitExercises.find(
      (se) => se.exercise_id === switchedExercise.id && se.is_active
    );
    if (inAnyActiveSplit) return inAnyActiveSplit;
    return splitExercises.find((se) => se.exercise_id === switchedExercise.id) ?? null;
  }, [activeSplit, splitExercises, switchedExercise]);

  const rememberedForSwitched = useMemo(
    () =>
      switchedExercise && !matchedSplitExerciseForSwitched
        ? getRememberedExerciseDefault(userId, switchedExercise.id)
        : null,
    [matchedSplitExerciseForSwitched, switchedExercise, userId]
  );

  const isSwitchedMode = Boolean(switchedExercise);

  const safeExerciseIdx = Math.min(exerciseIdx, Math.max(0, activeQueue.length - 1));
  const currentSplitExercise = activeQueue[safeExerciseIdx] ?? null;
  const splitCurrentExercise = currentSplitExercise
    ? exercisesById.get(currentSplitExercise.exercise_id) ?? null
    : null;

  const currentExercise = isSwitchedMode ? switchedExercise : splitCurrentExercise;

  const rawTotalSetsForCurrent = isSwitchedMode
    ? Math.max(switchedSetIdx + 1, 1)
    : currentSplitExercise
    ? getTargetSetsForSplitExercise(
        currentSplitExercise,
        sessionMode,
        activeSplit?.short_enabled
      )
    : 1;

  const totalSetsForCurrent =
    !isSwitchedMode && isDeloadActive
      ? getDeloadTargetSets(rawTotalSetsForCurrent)
      : rawTotalSetsForCurrent;

  const safeSetIdx = isSwitchedMode
    ? Math.max(0, switchedSetIdx)
    : Math.min(setIdx, Math.max(0, totalSetsForCurrent - 1));

  // Effective progression parameters for current view (split exercise OR switched exercise)
  const defaultUnitStepKg =
    preferences.primary_mass_unit === 'lbs' ? Number(lbsToKg(5).toFixed(3)) : 2.5;

  const effectiveRepMin = isSwitchedMode
    ? matchedSplitExerciseForSwitched?.rep_min ?? rememberedForSwitched?.repMin ?? 8
    : currentSplitExercise?.rep_min ?? 8;

  const effectiveRepMax = isSwitchedMode
    ? matchedSplitExerciseForSwitched?.rep_max ?? rememberedForSwitched?.repMax ?? 10
    : currentSplitExercise?.rep_max ?? 10;

  const effectiveWeightStepKg = isSwitchedMode
    ? Number(
        matchedSplitExerciseForSwitched?.weight_step_kg ??
          rememberedForSwitched?.weightStepKg ??
          defaultUnitStepKg
      )
    : Number(currentSplitExercise?.weight_step_kg ?? defaultUnitStepKg);

  const effectiveTargetSetsForAdvice = isSwitchedMode
    ? matchedSplitExerciseForSwitched
      ? (() => {
          const base = getTargetSetsForSplitExercise(
            matchedSplitExerciseForSwitched,
            sessionMode,
            activeSplit?.short_enabled
          );
          return isDeloadActive ? getDeloadTargetSets(base) : base;
        })()
      : isDeloadActive
      ? 2
      : 3
    : totalSetsForCurrent;

  // Split-level wave progression evaluation (with persisted Gemini plan or deterministic fallback
  // plus live intra-session adaptation as sets are logged today)
  const splitProgressionEval = useMemo(() => {
    if (!activeSplit || activeQueue.length === 0) return null;

    const exerciseInputs = activeQueue.map((se) => {
      const ex = exercisesById.get(se.exercise_id);
      const baseTargetSets = getTargetSetsForSplitExercise(
        se,
        sessionMode,
        activeSplit.short_enabled
      );
      const targetSets = isDeloadActive
        ? getDeloadTargetSets(baseTargetSets)
        : baseTargetSets;
      const completedHistory = (historyByExercise[se.exercise_id] ?? []).filter((sess) =>
        manualSessionReset
          ? sess.workoutLogId !== activeWorkoutLogId
          : !isSessionFromTodayOrActive(sess, todayIso, activeWorkoutLogId)
      );

      const todayLoggedSets: LoggedSetInput[] = [];
      for (let sIdx = 0; sIdx < targetSets; sIdx += 1) {
        const slot = effectiveLoggedSlots[`${se.id}:${sIdx}`];
        if (slot) {
          todayLoggedSets.push({
            setLogId: slot.setLogId,
            setNumber: sIdx + 1,
            weightKg: slot.weightKg,
            reps: slot.reps,
            isEstimated: slot.isEstimated,
            loggedAt: slot.loggedAt,
            splitExerciseId: se.id,
          });
        }
      }

      return {
        config: {
          exerciseId: se.exercise_id,
          exerciseName: ex?.name ?? 'Exercise',
          targetSets,
          repMin: se.rep_min,
          repMax: se.rep_max,
          weightStepKg: Number(se.weight_step_kg) || defaultUnitStepKg,
          weightMode: resolveExerciseWeightMode(se.exercise_id, preferences),
        },
        primaryMuscle: ex?.primary_muscle,
        secondaryMuscles: ex?.secondary_muscles,
        equipment: ex?.equipment,
        movementPattern: ex?.movement_pattern,
        sortOrder: se.sort_order,
        sessions: completedHistory,
        todayLoggedSets,
      };
    });

    return evaluateSplitProgression({
      splitId: activeSplit.id,
      splitName: activeSplit.name,
      plan: activeSplit.progression_plan ?? null,
      exercises: exerciseInputs,
      currentDateIso: todayIso,
    });
  }, [
    activeQueue,
    activeSplit,
    activeWorkoutLogId,
    defaultUnitStepKg,
    effectiveLoggedSlots,
    exercisesById,
    historyByExercise,
    isDeloadActive,
    manualSessionReset,
    preferences,
    sessionMode,
    todayIso,
  ]);

  const currentWeightMode: WeightMode = resolveExerciseWeightMode(
    currentExercise?.id,
    preferences
  );

  const currentTarget = useMemo(() => {
    if (!currentExercise) return null;

    let baseTarget = null;
    if (!isSwitchedMode && currentSplitExercise && splitProgressionEval) {
      const evaluated = splitProgressionEval.targetsByExerciseId[currentSplitExercise.exercise_id];
      if (evaluated) baseTarget = evaluated;
    }

    if (!baseTarget) {
      const completedHistory = (historyByExercise[currentExercise.id] ?? []).filter((sess) =>
        manualSessionReset
          ? sess.workoutLogId !== activeWorkoutLogId
          : !isSessionFromTodayOrActive(sess, todayIso, activeWorkoutLogId)
      );

      const todayLoggedSets: LoggedSetInput[] = [];
      if (isSwitchedMode && switchedExercise) {
        for (let i = 0; i < Math.max(effectiveTargetSetsForAdvice, safeSetIdx + 1); i += 1) {
          const slot = effectiveLoggedSlots[`unscheduled:${switchedExercise.id}:${i}`];
          if (slot) {
            todayLoggedSets.push({
              setLogId: slot.setLogId,
              setNumber: i + 1,
              weightKg: slot.weightKg,
              reps: slot.reps,
              isEstimated: slot.isEstimated,
              loggedAt: slot.loggedAt,
              splitExerciseId: null,
            });
          }
        }
      }

      baseTarget = calculateNextSessionTarget(
        {
          exerciseId: currentExercise.id,
          exerciseName: currentExercise.name,
          targetSets: effectiveTargetSetsForAdvice,
          repMin: effectiveRepMin,
          repMax: effectiveRepMax,
          weightStepKg: effectiveWeightStepKg,
          weightMode: currentWeightMode,
        },
        completedHistory,
        {
          isTargeted: true,
          todayLoggedSets,
          currentDateIso: todayIso,
        }
      );
    }

    return isDeloadActive
      ? applyDeloadToExerciseTarget(
          baseTarget,
          currentWeightMode === 'plate' ? 1 : effectiveWeightStepKg
        )
      : baseTarget;
  }, [
    activeWorkoutLogId,
    currentExercise,
    currentSplitExercise,
    currentWeightMode,
    effectiveLoggedSlots,
    effectiveRepMax,
    effectiveRepMin,
    effectiveTargetSetsForAdvice,
    effectiveWeightStepKg,
    historyByExercise,
    isDeloadActive,
    isSwitchedMode,
    manualSessionReset,
    safeSetIdx,
    splitProgressionEval,
    switchedExercise,
    todayIso,
  ]);

  const adviceSetIdx = Math.min(
    safeSetIdx,
    Math.max(0, (currentTarget?.setTargets.length ?? 1) - 1)
  );
  const isBeyondPrescribedSets =
    isSwitchedMode &&
    currentTarget !== null &&
    safeSetIdx >= currentTarget.setTargets.length;

  const adviceSentenceParts = useMemo(() => {
    if (!currentTarget || !currentExercise) return [];
    return buildCoachAdviceSentence(
      currentTarget,
      {
        repMin: effectiveRepMin,
        repMax: effectiveRepMax,
        weightStepKg: effectiveWeightStepKg,
        weightMode: currentWeightMode,
      },
      adviceSetIdx,
      preferences
    );
  }, [
    adviceSetIdx,
    currentExercise,
    currentTarget,
    currentWeightMode,
    effectiveRepMax,
    effectiveRepMin,
    effectiveWeightStepKg,
    preferences,
  ]);

  const slotPrefix = isSwitchedMode && switchedExercise
    ? `unscheduled:${switchedExercise.id}`
    : currentSplitExercise?.id ?? 'none';

  const currentSlotKey =
    slotPrefix !== 'none' ? `${slotPrefix}:${safeSetIdx}` : 'none';

  const currentSetTarget = currentTarget?.setTargets[adviceSetIdx] ?? null;

  const targetRepsForThisSet = currentSetTarget?.targetReps ?? effectiveRepMin;

  const preFill = useMemo(() => {
    if (!currentExercise) {
      return { weightKg: 0, reps: 8, source: 'empty_default' as const };
    }
    const completedHistory = (historyByExercise[currentExercise.id] ?? []).filter((sess) =>
      manualSessionReset
        ? sess.workoutLogId !== activeWorkoutLogId
        : !isSessionFromTodayOrActive(sess, todayIso, activeWorkoutLogId)
    );
    const result = selectBestInRangePreFill(completedHistory, {
      repMin: effectiveRepMin,
      repMax: effectiveRepMax,
      weightStepKg: effectiveWeightStepKg,
      weightMode: currentWeightMode,
    });
    if (
      result.source === 'empty_default' &&
      currentWeightMode === 'mass' &&
      isSwitchedMode &&
      rememberedForSwitched &&
      typeof rememberedForSwitched.weightKg === 'number'
    ) {
      return {
        weightKg: rememberedForSwitched.weightKg,
        reps: rememberedForSwitched.reps ?? effectiveRepMin,
        source: 'most_recent' as const,
      };
    }
    return result;
  }, [
    activeWorkoutLogId,
    currentExercise,
    currentWeightMode,
    effectiveRepMax,
    effectiveRepMin,
    effectiveWeightStepKg,
    historyByExercise,
    isSwitchedMode,
    manualSessionReset,
    rememberedForSwitched,
    todayIso,
  ]);

  const slotOverride = slotOverrides[currentSlotKey];
  const currentRecorded = effectiveLoggedSlots[currentSlotKey];
  const prevSetRecorded =
    slotPrefix !== 'none' && safeSetIdx > 0
      ? effectiveLoggedSlots[`${slotPrefix}:${safeSetIdx - 1}`]
      : undefined;

  const previousWeightForThisSet = currentSetTarget?.previousWeightKg ?? null;
  const previousRepsForThisSet = currentSetTarget?.previousReps ?? 0;
  const targetWeightForThisSet =
    !isBeyondPrescribedSets &&
    currentSetTarget &&
    currentSetTarget.action !== 'baseline' &&
    currentSetTarget.targetWeightKg !== null
      ? currentSetTarget.targetWeightKg
      : null;

  const currentRecordedMatchesMode =
    currentRecorded &&
    (currentRecorded.weightMode === 'plate' ? 'plate' : 'mass') === currentWeightMode;
  const prevSetMatchesMode =
    prevSetRecorded &&
    (prevSetRecorded.weightMode === 'plate' ? 'plate' : 'mass') === currentWeightMode;

  // Per-set weight priority: manual override -> already logged (matching mode) -> this set's own target weight -> previous set today (matching mode) -> prefill
  const weightKg =
    slotOverride?.weightKg ??
    (currentRecordedMatchesMode ? currentRecorded.weightKg : undefined) ??
    targetWeightForThisSet ??
    (prevSetMatchesMode ? prevSetRecorded.weightKg : undefined) ??
    preFill.weightKg;
  const reps =
    slotOverride?.reps ??
    currentRecorded?.reps ??
    (!isBeyondPrescribedSets && currentTarget && currentTarget.action !== 'baseline'
      ? targetRepsForThisSet
      : prevSetRecorded?.reps ?? preFill.reps);
  const isEstimated = slotOverride?.isEstimated ?? currentRecorded?.isEstimated ?? false;

  const progressionHighlight = getSetProgressionHighlight({
    targetWeightKg: targetWeightForThisSet,
    previousWeightKg: previousWeightForThisSet,
    targetReps: targetRepsForThisSet,
    previousReps: previousRepsForThisSet,
    currentWeightKg: weightKg,
    currentReps: reps,
    isAlreadyLogged: Boolean(currentRecorded),
    isTargetedSet: !isBeyondPrescribedSets && Boolean(currentSetTarget?.isTargetedSet),
  });

  const setWeightKg = (nextWeight: number) => {
    setSlotOverrides((prev) => ({
      ...prev,
      [currentSlotKey]: { ...prev[currentSlotKey], weightKg: nextWeight },
    }));
    if (isSwitchedMode && switchedExercise && !matchedSplitExerciseForSwitched) {
      saveRememberedExerciseDefault(userId, switchedExercise.id, {
        weightKg: Number(nextWeight.toFixed(3)),
        weightStepKg: effectiveWeightStepKg,
      });
    }
  };

  const setReps = (nextReps: number) => {
    setSlotOverrides((prev) => ({
      ...prev,
      [currentSlotKey]: { ...prev[currentSlotKey], reps: nextReps },
    }));
    if (isSwitchedMode && switchedExercise && !matchedSplitExerciseForSwitched) {
      saveRememberedExerciseDefault(userId, switchedExercise.id, {
        reps: nextReps,
      });
    }
  };

  const setIsEstimated = (nextEstimated: boolean) => {
    setSlotOverrides((prev) => ({
      ...prev,
      [currentSlotKey]: { ...prev[currentSlotKey], isEstimated: nextEstimated },
    }));
  };

  const handleAdjustRestSeconds = (deltaSeconds: number) => {
    const now = Date.now();
    const next = adjustRestDuration(restTimer, deltaSeconds, now);
    setRestNowMs(now);
    setRestTimer(next);
    writeRestTimerState(userId, next);
    if (next.startedAtMs === null) {
      setSkipConfirmOpen(false);
      void cancelRestTimerPush();
    } else {
      void scheduleRestTimerPush({
        endsAtMs: next.startedAtMs + next.durationSeconds * 1000,
        exerciseName: currentExercise?.name ?? 'Workout',
        nextSetLabel: `Set ${safeSetIdx + 1}/${isSwitchedMode ? '∞' : totalSetsForCurrent} is ready.`,
      });
    }
    if (isSwitchedMode && switchedExercise && !matchedSplitExerciseForSwitched) {
      saveRememberedExerciseDefault(userId, switchedExercise.id, {
        restSeconds: next.durationSeconds,
      });
    }
  };

  const handleClearRestTimer = () => {
    const stopped = stopRestTimer(restTimer);
    setRestTimer(stopped);
    writeRestTimerState(userId, stopped);
    setSkipConfirmOpen(false);
    void cancelRestTimerPush();
  };

  const friendPrChasePill = useMemo(() => {
    if (!currentExercise || !userId || !friendsOverview) return null;
    if (friendsOverview.settings.workout_pr_pills_enabled === false) return null;
    return selectWorkoutPrChasePill({
      exerciseName: currentExercise.name,
      currentUserId: userId,
      recentPrEvents: friendsOverview.recentPrEvents,
      mutedFriendIds: friendsOverview.mutedFriendIds,
      rivalryByExerciseAndFriend: friendsOverview.rivalryByExerciseAndFriend,
      unitPrefs: {
        show_kg: preferences.show_kg,
        show_lbs: preferences.show_lbs,
        primary_mass_unit: preferences.primary_mass_unit,
      },
    });
  }, [
    currentExercise,
    userId,
    friendsOverview,
    preferences.show_kg,
    preferences.show_lbs,
    preferences.primary_mass_unit,
  ]);

  const canGoBack = isSwitchedMode
    ? safeSetIdx > 0
    : safeExerciseIdx > 0 || safeSetIdx > 0;

  const resetEstimateIfUnlogged = (targetSlotKey: string | null) => {
    if (!targetSlotKey || effectiveLoggedSlots[targetSlotKey]) return;
    setSlotOverrides((prev) => {
      if (!prev[targetSlotKey]?.isEstimated) return prev;
      return {
        ...prev,
        [targetSlotKey]: { ...prev[targetSlotKey], isEstimated: false },
      };
    });
  };

  const handleSwitchToExercise = (ex: Exercise) => {
    if (restIsRunning) {
      handleClearRestTimer();
    }
    // Check how many unscheduled sets were already logged today for this exercise
    let nextUnschedIdx = 0;
    while (effectiveLoggedSlots[`unscheduled:${ex.id}:${nextUnschedIdx}`]) {
      nextUnschedIdx += 1;
    }

    // Apply exercise's predefined split rest time or remembered rest time when idle
    const splitMatch =
      (activeSplit &&
        splitExercises.find(
          (se) => se.split_id === activeSplit.id && se.exercise_id === ex.id && se.is_active
        )) ||
      splitExercises.find((se) => se.exercise_id === ex.id && se.is_active) ||
      splitExercises.find((se) => se.exercise_id === ex.id) ||
      null;

    const preferredRest =
      splitMatch?.rest_seconds ?? getRememberedExerciseDefault(userId, ex.id)?.restSeconds;
    if (typeof preferredRest === 'number' && preferredRest > 0) {
      const nextRest: RestTimerState = {
        durationSeconds: clampRestSeconds(preferredRest),
        startedAtMs: null,
      };
      setRestTimer(nextRest);
      writeRestTimerState(userId, nextRest);
    }

    setDirection(1);
    resetEstimateIfUnlogged(`unscheduled:${ex.id}:${nextUnschedIdx}`);
    setSwitchedExerciseId(ex.id);
    setSwitchedSetIdx(nextUnschedIdx);
    setSessionCompleted(false);
    setLibraryOpen(false);
  };

  const handleJumpToSplitExercise = (
    idx: number,
    nextSetIdx: number,
    slotKey: string
  ) => {
    if (restIsRunning) {
      handleClearRestTimer();
    }
    const targetEx = activeQueue[idx];
    if (targetEx && targetEx.rest_seconds > 0) {
      const nextRest: RestTimerState = {
        durationSeconds: clampRestSeconds(targetEx.rest_seconds),
        startedAtMs: null,
      };
      setRestTimer(nextRest);
      writeRestTimerState(userId, nextRest);
    }
    setDirection(idx >= safeExerciseIdx ? 1 : -1);
    resetEstimateIfUnlogged(slotKey);
    setSwitchedExerciseId(null);
    setExerciseIdx(idx);
    setSetIdx(nextSetIdx);
    if (targetEx) {
      setExerciseSetCursors((prev) => ({ ...prev, [targetEx.id]: nextSetIdx }));
    }
    setSessionCompleted(false);
    setSwitchSheetOpen(false);
    setExerciseListOpen(false);
  };

  const handlePrev = () => {
    if (restIsRunning) {
      handleClearRestTimer();
    }
    if (sessionCompleted) {
      setDirection(-1);
      setSessionCompleted(false);
      return;
    }
    if (!canGoBack) return;
    setDirection(-1);

    if (isSwitchedMode && switchedExercise) {
      const prevS = Math.max(0, safeSetIdx - 1);
      resetEstimateIfUnlogged(`unscheduled:${switchedExercise.id}:${prevS}`);
      setSwitchedSetIdx(prevS);
      return;
    }

    if (safeSetIdx > 0) {
      const se = activeQueue[safeExerciseIdx];
      const prevS = safeSetIdx - 1;
      resetEstimateIfUnlogged(se ? `${se.id}:${prevS}` : null);
      setSetIdx(prevS);
      if (se) {
        setExerciseSetCursors((prev) => ({ ...prev, [se.id]: prevS }));
      }
    } else if (safeExerciseIdx > 0) {
      const prevEx = activeQueue[safeExerciseIdx - 1];
      const prevTotalSets = getTargetSetsForSplitExercise(
        prevEx,
        sessionMode,
        activeSplit?.short_enabled
      );
      const targetS = Math.max(0, prevTotalSets - 1);
      resetEstimateIfUnlogged(`${prevEx.id}:${targetS}`);
      setExerciseIdx(safeExerciseIdx - 1);
      setSetIdx(targetS);
      setExerciseSetCursors((prev) => ({ ...prev, [prevEx.id]: targetS }));
    }
  };

  const handleLogAndAdvance = () => {
    if (restIsRunning) {
      setSkipConfirmOpen(true);
      return;
    }
    if (!currentExercise) return;
    if (!isSwitchedMode && (!activeSplit || !currentSplitExercise)) return;

    const nowIso = new Date().toISOString();
    setManualSessionReset(false);

    let wLogId = activeWorkoutLogId;
    if (!wLogId) {
      wLogId = crypto.randomUUID();
      setActiveWorkoutLogId(wLogId);
      queueWorkoutSyncOp({
        id: crypto.randomUUID(),
        op: 'start_session',
        payload: {
          id: wLogId,
          user_id: userId,
          split_id: activeSplit ? activeSplit.id : null,
          title: activeSplit ? activeSplit.name : currentExercise.name,
          session_type: activeSplit
            ? sessionMode === 'short' && activeSplit.short_enabled
              ? 'short'
              : 'regular'
            : 'unscheduled',
          started_at: nowIso,
        },
      });
    }

    const setId = currentRecorded?.setLogId ?? crypto.randomUUID();
    const isPlateMode = currentWeightMode === 'plate';
    const cleanWeight = Number(weightKg.toFixed(3));
    const loggedPlateLevel = isPlateMode ? Math.max(0, Math.round(weightKg)) : null;
    const storedWeightKg = isPlateMode ? 0 : cleanWeight;
    const setNumber = safeSetIdx + 1;

    const optimisticSet: SetLog = {
      id: setId,
      user_id: userId,
      workout_log_id: wLogId,
      exercise_id: currentExercise.id,
      split_exercise_id: isSwitchedMode ? null : currentSplitExercise!.id,
      set_number: setNumber,
      weight_kg: storedWeightKg,
      weight_mode: currentWeightMode,
      plate_level: loggedPlateLevel,
      reps,
      rir: null,
      is_estimated: isEstimated,
      is_warmup: false,
      logged_at: nowIso,
    };

    const nextSlotRecord = {
      setLogId: setId,
      weightKg: isPlateMode ? (loggedPlateLevel ?? 0) : cleanWeight,
      weightMode: currentWeightMode,
      plateLevel: loggedPlateLevel,
      reps,
      isEstimated,
      loggedAt: nowIso,
    };

    const nextEffectiveSlots = {
      ...effectiveLoggedSlots,
      [currentSlotKey]: nextSlotRecord,
    };

    setLoggedSlots((prev) => ({
      ...prev,
      [currentSlotKey]: nextSlotRecord,
    }));
    recordSetLog(optimisticSet);

    queueWorkoutSyncOp({
      id: crypto.randomUUID(),
      op: 'upsert_set',
      payload: {
        id: setId,
        user_id: userId,
        workout_log_id: wLogId,
        exercise_id: currentExercise.id,
        split_exercise_id: isSwitchedMode ? null : currentSplitExercise!.id,
        set_number: setNumber,
        weight_kg: storedWeightKg,
        weight_mode: currentWeightMode,
        plate_level: loggedPlateLevel,
        reps,
        is_estimated: isEstimated,
        is_warmup: false,
        logged_at: nowIso,
      },
    });

    // Check if this logged set is a new personal PR or beats a friend's recent 2-day PR (mass mode only)
    if (!isPlateMode && !isEstimated && cleanWeight > 0 && reps > 0) {
      const loggedE1rm = computeFriendE1RM(cleanWeight, reps);
      const pastSessions = historyByExercise[currentExercise.id] ?? [];
      let prevBestE1rm = 0;
      for (const sess of pastSessions) {
        for (const s of sess.sets) {
          if (s.isWarmup || s.weightMode === 'plate') continue;
          const e = computeFriendE1RM(s.weightKg, s.reps);
          if (e > prevBestE1rm) prevBestE1rm = e;
        }
      }
      const isPersonalPr = loggedE1rm > prevBestE1rm + 0.05;
      const beatFriendPr = Boolean(
        friendPrChasePill &&
          didSetBeatPrEvent(cleanWeight, reps, {
            weightKg: friendPrChasePill.targetWeightKg,
            reps: friendPrChasePill.targetReps,
            e1rmKg: friendPrChasePill.targetE1rmKg,
          })
      );

      if (isPersonalPr || beatFriendPr) {
        if (beatFriendPr && friendPrChasePill) {
          setPrBeatBanner(
            `Crown taken! You beat @${friendPrChasePill.friendUsername} on ${currentExercise.name}.`
          );
          window.setTimeout(() => setPrBeatBanner(null), 6000);
        }
        void fetch('/api/friends/pr-events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            exerciseId: currentExercise.id,
            exerciseName: currentExercise.name,
            weightKg: cleanWeight,
            reps,
          }),
        })
          .then((res) => {
            if (res.ok) emitFriendsUpdated();
          })
          .catch(() => {
            // Non-fatal while offline
          });
      }
    }

    setDirection(1);

    // Switched / Unscheduled infinity-sets flow: always advance to next set out of infinity
    if (isSwitchedMode && switchedExercise) {
      if (!matchedSplitExerciseForSwitched) {
        saveRememberedExerciseDefault(userId, switchedExercise.id, {
          weightKg: cleanWeight,
          reps,
          restSeconds: restTimer.durationSeconds,
          weightStepKg: effectiveWeightStepKg,
          repMin: effectiveRepMin,
          repMax: effectiveRepMax,
        });
      }
      const nextUnschedSetIdx = safeSetIdx + 1;
      resetEstimateIfUnlogged(`unscheduled:${switchedExercise.id}:${nextUnschedSetIdx}`);
      setSwitchedSetIdx(nextUnschedSetIdx);
      const nowMs = Date.now();
      const started = startRestTimer(restTimer, nowMs);
      setRestNowMs(nowMs);
      setRestTimer(started);
      writeRestTimerState(userId, started);
      if (started.startedAtMs !== null) {
        void scheduleRestTimerPush({
          endsAtMs: started.startedAtMs + started.durationSeconds * 1000,
          exerciseName: switchedExercise.name,
          nextSetLabel: `Set ${nextUnschedSetIdx + 1}/∞ is ready.`,
        });
      }
      return;
    }

    // Standard split exercise progression
    if (!currentSplitExercise) return;

    if (safeSetIdx + 1 < totalSetsForCurrent) {
      const nextS = safeSetIdx + 1;
      resetEstimateIfUnlogged(`${currentSplitExercise.id}:${nextS}`);
      setSetIdx(nextS);
      setExerciseSetCursors((prev) => ({ ...prev, [currentSplitExercise.id]: nextS }));
      const nowMs = Date.now();
      const started = startRestTimer(restTimer, nowMs);
      setRestNowMs(nowMs);
      setRestTimer(started);
      writeRestTimerState(userId, started);
      if (started.startedAtMs !== null) {
        void scheduleRestTimerPush({
          endsAtMs: started.startedAtMs + started.durationSeconds * 1000,
          exerciseName: currentExercise.name,
          nextSetLabel: `Set ${nextS + 1}/${totalSetsForCurrent} is ready.`,
        });
      }
    } else if (safeExerciseIdx + 1 < activeQueue.length) {
      const nextEx = activeQueue[safeExerciseIdx + 1];
      const nextTotalSets = getTargetSetsForSplitExercise(
        nextEx,
        sessionMode,
        activeSplit?.short_enabled
      );
      const nextResumeIdx = getResumeSetIndex(
        nextEx.id,
        nextTotalSets,
        nextEffectiveSlots,
        exerciseSetCursors[nextEx.id]
      );
      resetEstimateIfUnlogged(`${nextEx.id}:${nextResumeIdx}`);
      setExerciseIdx(safeExerciseIdx + 1);
      setSetIdx(nextResumeIdx);
      setExerciseSetCursors((prev) => ({
        ...prev,
        [currentSplitExercise.id]: safeSetIdx,
        [nextEx.id]: nextResumeIdx,
      }));
      const nowMs = Date.now();
      const started = startRestTimer(restTimer, nowMs);
      setRestNowMs(nowMs);
      setRestTimer(started);
      writeRestTimerState(userId, started);
      if (started.startedAtMs !== null) {
        const nextExName = exercisesById.get(nextEx.exercise_id)?.name ?? 'Next Exercise';
        void scheduleRestTimerPush({
          endsAtMs: started.startedAtMs + started.durationSeconds * 1000,
          exerciseName: nextExName,
          nextSetLabel: `Set ${nextResumeIdx + 1}/${nextTotalSets} is ready.`,
        });
      }
    } else {
      handleClearRestTimer();
      queueWorkoutSyncOp({
        id: crypto.randomUUID(),
        op: 'complete_session',
        payload: {
          id: wLogId,
          user_id: userId,
          completed_at: nowIso,
        },
      });
      if (activeSplit && isCardioFinisherActive(activeSplit, sessionMode)) {
        router.push(`/cardio?split=${encodeURIComponent(activeSplit.id)}&mode=${sessionMode}`);
      } else {
        setSessionCompleted(true);
      }
    }
  };

  const handleDeleteSetsById = (setIds: string[], label?: string) => {
    const cleanIds = setIds.filter(Boolean);
    if (cleanIds.length === 0) return;

    const idSet = new Set(cleanIds);
    removeSetLogs(cleanIds);

    setLoggedSlots((prev) => {
      const next: typeof prev = {};
      for (const [k, v] of Object.entries(prev)) {
        if (!idSet.has(v.setLogId)) next[k] = v;
      }
      return next;
    });

    if (currentRecorded && idSet.has(currentRecorded.setLogId)) {
      setIsEstimated(false);
    }

    for (const id of cleanIds) {
      queueWorkoutSyncOp({
        id: crypto.randomUUID(),
        op: 'delete_set',
        payload: { id, user_id: userId },
      });
    }

    setDeleteToast(
      `Deleted ${label ?? `${cleanIds.length} set${cleanIds.length === 1 ? '' : 's'}`}`
    );
    setTimeout(() => setDeleteToast(null), 2600);
  };

  const sessionVolumeKg = useMemo(
    () => Object.values(effectiveLoggedSlots).reduce((sum, s) => sum + s.weightKg * s.reps, 0),
    [effectiveLoggedSlots]
  );

  // Logged sets drawer on workout page strictly shows sets logged today or in the active workout session
  const loggedExerciseGroups = useMemo<LoggedExerciseGroup[]>(() => {
    const groups: LoggedExerciseGroup[] = [];

    for (const [exerciseId, sessions] of Object.entries(historyByExercise)) {
      const exName = exercisesById.get(exerciseId)?.name ?? 'Exercise';
      for (const sess of sessions) {
        if (!isSessionFromTodayOrActive(sess, todayIso, activeWorkoutLogId)) continue;

        const isCurrent = Boolean(activeWorkoutLogId && sess.workoutLogId === activeWorkoutLogId);
        const setsWithIds = sess.sets
          .filter((s): s is typeof s & { setLogId: string } => {
            if (!s.setLogId) return false;
            if (isCurrent) return true;
            const dateIso = toLocalIsoDate(s.loggedAt ?? sess.startedAt);
            return dateIso === todayIso;
          })
          .sort((a, b) => a.setNumber - b.setNumber);
        if (setsWithIds.length === 0) continue;

        groups.push({
          key: `${exerciseId}:${sess.workoutLogId}`,
          exerciseId,
          exerciseName: exName,
          workoutLogId: sess.workoutLogId,
          startedAt: setsWithIds[setsWithIds.length - 1]?.loggedAt ?? sess.startedAt,
          isCurrentSession: isCurrent,
          sets: setsWithIds.map((s) => ({
            setLogId: s.setLogId,
            setNumber: s.setNumber,
            weightKg: s.weightKg,
            reps: s.reps,
            isEstimated: s.isEstimated,
            loggedAt: s.loggedAt,
          })),
        });
      }
    }

    return groups.sort(
      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    );
  }, [activeWorkoutLogId, exercisesById, historyByExercise, todayIso]);

  const todayLoggedSetCount = useMemo(
    () => loggedExerciseGroups.reduce((sum, g) => sum + g.sets.length, 0),
    [loggedExerciseGroups]
  );

  // Minimal Exercise List items: all split exercises in order + unscheduled recorded in between
  const exerciseListItems = useMemo(
    () =>
      buildExerciseListItems({
        activeQueue,
        activeSplitShortEnabled: activeSplit?.short_enabled,
        sessionMode,
        exercisesById,
        loggedSlots: effectiveLoggedSlots,
        historyByExercise,
        todayIso,
        activeWorkoutLogId,
      }),
    [
      activeQueue,
      activeSplit?.short_enabled,
      activeWorkoutLogId,
      effectiveLoggedSlots,
      exercisesById,
      historyByExercise,
      sessionMode,
      todayIso,
    ]
  );

  const activeExerciseListKey = isSwitchedMode && switchedExercise
    ? `unscheduled:${switchedExercise.id}`
    : currentSplitExercise
    ? `split:${currentSplitExercise.id}`
    : null;

  const handleSelectExerciseListItem = (item: ExerciseListItem) => {
    if (item.kind === 'split' && typeof item.splitQueueIdx === 'number') {
      const se = activeQueue[item.splitQueueIdx];
      if (!se) return;
      const total = getTargetSetsForSplitExercise(
        se,
        sessionMode,
        activeSplit?.short_enabled
      );
      const nextSIdx = getResumeSetIndex(
        se.id,
        total,
        effectiveLoggedSlots,
        exerciseSetCursors[se.id]
      );
      handleJumpToSplitExercise(item.splitQueueIdx, nextSIdx, `${se.id}:${nextSIdx}`);
      return;
    }

    const ex = exercisesById.get(item.exerciseId);
    if (ex) {
      setExerciseListOpen(false);
      handleSwitchToExercise(ex);
    }
  };

  // Badge map for Switch Exercise modal showing which exercises already exist in splits
  const switchExerciseBadges = useMemo(() => {
    const map = new Map<string, string>();
    const splitNameById = new Map(splits.map((s) => [s.id, s.name]));
    for (const se of splitExercises) {
      if (!se.is_active) continue;
      if (!map.has(se.exercise_id) || se.split_id === activeSplit?.id) {
        const sName = splitNameById.get(se.split_id);
        map.set(se.exercise_id, sName ? sName : 'In Split');
      }
    }
    return map;
  }, [activeSplit?.id, splitExercises, splits]);

  const headerSubtitle = [
    isDeloadActive ? 'Deload · 85% Load' : null,
    isOffline
      ? `Offline${pendingWorkoutSyncCount > 0 ? ` · ${pendingWorkoutSyncCount} queued` : ''}`
      : pendingWorkoutSyncCount > 0
      ? `Syncing ${pendingWorkoutSyncCount}…`
      : null,
  ]
    .filter(Boolean)
    .join(' · ') || undefined;

  const canRenderWorkoutCard = Boolean(
    isSwitchedMode ? switchedExercise : activeSplit && activeQueue.length > 0 && currentSplitExercise
  );

  return (
    <AppShell
      title={activeSplit ? activeSplit.name : 'Workout'}
      subtitle={headerSubtitle}
      lockViewport
      rightSlot={
        <div className="flex items-center gap-1.5">
          {activeSplit?.short_enabled && (
            <div
              role="group"
              aria-label="Session length mode"
              className="inline-flex h-10 rounded-full glass-recessed border border-[var(--border-hairline)] p-1 gap-0.5"
            >
              {(['regular', 'short'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={sessionMode === m}
                  onClick={() => {
                    setSessionMode(m);
                    if (currentSplitExercise) {
                      const nextTotal = getTargetSetsForSplitExercise(
                        currentSplitExercise,
                        m,
                        activeSplit?.short_enabled
                      );
                      setSetIdx(
                        getResumeSetIndex(
                          currentSplitExercise.id,
                          nextTotal,
                          effectiveLoggedSlots,
                          exerciseSetCursors[currentSplitExercise.id]
                        )
                      );
                    }
                  }}
                  className={`h-full min-w-[54px] px-2.5 rounded-full text-[12px] font-medium transition-colors ${
                    sessionMode === m
                      ? 'bg-accent text-on-accent font-semibold'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {m === 'regular' ? 'Regular' : 'Short'}
                </button>
              ))}
            </div>
          )}
          <Link
            href="/settings?section=splits"
            aria-label="Split Settings"
            className="w-11 h-11 min-w-11 min-h-11 rounded-full glass-button flex items-center justify-center text-muted hover:text-ink transition-colors touch-manipulation"
          >
            <Settings className="w-4 h-4" />
          </Link>
        </div>
      }
    >
      {!canRenderWorkoutCard ? (
        <div className="h-full flex items-center justify-center">
          <SmartEmptyState
            icon={<Dumbbell className="w-5 h-5" />}
            title={activeSplit ? `${activeSplit.name} has no active exercises` : 'No split active'}
            hint="Create or import a split, or switch to any exercise now."
            className="w-full max-w-sm"
            actions={[
              {
                label: activeSplit ? 'Add Exercises' : 'Create Split',
                variant: 'primary',
                icon: <Plus className="w-4 h-4" />,
                onClick: () => {
                  setEditingSplit(activeSplit);
                  setBuilderOpen(true);
                },
              },
              {
                label: 'Switch Exercise',
                variant: 'outline',
                onClick: () => setLibraryOpen(true),
              },
              {
                label: 'Import Split',
                variant: 'outline',
                icon: <Share2 className="w-4 h-4 text-accent" />,
                onClick: () => setShareMode('import'),
              },
            ]}
          />
        </div>
      ) : sessionCompleted && !isSwitchedMode ? (
        <WorkoutSessionComplete
          splitName={activeSplit?.name ?? 'Workout'}
          loggedCount={todayLoggedSetCount || Object.keys(effectiveLoggedSlots).length}
          sessionVolumeKg={sessionVolumeKg}
          pendingWorkoutSyncCount={pendingWorkoutSyncCount}
          isOffline={isOffline}
          onReviewLast={handlePrev}
          onOpenLogged={() => setLoggedSheetOpen(true)}
          onNewSession={() => {
            setManualSessionReset(true);
            setActiveWorkoutLogId(null);
            setLoggedSlots({});
            setSlotOverrides({});
            resetCursor();
          }}
        />
      ) : (
        <div className="relative h-full flex flex-col justify-between gap-2 overflow-hidden">
          <FeatureTipBanner
            tipId="workout"
            className="absolute inset-x-0 top-1 z-30 bg-surface/95 backdrop-blur-md shadow-lg"
          />
          <OfflineSyncBanner
            deleteToast={deleteToast}
            pendingWorkoutSyncCount={pendingWorkoutSyncCount}
            isOffline={isOffline}
            isSyncingWorkouts={isSyncingWorkouts}
            onRetrySync={() => void triggerWorkoutSync()}
          />

          {currentExercise && (
            <ActiveSetCard
              slotKey={currentSlotKey}
              slotPrefix={slotPrefix}
              direction={direction}
              currentExercise={currentExercise}
              weightStepKg={effectiveWeightStepKg}
              weightMode={currentWeightMode}
              onToggleWeightMode={() => {
                const globalMode = normalizeWeightMode(preferences.weight_mode);
                const nextMode: WeightMode =
                  currentWeightMode === 'plate' ? 'mass' : 'plate';
                const nextOverrides = {
                  ...normalizeExerciseWeightModes(preferences.exercise_weight_modes),
                };
                if (nextMode === globalMode) {
                  delete nextOverrides[currentExercise.id];
                } else {
                  nextOverrides[currentExercise.id] = nextMode;
                }
                setSlotOverrides((prev) => {
                  if (!prev[currentSlotKey]) return prev;
                  const copy = { ...prev };
                  delete copy[currentSlotKey];
                  return copy;
                });
                void updatePreferences({ exercise_weight_modes: nextOverrides });
              }}
              safeExerciseIdx={isSwitchedMode ? 0 : safeExerciseIdx}
              safeSetIdx={safeSetIdx}
              totalSetsForCurrent={totalSetsForCurrent}
              isInfinitySets={isSwitchedMode}
              adviceSentenceParts={adviceSentenceParts}
              friendPrChasePill={friendPrChasePill}
              prBeatBanner={prBeatBanner}
              loggedSlots={effectiveLoggedSlots}
              currentRecordedSetId={currentRecorded?.setLogId ?? null}
              weightKg={weightKg}
              reps={reps}
              isWeightUpgraded={progressionHighlight.isWeightUpgraded}
              isRepsUpgraded={progressionHighlight.isRepsUpgraded}
              isEstimated={isEstimated}
              onWeightChange={setWeightKg}
              onRepsChange={setReps}
              onEstimatedChange={setIsEstimated}
              onOpenInfo={setInfoExercise}
              onOpenExerciseList={() => setExerciseListOpen(true)}
              onDeleteCurrentSet={(setId) =>
                handleDeleteSetsById(
                  [setId],
                  `${currentExercise?.name ?? 'Set'} Set ${safeSetIdx + 1}`
                )
              }
              restIsRunning={restIsRunning}
              restDurationSeconds={restTimer.durationSeconds}
              restRemainingSeconds={restRemainingSeconds}
              onAdjustRestSeconds={handleAdjustRestSeconds}
            />
          )}

          <WorkoutSlideControls
            canGoBack={canGoBack}
            safeExerciseIdx={safeExerciseIdx}
            queueLength={activeQueue.length}
            loggedCount={todayLoggedSetCount}
            isSwitchedExercise={isSwitchedMode}
            onPrev={handlePrev}
            onNext={handleLogAndAdvance}
            onOpenSwitch={() => setSwitchSheetOpen(true)}
            onOpenSwitchSplit={() => setSplitSwitcherOpen(true)}
            onOpenLogged={() => setLoggedSheetOpen(true)}
            onOpenLibrary={() => setLibraryOpen(true)}
            onOpenUnscheduled={openLogUnscheduled}
          />
        </div>
      )}

      <ModalSheet
        isOpen={skipConfirmOpen && restIsRunning}
        onClose={() => setSkipConfirmOpen(false)}
        title="Skip rest timer?"
        subtitle={`${formatRestClock(restRemainingSeconds)} remaining before Set ${safeSetIdx + 1}/${
          isSwitchedMode ? '∞' : totalSetsForCurrent
        }`}
        closeLabel="Cancel skip rest"
      >
        <div className="space-y-4">
          <p className="text-[13px] text-muted">
            End the current rest countdown early and move on to your next set?
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setSkipConfirmOpen(false)}
              className="min-h-12 rounded-xl border border-line bg-elevated text-[13px] font-semibold text-ink hover:border-line-strong"
            >
              Keep Resting
            </button>
            <button
              type="button"
              data-testid="confirm-skip-rest-btn"
              onClick={handleClearRestTimer}
              className="min-h-12 rounded-xl bg-accent text-on-accent text-[13px] font-semibold"
            >
              Skip & Move On
            </button>
          </div>
        </div>
      </ModalSheet>

      <ExerciseInfoModal
        exercise={infoExercise}
        onClose={() => setInfoExercise(null)}
      />

      <ExerciseListModal
        isOpen={exerciseListOpen}
        onClose={() => setExerciseListOpen(false)}
        splitName={activeSplit ? `${activeSplit.name} · Exercises` : 'Exercise List'}
        items={exerciseListItems}
        activeItemKey={activeExerciseListKey}
        onSelectItem={handleSelectExerciseListItem}
      />

      <LoggedSetsDrawer
        isOpen={loggedSheetOpen}
        onClose={() => setLoggedSheetOpen(false)}
        groups={loggedExerciseGroups}
        onDeleteSets={handleDeleteSetsById}
      />

      <SwitchSplitModal
        isOpen={splitSwitcherOpen}
        onClose={() => setSplitSwitcherOpen(false)}
        splits={splits}
        splitExercises={splitExercises}
        activeSplitId={activeSplit?.id ?? null}
        onSelectSplit={(splitId) => {
          if (splitId === activeSplit?.id) {
            setSwitchedExerciseId(null);
          } else {
            setManualSessionReset(false);
            setActiveWorkoutLogId(null);
            setLoggedSlots({});
            setSlotOverrides({});
            setActiveSplitOverrideId(splitId);
            resetCursor();
          }
        }}
        onCreateSplit={() => {
          setEditingSplit(null);
          setBuilderOpen(true);
        }}
        onImportSplit={() => setShareMode('import')}
      />

      <ExerciseSwitcherDrawer
        isOpen={switchSheetOpen}
        onClose={() => setSwitchSheetOpen(false)}
        splits={splits}
        activeSplit={activeSplit}
        activeQueue={activeQueue}
        safeExerciseIdx={safeExerciseIdx}
        sessionMode={sessionMode}
        loggedSlots={effectiveLoggedSlots}
        exerciseSetCursors={exerciseSetCursors}
        switchedExerciseName={switchedExercise?.name ?? null}
        exercisesById={exercisesById}
        onSessionModeChange={(m) => {
          setSessionMode(m);
          if (currentSplitExercise) {
            const nextTotal = getTargetSetsForSplitExercise(
              currentSplitExercise,
              m,
              activeSplit?.short_enabled
            );
            setSetIdx(
              getResumeSetIndex(
                currentSplitExercise.id,
                nextTotal,
                effectiveLoggedSlots,
                exerciseSetCursors[currentSplitExercise.id]
              )
            );
          }
        }}
        onSelectSplit={(splitId) => {
          if (splitId === activeSplit?.id) {
            setSwitchedExerciseId(null);
            return;
          }
          setManualSessionReset(false);
          setActiveWorkoutLogId(null);
          setLoggedSlots({});
          setSlotOverrides({});
          setActiveSplitOverrideId(splitId);
          resetCursor();
        }}
        onJumpExercise={handleJumpToSplitExercise}
        onEditSplit={() => {
          setSwitchSheetOpen(false);
          setEditingSplit(activeSplit);
          setBuilderOpen(true);
        }}
        onImportSplit={() => {
          setSwitchSheetOpen(false);
          setShareMode('import');
        }}
        onOpenUnscheduled={() => {
          setSwitchSheetOpen(false);
          openLogUnscheduled();
        }}
      />

      <ExerciseLibraryModal
        isOpen={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        exercises={exercises}
        title={`Switch Exercise (${exercises.length})`}
        badgeByExerciseId={switchExerciseBadges}
        selectedExerciseId={switchedExerciseId}
        onSelectExercise={handleSwitchToExercise}
      />

      {builderOpen && (
        <SplitBuilderModal
          isOpen={builderOpen}
          editingSplit={editingSplit}
          existingSplitExercises={
            editingSplit
              ? splitExercises.filter((se) => se.split_id === editingSplit.id)
              : []
          }
          exercises={exercises}
          onClose={() => {
            setBuilderOpen(false);
            setEditingSplit(null);
          }}
          onExerciseCreated={(ex) => addExercises([ex])}
          onSaved={({ split, splitExercises: savedRows }) => {
            upsertSplit(split, savedRows);
            setActiveSplitOverrideId(split.id);
            setActiveWorkoutLogId(null);
            setLoggedSlots({});
            setSlotOverrides({});
            resetCursor();
            setBuilderOpen(false);
            setEditingSplit(null);
          }}
        />
      )}

      <SplitShareModal
        mode={shareMode}
        split={activeSplit}
        splitExercises={
          activeSplit
            ? splitExercises.filter((se) => se.split_id === activeSplit.id)
            : []
        }
        exercises={exercises}
        onClose={() => setShareMode(null)}
        onImported={({ split, splitExercises: rows, createdCustomExercises }) => {
          addExercises(createdCustomExercises);
          upsertSplit(split, rows);
          setActiveSplitOverrideId(split.id);
          resetCursor();
          setShareMode(null);
        }}
      />
    </AppShell>
  );
}
