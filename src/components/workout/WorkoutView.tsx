'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  CloudOff,
  Dumbbell,
  Info,
  Layers,
  ListChecks,
  Plus,
  RefreshCw,
  Search,
  Share2,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { AppShell } from '@/components/shell/AppShell';
import { useAppData, useWorkoutSession } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { useQuickActions } from '@/components/providers/QuickActionProvider';
import { ExerciseInfoModal } from '@/components/workout/ExerciseInfoModal';
import { ExercisePostureSvg } from '@/components/workout/ExercisePostureSvg';
import { SplitBuilderModal } from '@/components/workout/SplitBuilderModal';
import { SplitShareModal } from '@/components/settings/SplitShareModal';
import { TactileNumberPicker } from '@/components/workout/TactileNumberPicker';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import {
  buildCoachAdviceSentence,
  calculateNextSessionTarget,
} from '@/lib/progressionEngine';
import { getTodayIsoDate, isSplitScheduledOnDate } from '@/lib/schedule';
import type { Exercise, SetLog, Split } from '@/types/database';

const SLIDE_VARIANTS = {
  enter: (dir: number) => ({
    x: dir >= 0 ? 72 : -72,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (dir: number) => ({
    x: dir >= 0 ? -72 : 72,
    opacity: 0,
  }),
};

export function WorkoutView() {
  const {
    preferences,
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
    resetCursor,
  } = useWorkoutSession();
  const { openLogUnscheduled } = useQuickActions();

  const [direction, setDirection] = useState(1);
  const [deleteToast, setDeleteToast] = useState<string | null>(null);

  // Utility sheets & modals
  const [infoExercise, setInfoExercise] = useState<Exercise | null>(null);
  const [switchSheetOpen, setSwitchSheetOpen] = useState(false);
  const [loggedSheetOpen, setLoggedSheetOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [librarySearch, setLibrarySearch] = useState('');
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingSplit, setEditingSplit] = useState<Split | null>(null);
  const [shareMode, setShareMode] = useState<'import' | 'export' | null>(null);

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

  const activeQueue = useMemo(() => {
    if (!activeSplit) return [];
    return splitExercises
      .filter((se) => se.split_id === activeSplit.id && se.is_active)
      .sort((a, b) => a.sort_order - b.sort_order)
      .filter((se) =>
        sessionMode === 'short' && activeSplit.short_enabled ? se.include_in_short : true
      );
  }, [activeSplit, sessionMode, splitExercises]);

  const safeExerciseIdx = Math.min(exerciseIdx, Math.max(0, activeQueue.length - 1));
  const currentSplitExercise = activeQueue[safeExerciseIdx] ?? null;
  const currentExercise = currentSplitExercise
    ? exercisesById.get(currentSplitExercise.exercise_id) ?? null
    : null;

  const totalSetsForCurrent = currentSplitExercise
    ? sessionMode === 'short' && activeSplit?.short_enabled
      ? currentSplitExercise.short_target_sets ??
        Math.max(1, currentSplitExercise.target_sets - 1)
      : currentSplitExercise.target_sets
    : 1;

  const safeSetIdx = Math.min(setIdx, Math.max(0, totalSetsForCurrent - 1));

  const currentTarget = useMemo(() => {
    if (!currentSplitExercise || !currentExercise) return null;
    const completedHistory = (historyByExercise[currentSplitExercise.exercise_id] ?? []).filter(
      (sess) => sess.workoutLogId !== activeWorkoutLogId
    );
    return calculateNextSessionTarget(
      {
        exerciseId: currentSplitExercise.exercise_id,
        exerciseName: currentExercise.name,
        targetSets: totalSetsForCurrent,
        repMin: currentSplitExercise.rep_min,
        repMax: currentSplitExercise.rep_max,
        weightStepKg: Number(currentSplitExercise.weight_step_kg),
      },
      completedHistory
    );
  }, [
    activeWorkoutLogId,
    currentExercise,
    currentSplitExercise,
    historyByExercise,
    totalSetsForCurrent,
  ]);

  const adviceSentenceParts = useMemo(() => {
    if (!currentTarget || !currentSplitExercise) return [];
    return buildCoachAdviceSentence(
      currentTarget,
      {
        repMin: currentSplitExercise.rep_min,
        repMax: currentSplitExercise.rep_max,
        weightStepKg: Number(currentSplitExercise.weight_step_kg),
      },
      safeSetIdx,
      preferences
    );
  }, [currentSplitExercise, currentTarget, preferences, safeSetIdx]);

  const currentSlotKey = currentSplitExercise
    ? `${currentSplitExercise.id}:${safeSetIdx}`
    : 'none';

  const targetRepsForThisSet = currentTarget
    ? currentTarget.targetRepsPerSet[safeSetIdx] ?? currentSplitExercise?.rep_min ?? 8
    : currentSplitExercise?.rep_min ?? 8;

  const targetWeightForThisSet =
    currentTarget?.targetWeightKg ?? currentTarget?.previousWeightKg ?? null;

  const slotOverride = slotOverrides[currentSlotKey];
  const currentRecorded = loggedSlots[currentSlotKey];
  const prevSetRecorded =
    currentSplitExercise && safeSetIdx > 0
      ? loggedSlots[`${currentSplitExercise.id}:${safeSetIdx - 1}`]
      : undefined;

  const weightKg =
    slotOverride?.weightKg ??
    currentRecorded?.weightKg ??
    prevSetRecorded?.weightKg ??
    targetWeightForThisSet ??
    20;
  const reps = slotOverride?.reps ?? currentRecorded?.reps ?? targetRepsForThisSet;
  // Estimate defaults OFF automatically on every unlogged set / new exercise
  const isEstimated =
    slotOverride?.isEstimated ?? currentRecorded?.isEstimated ?? false;

  const setWeightKg = (nextWeight: number) => {
    setSlotOverrides((prev) => ({
      ...prev,
      [currentSlotKey]: { ...prev[currentSlotKey], weightKg: nextWeight },
    }));
  };

  const setReps = (nextReps: number) => {
    setSlotOverrides((prev) => ({
      ...prev,
      [currentSlotKey]: { ...prev[currentSlotKey], reps: nextReps },
    }));
  };

  const setIsEstimated = (nextEstimated: boolean) => {
    setSlotOverrides((prev) => ({
      ...prev,
      [currentSlotKey]: { ...prev[currentSlotKey], isEstimated: nextEstimated },
    }));
  };

  const canGoBack = safeExerciseIdx > 0 || safeSetIdx > 0;

  const getNextSlotKey = (nextExIdx: number, nextSIdx: number): string | null => {
    const se = activeQueue[nextExIdx];
    return se ? `${se.id}:${nextSIdx}` : null;
  };

  const resetEstimateIfUnlogged = (targetSlotKey: string | null) => {
    if (!targetSlotKey) return;
    if (!loggedSlots[targetSlotKey]) {
      setSlotOverrides((prev) => {
        if (!prev[targetSlotKey]?.isEstimated) return prev;
        return {
          ...prev,
          [targetSlotKey]: { ...prev[targetSlotKey], isEstimated: false },
        };
      });
    }
  };

  const handlePrev = () => {
    if (sessionCompleted) {
      setDirection(-1);
      setSessionCompleted(false);
      return;
    }
    if (!canGoBack) return;
    setDirection(-1);
    if (safeSetIdx > 0) {
      resetEstimateIfUnlogged(getNextSlotKey(safeExerciseIdx, safeSetIdx - 1));
      setSetIdx(safeSetIdx - 1);
    } else if (safeExerciseIdx > 0) {
      const prevEx = activeQueue[safeExerciseIdx - 1];
      const prevTotalSets =
        sessionMode === 'short' && activeSplit?.short_enabled
          ? prevEx.short_target_sets ?? Math.max(1, prevEx.target_sets - 1)
          : prevEx.target_sets;
      const targetS = Math.max(0, prevTotalSets - 1);
      resetEstimateIfUnlogged(`${prevEx.id}:${targetS}`);
      setExerciseIdx(safeExerciseIdx - 1);
      setSetIdx(targetS);
    }
  };

  const handleLogAndAdvance = () => {
    if (!activeSplit || !currentSplitExercise || !currentExercise) return;
    const nowIso = new Date().toISOString();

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
          split_id: activeSplit.id,
          title: activeSplit.name,
          session_type:
            sessionMode === 'short' && activeSplit.short_enabled ? 'short' : 'regular',
          started_at: nowIso,
        },
      });
    }

    const existing = loggedSlots[currentSlotKey];
    const setId = existing?.setLogId ?? crypto.randomUUID();
    const cleanWeight = Number(weightKg.toFixed(3));
    const setNumber = safeSetIdx + 1;

    const optimisticSet: SetLog = {
      id: setId,
      user_id: userId,
      workout_log_id: wLogId,
      exercise_id: currentSplitExercise.exercise_id,
      split_exercise_id: currentSplitExercise.id,
      set_number: setNumber,
      weight_kg: cleanWeight,
      reps,
      rir: null,
      is_estimated: isEstimated,
      is_warmup: false,
      logged_at: nowIso,
    };

    // Instant in-memory updates (zero wait on network)
    setLoggedSlots((prev) => ({
      ...prev,
      [currentSlotKey]: {
        setLogId: setId,
        weightKg: cleanWeight,
        reps,
        isEstimated,
      },
    }));
    recordSetLog(optimisticSet);

    queueWorkoutSyncOp({
      id: crypto.randomUUID(),
      op: 'upsert_set',
      payload: {
        id: setId,
        user_id: userId,
        workout_log_id: wLogId,
        exercise_id: currentSplitExercise.exercise_id,
        split_exercise_id: currentSplitExercise.id,
        set_number: setNumber,
        weight_kg: cleanWeight,
        reps,
        is_estimated: isEstimated,
        is_warmup: false,
        logged_at: nowIso,
      },
    });

    // Smooth immediate slide transition & reset Estimate checkbox on new set/exercise
    setDirection(1);
    if (safeSetIdx + 1 < totalSetsForCurrent) {
      resetEstimateIfUnlogged(getNextSlotKey(safeExerciseIdx, safeSetIdx + 1));
      setSetIdx(safeSetIdx + 1);
    } else if (safeExerciseIdx + 1 < activeQueue.length) {
      resetEstimateIfUnlogged(getNextSlotKey(safeExerciseIdx + 1, 0));
      setExerciseIdx(safeExerciseIdx + 1);
      setSetIdx(0);
    } else {
      queueWorkoutSyncOp({
        id: crypto.randomUUID(),
        op: 'complete_session',
        payload: {
          id: wLogId,
          user_id: userId,
          completed_at: nowIso,
        },
      });
      setSessionCompleted(true);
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

    // Ensure Estimate auto-resets cleanly if deleting the currently viewed slot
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
    () => Object.values(loggedSlots).reduce((sum, s) => sum + s.weightKg * s.reps, 0),
    [loggedSlots]
  );

  // Recent logged exercises across current session & history for quick 1-tap deletion
  const loggedExerciseGroups = useMemo(() => {
    const groups: Array<{
      key: string;
      exerciseId: string;
      exerciseName: string;
      workoutLogId: string;
      startedAt: string;
      isCurrentSession: boolean;
      sets: Array<{
        setLogId: string;
        setNumber: number;
        weightKg: number;
        reps: number;
        isEstimated: boolean;
      }>;
    }> = [];

    for (const [exerciseId, sessions] of Object.entries(historyByExercise)) {
      const exName = exercisesById.get(exerciseId)?.name ?? 'Exercise';
      for (const sess of sessions) {
        const setsWithIds = sess.sets
          .filter((s): s is typeof s & { setLogId: string } => Boolean(s.setLogId))
          .sort((a, b) => a.setNumber - b.setNumber);
        if (setsWithIds.length === 0) continue;
        groups.push({
          key: `${exerciseId}:${sess.workoutLogId}`,
          exerciseId,
          exerciseName: exName,
          workoutLogId: sess.workoutLogId,
          startedAt: sess.startedAt,
          isCurrentSession: sess.workoutLogId === activeWorkoutLogId,
          sets: setsWithIds.map((s) => ({
            setLogId: s.setLogId,
            setNumber: s.setNumber,
            weightKg: s.weightKg,
            reps: s.reps,
            isEstimated: s.isEstimated,
          })),
        });
      }
    }

    return groups
      .sort((a, b) => {
        if (a.isCurrentSession !== b.isCurrentSession) return a.isCurrentSession ? -1 : 1;
        return new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime();
      })
      .slice(0, 30);
  }, [activeWorkoutLogId, exercisesById, historyByExercise]);

  const filteredLibrary = useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    if (!q) return exercises.slice(0, 60);
    return exercises
      .filter(
        (ex) =>
          ex.name.toLowerCase().includes(q) ||
          ex.primary_muscle.toLowerCase().includes(q) ||
          ex.equipment.toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [exercises, librarySearch]);

  const headerSubtitle = isOffline
    ? `Offline${pendingWorkoutSyncCount > 0 ? ` · ${pendingWorkoutSyncCount} queued` : ''}`
    : pendingWorkoutSyncCount > 0
    ? `Syncing ${pendingWorkoutSyncCount}…`
    : activeSplit?.short_enabled
    ? sessionMode === 'short'
      ? 'Short Session'
      : 'Regular Session'
    : undefined;

  return (
    <AppShell
      title={activeSplit ? activeSplit.name : 'Workout'}
      subtitle={headerSubtitle}
      lockViewport
      rightSlot={
        activeSplit?.short_enabled ? (
          <div
            role="group"
            aria-label="Session length mode"
            className="inline-flex rounded-xl bg-surface border border-line p-1 gap-0.5"
          >
            {(['regular', 'short'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setSessionMode(m);
                  setSetIdx(0);
                }}
                className={`h-8 min-w-[54px] px-2.5 rounded-lg text-[11px] font-mono uppercase transition-colors ${
                  sessionMode === m
                    ? 'bg-positive text-on-positive font-semibold'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {m === 'regular' ? 'Regular' : 'Short'}
              </button>
            ))}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setEditingSplit(activeSplit);
              setBuilderOpen(true);
            }}
            className="h-9 px-3 rounded-xl bg-surface border border-line text-[11px] font-mono text-secondary"
          >
            Splits
          </button>
        )
      }
    >
      {!activeSplit || activeQueue.length === 0 ? (
        /* EMPTY SPLIT STATE */
        <div className="h-full flex flex-col items-center justify-center text-center px-4 gap-4">
          <div className="w-12 h-12 rounded-2xl bg-surface border border-line flex items-center justify-center text-accent">
            <Dumbbell className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-xs">
            <h2 className="text-[18px] font-bold text-ink">
              {activeSplit ? `${activeSplit.name} has no active exercises` : 'No Split Active'}
            </h2>
            <p className="text-[13px] text-muted">
              Create, import, or edit a split, or log an unscheduled exercise right away.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setEditingSplit(activeSplit);
                setBuilderOpen(true);
              }}
              className="h-11 px-4 rounded-xl bg-secondary text-on-secondary text-[13px] font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{activeSplit ? 'Add Exercises' : 'Create Split'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShareMode('import')}
              className="h-11 px-4 rounded-xl bg-surface border border-line-strong text-ink text-[13px] font-medium inline-flex items-center gap-1.5"
            >
              <Share2 className="w-4 h-4 text-accent" />
              <span>Import JSON</span>
            </button>
            <button
              type="button"
              onClick={openLogUnscheduled}
              className="h-11 px-4 rounded-xl bg-surface border border-line-strong text-accent text-[13px] font-medium"
            >
              Quick Log
            </button>
          </div>
        </div>
      ) : sessionCompleted ? (
        /* SESSION COMPLETE SUMMARY */
        <div className="h-full flex flex-col items-center justify-center text-center px-4 gap-4">
          <div className="w-14 h-14 rounded-full bg-positive/15 border border-positive/45 flex items-center justify-center text-positive">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <div className="text-[11px] font-mono uppercase tracking-wider text-positive">
              Session Complete
            </div>
            <h2 className="text-[22px] font-bold text-ink">{activeSplit.name}</h2>
            <div className="text-[13px] font-mono text-muted flex items-center justify-center gap-2">
              <span>{Object.keys(loggedSlots).length} sets</span>
              <span>·</span>
              <UnitDisplay type="mass" value={sessionVolumeKg} className="text-[13px]" />
            </div>
            {pendingWorkoutSyncCount > 0 && (
              <div className="text-[11px] font-mono text-accent pt-1">
                {isOffline
                  ? `${pendingWorkoutSyncCount} updates saved offline — will sync automatically`
                  : `Syncing ${pendingWorkoutSyncCount} updates in background…`}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handlePrev}
              className="h-11 px-4 rounded-xl bg-surface border border-line-strong text-ink text-[13px] font-medium"
            >
              Review Last Set
            </button>
            <button
              type="button"
              onClick={() => setLoggedSheetOpen(true)}
              className="h-11 px-4 rounded-xl bg-surface border border-line-strong text-ink text-[13px] font-medium"
            >
              Edit Logged
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveWorkoutLogId(null);
                setLoggedSlots({});
                setSlotOverrides({});
                resetCursor();
              }}
              className="h-11 px-4 rounded-xl bg-accent text-on-accent text-[13px] font-semibold"
            >
              New Session
            </button>
          </div>
        </div>
      ) : (
        /* ZERO-SCROLL PORTRAIT ACTIVE WORKOUT LAYOUT */
        <div className="h-full flex flex-col justify-between gap-2.5 overflow-hidden">
          {/* Sync / Delete Feedback Strip (non-blocking) */}
          {(deleteToast || pendingWorkoutSyncCount > 0) && (
            <div className="shrink-0 flex items-center justify-between gap-2 px-1">
              {deleteToast ? (
                <span className="text-[11px] font-mono text-positive">{deleteToast}</span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-muted">
                  {isOffline ? (
                    <CloudOff className="w-3.5 h-3.5 text-danger" />
                  ) : (
                    <RefreshCw
                      className={`w-3.5 h-3.5 text-accent ${
                        isSyncingWorkouts ? 'animate-spin' : ''
                      }`}
                    />
                  )}
                  <span>
                    {isOffline
                      ? `${pendingWorkoutSyncCount} saved on device until online`
                      : `Syncing ${pendingWorkoutSyncCount} in background…`}
                  </span>
                </span>
              )}
              {pendingWorkoutSyncCount > 0 && !isOffline && (
                <button
                  type="button"
                  onClick={() => void triggerWorkoutSync()}
                  className="text-[10px] font-mono text-accent underline"
                >
                  Retry now
                </button>
              )}
            </div>
          )}

          {/* SLIDING WORKOUT STAGE: Smooth transition on set/exercise change with ZERO await */}
          <div className="flex-1 min-h-0 relative overflow-hidden flex flex-col justify-between gap-2.5">
            <AnimatePresence mode="popLayout" initial={false} custom={direction}>
              <motion.div
                key={currentSlotKey}
                custom={direction}
                variants={SLIDE_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.17, ease: [0.22, 1, 0.36, 1] }}
                className="w-full flex-1 min-h-0 flex flex-col justify-between gap-2.5"
              >
                {/* 1. DOMINANT EXERCISE NAME + COMPACT SET NUMBER BOX */}
                <div className="flex items-stretch gap-2.5 shrink-0">
                  <div className="flex-1 min-w-0 rounded-2xl bg-surface border border-line px-3.5 py-2.5 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="px-1.5 py-0.5 rounded bg-canvas border border-line text-[9px] font-mono uppercase text-accent truncate">
                          {currentExercise?.primary_muscle}
                        </span>
                        <span className="text-[10px] font-mono text-muted shrink-0">
                          Ex {safeExerciseIdx + 1}/{activeQueue.length}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setInfoExercise(currentExercise)}
                        aria-label="Exercise form cue and posture diagram"
                        className="h-8 px-2.5 rounded-lg bg-canvas border border-line-strong inline-flex items-center gap-1 text-[11px] font-mono text-accent hover:border-accent/50 shrink-0"
                      >
                        <Info className="w-3.5 h-3.5" />
                        <span>Form</span>
                      </button>
                    </div>
                    <h2
                      data-testid="workout-exercise-name"
                      className="text-[22px] sm:text-[26px] font-display font-bold leading-[1.12] text-ink line-clamp-2 mt-1.5"
                    >
                      {currentExercise?.name}
                    </h2>
                  </div>

                  <div
                    data-testid="set-indicator"
                    className="w-[82px] shrink-0 rounded-2xl bg-surface border border-line px-2 py-2.5 flex flex-col items-center justify-center text-center"
                  >
                    <span className="text-[9px] font-mono uppercase tracking-wider text-muted">
                      Set
                    </span>
                    <div className="text-[20px] font-mono font-bold text-ink tabular-nums leading-tight mt-0.5">
                      {safeSetIdx + 1}
                      <span className="text-[12px] font-normal text-muted">
                        /{totalSetsForCurrent}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 mt-1.5">
                      {Array.from({ length: totalSetsForCurrent }).map((_, idx) => {
                        const done = Boolean(loggedSlots[`${currentSplitExercise.id}:${idx}`]);
                        const active = idx === safeSetIdx;
                        return (
                          <span
                            key={idx}
                            className={`w-1.5 h-1.5 rounded-full ${
                              done
                                ? 'bg-positive'
                                : active
                                ? 'bg-accent'
                                : 'bg-line-strong'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* 2. LARGER EYE-CATCHING COACH ADVICE SECTION WITH SENTENCE UNDERNEATH */}
                <div
                  data-testid="workout-target-banner"
                  className="shrink-0 rounded-2xl bg-accent/10 border-2 border-accent/40 px-3.5 py-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-accent shrink-0" />
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-accent">
                        Coach Aim
                      </span>
                    </div>
                    {currentTarget && (
                      <span
                        className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase shrink-0 ${
                          currentTarget.action === 'increase_weight'
                            ? 'bg-positive/20 text-positive'
                            : currentTarget.action === 'confirm_estimated'
                            ? 'bg-danger/20 text-danger'
                            : 'bg-accent/20 text-accent'
                        }`}
                      >
                        {currentTarget.action === 'increase_weight'
                          ? 'Weight Jump'
                          : currentTarget.action === 'confirm_estimated'
                          ? 'Confirm Est'
                          : currentTarget.action === 'add_reps'
                          ? '+1 Rep Target'
                          : 'Baseline'}
                      </span>
                    )}
                  </div>

                  {/* Current Method Aim Line */}
                  <div className="text-[16px] sm:text-[18px] font-mono font-bold text-ink flex items-center gap-1.5 flex-wrap">
                    <span className="text-muted font-medium">Aim:</span>
                    {targetWeightForThisSet !== null ? (
                      <UnitDisplay
                        type="mass"
                        value={targetWeightForThisSet}
                        className="text-[17px]"
                        primaryClassName="font-mono font-bold text-ink"
                      />
                    ) : (
                      <span className="text-accent font-bold">Working Weight</span>
                    )}
                    <span className="text-muted">×</span>
                    <span className="text-positive font-bold">{targetRepsForThisSet} reps</span>
                  </div>

                  {/* Written Advice Sentence Underneath */}
                  {adviceSentenceParts.length > 0 && (
                    <p
                      data-testid="workout-advice-sentence"
                      className="text-[13px] leading-snug text-ink/90"
                    >
                      {adviceSentenceParts.map((part, idx) =>
                        part.bold ? (
                          <strong key={idx} className="font-bold text-ink">
                            {part.text}
                          </strong>
                        ) : (
                          <React.Fragment key={idx}>{part.text}</React.Fragment>
                        )
                      )}
                    </p>
                  )}
                </div>

                {/* 3. WEIGHT & REPS INPUTS + ESTIMATE CHECKBOX + CURRENT SET QUICK DELETE */}
                <div className="flex-1 min-h-0 flex flex-col justify-center gap-2">
                  <div className="grid grid-cols-1 gap-2">
                    <TactileNumberPicker
                      mode="weight"
                      value={weightKg}
                      stepKg={Number(currentSplitExercise?.weight_step_kg ?? 2.5)}
                      onChange={setWeightKg}
                    />
                    <TactileNumberPicker mode="reps" value={reps} onChange={setReps} />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label
                      className={`min-h-[40px] px-3 rounded-xl border text-[12px] font-medium inline-flex items-center gap-2.5 cursor-pointer select-none transition-colors ${
                        isEstimated
                          ? 'bg-positive/12 border-positive/45 text-positive'
                          : 'bg-surface border-line text-muted'
                      }`}
                    >
                      <input
                        type="checkbox"
                        data-testid="estimate-checkbox"
                        checked={isEstimated}
                        onChange={(e) => setIsEstimated(e.target.checked)}
                        className="w-4 h-4 accent-[var(--accent-cyan)] rounded"
                      />
                      <span>Estimated</span>
                    </label>

                    {currentRecorded && (
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono text-positive uppercase">
                          Logged ✓
                        </span>
                        <button
                          type="button"
                          data-testid="delete-current-set-btn"
                          onClick={() =>
                            handleDeleteSetsById(
                              [currentRecorded.setLogId],
                              `${currentExercise?.name ?? 'Set'} Set ${safeSetIdx + 1}`
                            )
                          }
                          className="h-9 px-2.5 rounded-xl bg-danger/10 border border-danger/35 text-danger text-[11px] font-mono inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* 4. INSTANT DIRECTIONAL NAVIGATION (zero async wait) */}
          <div className="shrink-0 flex items-center justify-between px-4 py-0.5">
            <button
              type="button"
              data-testid="prev-set-btn"
              onClick={handlePrev}
              disabled={!canGoBack}
              aria-label="Previous set"
              className="w-13 h-13 rounded-full bg-surface border border-line-strong flex items-center justify-center text-ink disabled:opacity-30 active:scale-95 transition-transform"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <button
              type="button"
              data-testid="next-set-btn"
              onClick={handleLogAndAdvance}
              aria-label="Log set and advance"
              className="w-[68px] h-[68px] mr-3 rounded-full bg-accent text-on-accent flex items-center justify-center shadow-[0_10px_28px_rgba(0,0,0,0.28)] active:scale-95 transition-transform"
            >
              <ArrowRight className="w-7 h-7" strokeWidth={2.5} />
            </button>
          </div>

          {/* 5. SPACIOUS MOBILE BOTTOM UTILITY STRIP (44px touch targets) */}
          <div className="shrink-0 grid grid-cols-3 gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => setSwitchSheetOpen(true)}
              className="h-11 px-2.5 rounded-xl bg-surface border border-line text-[11px] font-mono text-ink flex items-center justify-between gap-1"
            >
              <span className="truncate">
                Switch ({safeExerciseIdx + 1}/{activeQueue.length})
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-muted shrink-0" />
            </button>

            <button
              type="button"
              data-testid="open-logged-sets-btn"
              onClick={() => setLoggedSheetOpen(true)}
              className="h-11 px-2.5 rounded-xl bg-surface border border-line text-[11px] font-mono text-ink inline-flex items-center justify-center gap-1.5"
            >
              <ListChecks className="w-3.5 h-3.5 text-positive shrink-0" />
              <span className="truncate">Logged ({Object.keys(loggedSlots).length})</span>
            </button>

            <button
              type="button"
              onClick={() => setLibraryOpen(true)}
              className="h-11 px-2.5 rounded-xl bg-surface border border-line text-[11px] font-mono text-muted hover:text-ink inline-flex items-center justify-center gap-1.5"
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Library</span>
            </button>
          </div>
        </div>
      )}

      {/* Exercise Info & Start/End Posture SVG Modal */}
      <ExerciseInfoModal
        exercise={infoExercise}
        onClose={() => setInfoExercise(null)}
      />

      {/* Quick Delete Logged Exercises & Sets Sheet */}
      <AnimatePresence>
        {loggedSheetOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLoggedSheetOpen(false)}
            className="fixed inset-0 z-[60] bg-[var(--bg-overlay)] backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4"
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md max-h-[84dvh] rounded-2xl bg-surface border border-line-strong flex flex-col overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-line flex items-center justify-between shrink-0">
                <div>
                  <h2 className="text-[15px] font-semibold text-ink">
                    Logged Exercises &amp; Sets
                  </h2>
                  <p className="text-[11px] font-mono text-muted">
                    Tap Trash to delete a set or remove an exercise — synced automatically.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLoggedSheetOpen(false)}
                  aria-label="Close logged exercises"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-muted hover:text-ink"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
                {loggedExerciseGroups.length === 0 ? (
                  <div className="rounded-xl bg-canvas border border-dashed border-line-strong p-5 text-[12px] text-muted text-center">
                    No workout sets logged yet.
                  </div>
                ) : (
                  loggedExerciseGroups.map((group) => (
                    <div
                      key={group.key}
                      className="rounded-xl bg-canvas border border-line p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[13px] font-semibold text-ink truncate">
                              {group.exerciseName}
                            </span>
                            {group.isCurrentSession && (
                              <span className="px-1.5 py-0.5 rounded bg-accent/15 text-accent text-[9px] font-mono uppercase">
                                Current
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-mono text-muted mt-0.5">
                            {new Date(group.startedAt).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                            })}{' '}
                            · {group.sets.length} set{group.sets.length === 1 ? '' : 's'}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            handleDeleteSetsById(
                              group.sets.map((s) => s.setLogId),
                              group.exerciseName
                            )
                          }
                          className="h-8 px-2.5 rounded-lg bg-danger/10 border border-danger/35 text-danger text-[10px] font-mono uppercase shrink-0"
                        >
                          Delete All
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        {group.sets.map((s) => (
                          <div
                            key={s.setLogId}
                            className="flex items-center justify-between gap-2 rounded-lg bg-surface border border-line px-2.5 py-1.5"
                          >
                            <div className="text-[12px] font-mono text-ink flex items-center gap-2">
                              <span className="text-muted">Set {s.setNumber}</span>
                              <UnitDisplay
                                type="mass"
                                value={s.weightKg}
                                className="text-[12px]"
                              />
                              <span className="text-muted">×</span>
                              <span className="text-positive font-semibold">{s.reps} reps</span>
                              {s.isEstimated && (
                                <span className="px-1 py-0.5 rounded bg-danger/15 text-danger text-[9px] uppercase">
                                  Est
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteSetsById(
                                  [s.setLogId],
                                  `${group.exerciseName} Set ${s.setNumber}`
                                )
                              }
                              aria-label={`Delete ${group.exerciseName} Set ${s.setNumber}`}
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-muted hover:text-danger"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Switch Exercise / Switch Split Bottom Sheet */}
      <AnimatePresence>
        {switchSheetOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSwitchSheetOpen(false)}
            className="fixed inset-0 z-[60] bg-[var(--bg-overlay)] backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4"
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md max-h-[84dvh] overflow-y-auto rounded-2xl bg-surface border border-line-strong p-4 space-y-3.5"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-ink">
                  Switch Exercise or Split
                </h2>
                <button
                  type="button"
                  onClick={() => setSwitchSheetOpen(false)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-muted hover:text-ink"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {activeSplit?.short_enabled && (
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-canvas border border-line">
                  {(['regular', 'short'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setSessionMode(m);
                        setSetIdx(0);
                      }}
                      className={`h-9 rounded-lg text-[12px] font-mono uppercase transition-colors ${
                        sessionMode === m
                          ? 'bg-positive text-on-positive font-semibold'
                          : 'text-muted'
                      }`}
                    >
                      {m === 'regular' ? 'Regular Session' : 'Short Session'}
                    </button>
                  ))}
                </div>
              )}

              {splits.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  {splits.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => {
                        if (sp.id !== activeSplit?.id) {
                          setActiveWorkoutLogId(null);
                          setLoggedSlots({});
                          setSlotOverrides({});
                        }
                        setActiveSplitOverrideId(sp.id);
                        resetCursor();
                      }}
                      className={`px-3 h-9 rounded-lg text-[11px] font-mono whitespace-nowrap border ${
                        activeSplit?.id === sp.id
                          ? 'bg-accent/15 border-accent/50 text-accent font-semibold'
                          : 'bg-canvas border-line text-muted'
                      }`}
                    >
                      {sp.name}
                    </button>
                  ))}
                </div>
              )}

              <div className="space-y-1.5">
                {activeQueue.map((se, idx) => {
                  const ex = exercisesById.get(se.exercise_id);
                  const count =
                    sessionMode === 'short' && activeSplit?.short_enabled
                      ? se.short_target_sets ?? Math.max(1, se.target_sets - 1)
                      : se.target_sets;
                  const doneCount = Array.from({ length: count }).filter((_, sIdx) =>
                    Boolean(loggedSlots[`${se.id}:${sIdx}`])
                  ).length;

                  return (
                    <button
                      key={se.id}
                      type="button"
                      onClick={() => {
                        setDirection(idx >= safeExerciseIdx ? 1 : -1);
                        const nextSIdx = Math.min(doneCount, Math.max(0, count - 1));
                        resetEstimateIfUnlogged(`${se.id}:${nextSIdx}`);
                        setExerciseIdx(idx);
                        setSetIdx(nextSIdx);
                        setSessionCompleted(false);
                        setSwitchSheetOpen(false);
                      }}
                      className={`w-full rounded-xl border px-3 py-2.5 flex items-center justify-between text-left ${
                        idx === safeExerciseIdx
                          ? 'bg-accent/10 border-accent/45'
                          : 'bg-canvas border-line'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-ink truncate">
                          {ex?.name ?? 'Exercise'}
                        </div>
                        <div className="text-[10px] font-mono text-muted">
                          {count}×{se.rep_min}–{se.rep_max} · {doneCount}/{count} logged
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-accent shrink-0">
                        {idx === safeExerciseIdx ? 'Active' : 'Jump →'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSwitchSheetOpen(false);
                    setEditingSplit(activeSplit);
                    setBuilderOpen(true);
                  }}
                  className="h-10 rounded-xl bg-canvas border border-line-strong text-[12px] font-mono text-secondary"
                >
                  Edit Split
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSwitchSheetOpen(false);
                    setShareMode('import');
                  }}
                  className="h-10 rounded-xl bg-canvas border border-line-strong text-[12px] font-mono text-accent inline-flex items-center justify-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Import / AI JSON</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSwitchSheetOpen(false);
                  openLogUnscheduled();
                }}
                className="w-full h-10 rounded-xl bg-accent/12 border border-accent/35 text-[12px] font-mono text-accent inline-flex items-center justify-center gap-1.5"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Log Unscheduled Exercise</span>
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Full Exercise Library Modal */}
      <AnimatePresence>
        {libraryOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLibraryOpen(false)}
            className="fixed inset-0 z-[60] bg-[var(--bg-overlay)] backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4"
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[86dvh] rounded-2xl bg-surface border border-line-strong flex flex-col overflow-hidden"
            >
              <div className="p-3.5 border-b border-line flex items-center justify-between gap-2">
                <span className="text-[14px] font-semibold text-ink">
                  Exercise Library ({exercises.length})
                </span>
                <button
                  type="button"
                  onClick={() => setLibraryOpen(false)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-muted hover:text-ink"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-3 border-b border-line">
                <div className="relative">
                  <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={librarySearch}
                    onChange={(e) => setLibrarySearch(e.target.value)}
                    placeholder="Search exercises, muscle, equipment…"
                    className="w-full h-10 pl-9 pr-3 rounded-xl bg-canvas border border-line text-[13px] text-ink focus:outline-none focus:border-accent/50"
                  />
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {filteredLibrary.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => setInfoExercise(ex)}
                    className="w-full text-left rounded-xl bg-canvas border border-line p-2.5 flex items-center gap-3 hover:border-accent/40 transition-colors"
                  >
                    <ExercisePostureSvg
                      key={ex.id}
                      frames={ex.posture_frames}
                      size={64}
                      interactive={false}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-medium text-ink truncate">
                        {ex.name}
                      </div>
                      <div className="text-[10px] font-mono text-muted">
                        {ex.primary_muscle} · {ex.equipment}
                      </div>
                      <p className="text-[11px] text-muted line-clamp-1 mt-0.5">
                        {ex.form_cue}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Split Builder Modal */}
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

      {/* Split Import / Export / AI Prompt Modal */}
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
