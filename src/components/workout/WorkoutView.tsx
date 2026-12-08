'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Dumbbell, Plus, Settings, Share2 } from 'lucide-react';
import { AppShell } from '@/components/shell/AppShell';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { SmartEmptyState } from '@/components/ui/SmartEmptyState';
import { useAppData, useWorkoutSession } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { useQuickActions } from '@/components/providers/QuickActionProvider';
import { isCardioFinisherActive } from '@/lib/cardio';
import { selectBestInRangePreFill } from '@/lib/progressionQueries';
import {
  adjustRestDuration,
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
import { ExerciseSwitcherDrawer } from '@/components/workout/ExerciseSwitcherDrawer';
import { LoggedSetsDrawer, type LoggedExerciseGroup } from '@/components/workout/LoggedSetsDrawer';
import { OfflineSyncBanner } from '@/components/workout/OfflineSyncBanner';
import { SplitBuilderModal } from '@/components/workout/SplitBuilderModal';
import { WorkoutSessionComplete } from '@/components/workout/WorkoutSessionComplete';
import { WorkoutSlideControls } from '@/components/workout/WorkoutSlideControls';
import { SplitShareModal } from '@/components/settings/SplitShareModal';
import {
  buildCoachAdviceSentence,
  calculateNextSessionTarget,
} from '@/lib/progressionEngine';
import { getTodayIsoDate, isSplitScheduledOnDate } from '@/lib/schedule';
import {
  getActiveSplitQueue,
  getTargetSetsForSplitExercise,
} from '@/lib/workoutHelpers';
import type { Exercise, SetLog, Split } from '@/types/database';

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
  const router = useRouter();

  const [direction, setDirection] = useState(1);
  const [deleteToast, setDeleteToast] = useState<string | null>(null);

  const [infoExercise, setInfoExercise] = useState<Exercise | null>(null);
  const [switchSheetOpen, setSwitchSheetOpen] = useState(false);
  const [loggedSheetOpen, setLoggedSheetOpen] = useState(false);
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

  const handleAdjustRestSeconds = (deltaSeconds: number) => {
    const now = Date.now();
    const next = adjustRestDuration(restTimer, deltaSeconds, now);
    setRestNowMs(now);
    setRestTimer(next);
    writeRestTimerState(userId, next);
    if (next.startedAtMs === null) {
      setSkipConfirmOpen(false);
    }
  };

  const handleClearRestTimer = () => {
    const stopped = stopRestTimer(restTimer);
    setRestTimer(stopped);
    writeRestTimerState(userId, stopped);
    setSkipConfirmOpen(false);
  };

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

  const safeExerciseIdx = Math.min(exerciseIdx, Math.max(0, activeQueue.length - 1));
  const currentSplitExercise = activeQueue[safeExerciseIdx] ?? null;
  const currentExercise = currentSplitExercise
    ? exercisesById.get(currentSplitExercise.exercise_id) ?? null
    : null;

  const totalSetsForCurrent = currentSplitExercise
    ? getTargetSetsForSplitExercise(
        currentSplitExercise,
        sessionMode,
        activeSplit?.short_enabled
      )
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
      completedHistory,
      safeSetIdx + 1
    );
  }, [
    activeWorkoutLogId,
    currentExercise,
    currentSplitExercise,
    historyByExercise,
    safeSetIdx,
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

  const preFill = useMemo(() => {
    if (!currentSplitExercise) {
      return { weightKg: 0, reps: 8, source: 'empty_default' as const };
    }
    const completedHistory = (
      historyByExercise[currentSplitExercise.exercise_id] ?? []
    ).filter((sess) => sess.workoutLogId !== activeWorkoutLogId);
    return selectBestInRangePreFill(completedHistory, {
      repMin: currentSplitExercise.rep_min,
      repMax: currentSplitExercise.rep_max,
      weightStepKg: Number(currentSplitExercise.weight_step_kg),
    });
  }, [activeWorkoutLogId, currentSplitExercise, historyByExercise]);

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
    preFill.weightKg;
  const reps =
    slotOverride?.reps ??
    currentRecorded?.reps ??
    (safeSetIdx === 0 ? preFill.reps : targetRepsForThisSet);
  const isEstimated = slotOverride?.isEstimated ?? currentRecorded?.isEstimated ?? false;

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

  const resetEstimateIfUnlogged = (targetSlotKey: string | null) => {
    if (!targetSlotKey || loggedSlots[targetSlotKey]) return;
    setSlotOverrides((prev) => {
      if (!prev[targetSlotKey]?.isEstimated) return prev;
      return {
        ...prev,
        [targetSlotKey]: { ...prev[targetSlotKey], isEstimated: false },
      };
    });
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
    if (safeSetIdx > 0) {
      const se = activeQueue[safeExerciseIdx];
      resetEstimateIfUnlogged(se ? `${se.id}:${safeSetIdx - 1}` : null);
      setSetIdx(safeSetIdx - 1);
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
    }
  };

  const handleLogAndAdvance = () => {
    if (restIsRunning) {
      setSkipConfirmOpen(true);
      return;
    }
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

    const setId = currentRecorded?.setLogId ?? crypto.randomUUID();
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

    setDirection(1);
    if (safeSetIdx + 1 < totalSetsForCurrent) {
      resetEstimateIfUnlogged(`${currentSplitExercise.id}:${safeSetIdx + 1}`);
      setSetIdx(safeSetIdx + 1);
      const nowMs = Date.now();
      const started = startRestTimer(restTimer, nowMs);
      setRestNowMs(nowMs);
      setRestTimer(started);
      writeRestTimerState(userId, started);
    } else if (safeExerciseIdx + 1 < activeQueue.length) {
      const nextEx = activeQueue[safeExerciseIdx + 1];
      resetEstimateIfUnlogged(nextEx ? `${nextEx.id}:0` : null);
      setExerciseIdx(safeExerciseIdx + 1);
      setSetIdx(0);
      const nowMs = Date.now();
      const started = startRestTimer(restTimer, nowMs);
      setRestNowMs(nowMs);
      setRestTimer(started);
      writeRestTimerState(userId, started);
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
    () => Object.values(loggedSlots).reduce((sum, s) => sum + s.weightKg * s.reps, 0),
    [loggedSlots]
  );

  const loggedExerciseGroups = useMemo<LoggedExerciseGroup[]>(() => {
    const groups: LoggedExerciseGroup[] = [];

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

  const headerSubtitle = isOffline
    ? `Offline${pendingWorkoutSyncCount > 0 ? ` · ${pendingWorkoutSyncCount} queued` : ''}`
    : pendingWorkoutSyncCount > 0
    ? `Syncing ${pendingWorkoutSyncCount}…`
    : undefined;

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
              className="inline-flex rounded-xl bg-surface border border-line p-1 gap-0.5"
            >
              {(['regular', 'short'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={sessionMode === m}
                  onClick={() => {
                    setSessionMode(m);
                    setSetIdx(0);
                  }}
                  className={`min-h-[40px] min-w-[54px] px-2 rounded-lg text-[12px] font-medium transition-colors ${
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
            className="w-12 h-12 min-w-12 min-h-12 rounded-xl bg-surface border border-line flex items-center justify-center text-muted hover:text-ink transition-colors"
          >
            <Settings className="w-4 h-4" />
          </Link>
        </div>
      }
    >
      {!activeSplit || activeQueue.length === 0 ? (
        <div className="h-full flex items-center justify-center">
          <SmartEmptyState
            icon={<Dumbbell className="w-5 h-5" />}
            title={activeSplit ? `${activeSplit.name} has no active exercises` : 'No split active'}
            hint="Create or import a split, or log any exercise now."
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
                label: 'Import Split',
                variant: 'outline',
                icon: <Share2 className="w-4 h-4 text-accent" />,
                onClick: () => setShareMode('import'),
              },
              {
                label: 'Quick Log',
                variant: 'outline',
                onClick: openLogUnscheduled,
              },
            ]}
          />
        </div>
      ) : sessionCompleted ? (
        <WorkoutSessionComplete
          splitName={activeSplit.name}
          loggedCount={Object.keys(loggedSlots).length}
          sessionVolumeKg={sessionVolumeKg}
          pendingWorkoutSyncCount={pendingWorkoutSyncCount}
          isOffline={isOffline}
          onReviewLast={handlePrev}
          onOpenLogged={() => setLoggedSheetOpen(true)}
          onNewSession={() => {
            setActiveWorkoutLogId(null);
            setLoggedSlots({});
            setSlotOverrides({});
            resetCursor();
          }}
        />
      ) : (
        <div className="h-full flex flex-col justify-between gap-2 overflow-hidden">
          <OfflineSyncBanner
            deleteToast={deleteToast}
            pendingWorkoutSyncCount={pendingWorkoutSyncCount}
            isOffline={isOffline}
            isSyncingWorkouts={isSyncingWorkouts}
            onRetrySync={() => void triggerWorkoutSync()}
          />

          {currentSplitExercise && (
            <ActiveSetCard
              slotKey={currentSlotKey}
              direction={direction}
              currentExercise={currentExercise}
              currentSplitExercise={currentSplitExercise}
              safeExerciseIdx={safeExerciseIdx}
              safeSetIdx={safeSetIdx}
              totalSetsForCurrent={totalSetsForCurrent}
              adviceSentenceParts={adviceSentenceParts}
              loggedSlots={loggedSlots}
              currentRecordedSetId={currentRecorded?.setLogId ?? null}
              weightKg={weightKg}
              reps={reps}
              isEstimated={isEstimated}
              onWeightChange={setWeightKg}
              onRepsChange={setReps}
              onEstimatedChange={setIsEstimated}
              onOpenInfo={setInfoExercise}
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
            loggedCount={Object.keys(loggedSlots).length}
            onPrev={handlePrev}
            onNext={handleLogAndAdvance}
            onOpenSwitch={() => setSwitchSheetOpen(true)}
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
        subtitle={`${formatRestClock(restRemainingSeconds)} remaining before Set ${safeSetIdx + 1}/${totalSetsForCurrent}`}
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

      <LoggedSetsDrawer
        isOpen={loggedSheetOpen}
        onClose={() => setLoggedSheetOpen(false)}
        groups={loggedExerciseGroups}
        onDeleteSets={handleDeleteSetsById}
      />

      <ExerciseSwitcherDrawer
        isOpen={switchSheetOpen}
        onClose={() => setSwitchSheetOpen(false)}
        splits={splits}
        activeSplit={activeSplit}
        activeQueue={activeQueue}
        safeExerciseIdx={safeExerciseIdx}
        sessionMode={sessionMode}
        loggedSlots={loggedSlots}
        exercisesById={exercisesById}
        onSessionModeChange={(m) => {
          setSessionMode(m);
          setSetIdx(0);
        }}
        onSelectSplit={(splitId) => {
          if (splitId !== activeSplit?.id) {
            setActiveWorkoutLogId(null);
            setLoggedSlots({});
            setSlotOverrides({});
          }
          setActiveSplitOverrideId(splitId);
          resetCursor();
        }}
        onJumpExercise={(idx, nextSetIdx, slotKey) => {
          setDirection(idx >= safeExerciseIdx ? 1 : -1);
          resetEstimateIfUnlogged(slotKey);
          setExerciseIdx(idx);
          setSetIdx(nextSetIdx);
          setSessionCompleted(false);
          setSwitchSheetOpen(false);
        }}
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
        onSelectExercise={setInfoExercise}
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
