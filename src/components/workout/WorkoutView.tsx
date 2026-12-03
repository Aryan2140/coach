'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Dumbbell,
  Info,
  Layers,
  Plus,
  Search,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { AppShell } from '@/components/shell/AppShell';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { useQuickActions } from '@/components/providers/QuickActionProvider';
import { ExerciseInfoModal } from '@/components/workout/ExerciseInfoModal';
import { ExercisePostureSvg } from '@/components/workout/ExercisePostureSvg';
import { SplitBuilderModal } from '@/components/workout/SplitBuilderModal';
import { TactileNumberPicker } from '@/components/workout/TactileNumberPicker';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { createClient } from '@/lib/supabase/client';
import { emitAppDataUpdated, subscribeAppDataUpdated } from '@/lib/events';
import {
  calculateNextSessionTarget,
  type ExerciseSessionHistory,
} from '@/lib/progressionEngine';
import { getTodayIsoDate, isSplitScheduledOnDate } from '@/lib/schedule';
import type { Exercise, SetLog, Split, SplitExercise, WorkoutLog } from '@/types/database';

interface LoggedSlotRecord {
  setLogId: string;
  weightKg: number;
  reps: number;
  isEstimated: boolean;
}

const SLIDE_VARIANTS = {
  enter: (dir: number) => ({
    x: dir >= 0 ? 56 : -56,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (dir: number) => ({
    x: dir >= 0 ? -56 : 56,
    opacity: 0,
  }),
};

export function WorkoutView({
  initialSplits,
  initialSplitExercises,
  initialExercises,
  historyByExercise: initialHistoryByExercise,
}: {
  initialSplits: Split[];
  initialSplitExercises: SplitExercise[];
  initialExercises: Exercise[];
  historyByExercise: Record<string, ExerciseSessionHistory[]>;
}) {
  const router = useRouter();
  const {
    sessionMode,
    setSessionMode,
    activeSplitOverrideId,
    setActiveSplitOverrideId,
    activeWorkoutLogId,
    setActiveWorkoutLogId,
  } = usePreferences();
  const { openLogUnscheduled } = useQuickActions();

  const [splits, setSplits] = useState<Split[]>(initialSplits);
  const [splitExercises, setSplitExercises] =
    useState<SplitExercise[]>(initialSplitExercises);
  const [exercises, setExercises] = useState<Exercise[]>(initialExercises);
  const [historyByExercise, setHistoryByExercise] = useState(initialHistoryByExercise);

  // Active training cursor
  const [exerciseIdx, setExerciseIdx] = useState(0);
  const [setIdx, setSetIdx] = useState(0);
  const [direction, setDirection] = useState(1);
  const [sessionCompleted, setSessionCompleted] = useState(false);

  // Per-slot recorded set logs & transient input overrides in this session
  const [loggedSlots, setLoggedSlots] = useState<Record<string, LoggedSlotRecord>>({});
  const [slotOverrides, setSlotOverrides] = useState<
    Record<string, { weightKg?: number; reps?: number; isEstimated?: boolean }>
  >({});
  const [savingSet, setSavingSet] = useState(false);

  // Utility sheets & modals
  const [infoExercise, setInfoExercise] = useState<Exercise | null>(null);
  const [switchSheetOpen, setSwitchSheetOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [librarySearch, setLibrarySearch] = useState('');
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingSplit, setEditingSplit] = useState<Split | null>(null);

  useEffect(() => {
    return subscribeAppDataUpdated((detail) => {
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
        setActiveSplitOverrideId(detail.split.id);
      }

      if (detail.scope === 'workout' && detail.setLog) {
        const s = detail.setLog;
        setHistoryByExercise((prev) => {
          const existing = prev[s.exercise_id] ?? [];
          const idx = existing.findIndex((sess) => sess.workoutLogId === s.workout_log_id);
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
              { workoutLogId: s.workout_log_id, startedAt: s.logged_at, sets: [nextSet] },
              ...existing,
            ],
          };
        });
      }
    });
  }, [setActiveSplitOverrideId]);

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

  const setIsEstimated = (updater: boolean | ((prev: boolean) => boolean)) => {
    setSlotOverrides((prev) => {
      const currentVal =
        prev[currentSlotKey]?.isEstimated ??
        loggedSlots[currentSlotKey]?.isEstimated ??
        false;
      const nextVal = typeof updater === 'function' ? updater(currentVal) : updater;
      return {
        ...prev,
        [currentSlotKey]: { ...prev[currentSlotKey], isEstimated: nextVal },
      };
    });
  };

  const canGoBack = safeExerciseIdx > 0 || safeSetIdx > 0;

  const handlePrev = () => {
    if (sessionCompleted) {
      setDirection(-1);
      setSessionCompleted(false);
      return;
    }
    if (!canGoBack) return;
    setDirection(-1);
    if (safeSetIdx > 0) {
      setSetIdx(safeSetIdx - 1);
    } else if (safeExerciseIdx > 0) {
      const prevEx = activeQueue[safeExerciseIdx - 1];
      const prevTotalSets =
        sessionMode === 'short' && activeSplit?.short_enabled
          ? prevEx.short_target_sets ?? Math.max(1, prevEx.target_sets - 1)
          : prevEx.target_sets;
      setExerciseIdx(safeExerciseIdx - 1);
      setSetIdx(Math.max(0, prevTotalSets - 1));
    }
  };

  const handleLogAndAdvance = async () => {
    if (!activeSplit || !currentSplitExercise || !currentExercise || savingSet) return;
    setSavingSet(true);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      let wLogId = activeWorkoutLogId;
      let createdWorkout: WorkoutLog | undefined;

      if (!wLogId) {
        const { data: wData, error: wErr } = await supabase
          .from('workout_logs')
          .insert({
            user_id: user.id,
            split_id: activeSplit.id,
            title: activeSplit.name,
            session_type: sessionMode === 'short' && activeSplit.short_enabled ? 'short' : 'regular',
          })
          .select('*')
          .single<WorkoutLog>();
        if (wErr || !wData) throw new Error(wErr?.message || 'Failed to start workout session.');
        wLogId = wData.id;
        createdWorkout = wData;
        setActiveWorkoutLogId(wData.id);
      }

      const existing = loggedSlots[currentSlotKey];
      const setNumber = safeSetIdx + 1;
      let savedSet: SetLog;

      if (existing?.setLogId) {
        const { data: updSet, error: updErr } = await supabase
          .from('set_logs')
          .update({
            weight_kg: Number(weightKg.toFixed(3)),
            reps,
            is_estimated: isEstimated,
          })
          .eq('id', existing.setLogId)
          .eq('user_id', user.id)
          .select('*')
          .single<SetLog>();
        if (updErr || !updSet) throw new Error(updErr?.message || 'Failed to update set.');
        savedSet = updSet;
      } else {
        const { data: insSet, error: insErr } = await supabase
          .from('set_logs')
          .insert({
            user_id: user.id,
            workout_log_id: wLogId,
            exercise_id: currentSplitExercise.exercise_id,
            split_exercise_id: currentSplitExercise.id,
            set_number: setNumber,
            weight_kg: Number(weightKg.toFixed(3)),
            reps,
            is_estimated: isEstimated,
          })
          .select('*')
          .single<SetLog>();
        if (insErr || !insSet) throw new Error(insErr?.message || 'Failed to log set.');
        savedSet = insSet;
      }

      setLoggedSlots((prev) => ({
        ...prev,
        [currentSlotKey]: {
          setLogId: savedSet.id,
          weightKg: Number(savedSet.weight_kg),
          reps: savedSet.reps,
          isEstimated: savedSet.is_estimated,
        },
      }));

      emitAppDataUpdated({
        scope: 'workout',
        workoutLog: createdWorkout,
        setLog: savedSet,
      });

      setDirection(1);
      if (safeSetIdx + 1 < totalSetsForCurrent) {
        setSetIdx(safeSetIdx + 1);
      } else if (safeExerciseIdx + 1 < activeQueue.length) {
        setExerciseIdx(safeExerciseIdx + 1);
        setSetIdx(0);
      } else {
        await supabase
          .from('workout_logs')
          .update({ completed_at: new Date().toISOString() })
          .eq('id', wLogId)
          .eq('user_id', user.id);
        setSessionCompleted(true);
        router.refresh();
      }
    } finally {
      setSavingSet(false);
    }
  };

  const sessionVolumeKg = useMemo(
    () =>
      Object.values(loggedSlots).reduce(
        (sum, s) => sum + s.weightKg * s.reps,
        0
      ),
    [loggedSlots]
  );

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

  return (
    <AppShell
      title={activeSplit ? activeSplit.name : 'Workout'}
      subtitle={
        activeSplit && activeSplit.short_enabled
          ? `${sessionMode === 'short' ? 'Short Session' : 'Regular'}`
          : undefined
      }
      lockViewport
      rightSlot={
        activeSplit?.short_enabled ? (
          <div className="inline-flex rounded-lg bg-[#141418] border border-white/[0.08] p-0.5">
            {(['regular', 'short'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setSessionMode(m);
                  setSetIdx(0);
                }}
                className={`px-2 py-0.5 rounded-md text-[10px] font-mono uppercase ${
                  sessionMode === m
                    ? 'bg-[#B8FF3B] text-[#0A0A0C] font-semibold'
                    : 'text-[#8E8E98]'
                }`}
              >
                {m === 'regular' ? 'Reg' : 'Short'}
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
            className="h-7 px-2.5 rounded-lg bg-[#141418] border border-white/[0.08] text-[10px] font-mono text-[#9D6BFF]"
          >
            Splits
          </button>
        )
      }
    >
      {!activeSplit || activeQueue.length === 0 ? (
        /* EMPTY SPLIT STATE (Zero Scroll) */
        <div className="h-full flex flex-col items-center justify-center text-center px-4 gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#141418] border border-white/[0.08] flex items-center justify-center text-[#00E5FF]">
            <Dumbbell className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-xs">
            <h2 className="text-[16px] font-semibold text-[#F5F5F7]">
              {activeSplit ? `${activeSplit.name} has no active exercises` : 'No Split Active'}
            </h2>
            <p className="text-[12px] text-[#8E8E98]">
              Create or edit a split, or log an unscheduled exercise right away.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setEditingSplit(activeSplit);
                setBuilderOpen(true);
              }}
              className="h-10 px-4 rounded-xl bg-[#9D6BFF] text-[#0A0A0C] text-[13px] font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{activeSplit ? 'Add Exercises' : 'Create Split'}</span>
            </button>
            <button
              type="button"
              onClick={openLogUnscheduled}
              className="h-10 px-4 rounded-xl bg-[#141418] border border-white/[0.10] text-[#00E5FF] text-[13px] font-medium"
            >
              Quick Log
            </button>
          </div>
        </div>
      ) : sessionCompleted ? (
        /* SESSION COMPLETE SUMMARY (Zero Scroll) */
        <div className="h-full flex flex-col items-center justify-center text-center px-4 gap-4">
          <div className="w-14 h-14 rounded-full bg-[#B8FF3B]/15 border border-[#B8FF3B]/45 flex items-center justify-center text-[#B8FF3B]">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#B8FF3B]">
              Session Complete
            </div>
            <h2 className="text-[20px] font-semibold text-[#F5F5F7]">
              {activeSplit.name}
            </h2>
            <div className="text-[13px] font-mono text-[#8E8E98] flex items-center justify-center gap-2">
              <span>{Object.keys(loggedSlots).length} sets</span>
              <span>·</span>
              <UnitDisplay type="mass" value={sessionVolumeKg} className="text-[13px]" />
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handlePrev}
              className="h-10 px-4 rounded-xl bg-[#141418] border border-white/[0.10] text-[#F5F5F7] text-[13px] font-medium"
            >
              Review Last Set
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveWorkoutLogId(null);
                setLoggedSlots({});
                setSlotOverrides({});
                setExerciseIdx(0);
                setSetIdx(0);
                setSessionCompleted(false);
              }}
              className="h-10 px-4 rounded-xl bg-[#00E5FF] text-[#0A0A0C] text-[13px] font-semibold"
            >
              New Session
            </button>
          </div>
        </div>
      ) : (
        /* ZERO-SCROLL RESPONSIVE PORTRAIT + LANDSCAPE ACTIVE WORKOUT GRID */
        <div className="h-full grid grid-cols-1 grid-rows-[auto_auto_1fr_auto_auto] gap-2 landscape:grid-cols-12 landscape:grid-rows-[auto_1fr_auto] landscape:gap-x-4 landscape:gap-y-2">
          {/* 1. TOP EXERCISE BAR */}
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#141418] border border-white/[0.08] px-3 py-2 landscape:col-span-7">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="px-1.5 py-0.5 rounded bg-[#0A0A0C] border border-white/[0.08] text-[9px] font-mono uppercase text-[#00E5FF]">
                  {currentExercise?.primary_muscle}
                </span>
                <span className="text-[10px] font-mono text-[#8E8E98]">
                  Ex {safeExerciseIdx + 1}/{activeQueue.length}
                </span>
              </div>
              <h2 className="text-[15px] landscape:text-[14px] font-semibold text-[#F5F5F7] truncate mt-0.5">
                {currentExercise?.name}
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setInfoExercise(currentExercise)}
                aria-label="Exercise form cue and posture diagram"
                className="w-8 h-8 rounded-xl bg-[#0A0A0C] border border-white/[0.10] flex items-center justify-center text-[#00E5FF] hover:border-[#00E5FF]/50"
              >
                <Info className="w-4 h-4" />
              </button>
              <div
                data-testid="set-indicator"
                className="px-2.5 h-8 rounded-xl bg-[#0A0A0C] border border-white/[0.08] flex items-center text-[11px] font-mono font-semibold text-[#F5F5F7] tabular-nums"
              >
                Set {safeSetIdx + 1} of {totalSetsForCurrent}
              </div>
            </div>
          </div>

          {/* 2. ALGORITHM TARGET BANNER */}
          <div
            data-testid="workout-target-banner"
            className="rounded-xl bg-[#141418] border border-white/[0.08] px-3 py-2 flex items-center justify-between gap-2 landscape:col-span-5"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-[#B8FF3B] shrink-0" />
              <div className="text-[12px] font-mono text-[#F5F5F7] truncate flex items-center gap-1.5">
                <span className="text-[#8E8E98]">Aim:</span>
                {targetWeightForThisSet !== null ? (
                  <UnitDisplay
                    type="mass"
                    value={targetWeightForThisSet}
                    className="text-[12px]"
                    primaryClassName="font-mono font-semibold text-[#F5F5F7]"
                  />
                ) : (
                  <span className="text-[#00E5FF] font-semibold">Baseline</span>
                )}
                <span className="text-[#8E8E98]">×</span>
                <span className="text-[#B8FF3B] font-semibold">
                  {targetRepsForThisSet} reps
                </span>
              </div>
            </div>

            {currentTarget && (
              <span
                className={`px-2 py-0.5 rounded text-[9px] font-mono uppercase shrink-0 ${
                  currentTarget.action === 'increase_weight'
                    ? 'bg-[#B8FF3B]/15 text-[#B8FF3B]'
                    : currentTarget.action === 'confirm_estimated'
                    ? 'bg-[#FF5A5F]/15 text-[#FF5A5F]'
                    : 'bg-[#00E5FF]/15 text-[#00E5FF]'
                }`}
              >
                {currentTarget.action === 'increase_weight'
                  ? 'Weight Jump'
                  : currentTarget.action === 'confirm_estimated'
                  ? 'Confirm Est'
                  : currentTarget.action === 'add_reps'
                  ? '+1 Rep'
                  : 'New'}
              </span>
            )}
          </div>

          {/* 3. DIRECTIONALLY ANIMATED INPUT STAGE */}
          <div className="min-h-0 overflow-hidden flex flex-col justify-center landscape:col-span-7">
            <AnimatePresence mode="wait" custom={direction}>
              <motion.div
                key={currentSlotKey}
                custom={direction}
                variants={SLIDE_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-2 landscape:space-y-1.5"
              >
                <div className="grid grid-cols-1 gap-2 landscape:grid-cols-2">
                  <TactileNumberPicker
                    mode="weight"
                    value={weightKg}
                    stepKg={Number(currentSplitExercise?.weight_step_kg ?? 2.5)}
                    onChange={setWeightKg}
                  />
                  <TactileNumberPicker
                    mode="reps"
                    value={reps}
                    onChange={setReps}
                  />
                </div>

                {/* Compact Estimate Toggle Pill */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEstimated((prev) => !prev)}
                    aria-pressed={isEstimated}
                    className={`h-8 px-3 rounded-full border text-[11px] font-mono inline-flex items-center gap-2 transition-colors ${
                      isEstimated
                        ? 'bg-[#B8FF3B]/15 border-[#B8FF3B]/50 text-[#B8FF3B]'
                        : 'bg-[#141418] border-white/[0.08] text-[#8E8E98]'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isEstimated ? 'bg-[#B8FF3B]' : 'bg-[#8E8E98]/40'
                      }`}
                    />
                    <span>Estimate {isEstimated ? 'ON' : 'OFF'}</span>
                  </button>

                  {loggedSlots[currentSlotKey] && (
                    <span className="text-[10px] font-mono text-[#B8FF3B] uppercase">
                      Logged ✓
                    </span>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* 4. SIGNATURE DIRECTIONAL NAVIGATION (~3/4 DOWN SCREEN IN PORTRAIT, RIGHT PANE IN LANDSCAPE) */}
          <div className="flex items-center justify-between px-4 py-1 landscape:col-span-5 landscape:justify-center landscape:gap-7">
            <button
              type="button"
              data-testid="prev-set-btn"
              onClick={handlePrev}
              disabled={!canGoBack || savingSet}
              aria-label="Previous set"
              className="w-12 h-12 rounded-full bg-[#141418] border border-white/[0.14] flex items-center justify-center text-[#F5F5F7] disabled:opacity-30 active:scale-95 transition-all"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            {/* Significantly larger Right Arrow slightly right-of-centre */}
            <button
              type="button"
              data-testid="next-set-btn"
              onClick={handleLogAndAdvance}
              disabled={savingSet}
              aria-label="Log set and advance"
              className="w-[68px] h-[68px] landscape:w-16 landscape:h-16 mr-4 landscape:mr-0 rounded-full bg-[#00E5FF] text-[#0A0A0C] flex items-center justify-center shadow-[0_10px_28px_rgba(0,229,255,0.34)] disabled:opacity-60 active:scale-95 transition-all"
            >
              <ArrowRight className="w-7 h-7" strokeWidth={2.5} />
            </button>
          </div>

          {/* 5. BOTTOM COMPACT UTILITY STRIP */}
          <div className="flex items-center justify-between gap-2 pt-1 landscape:col-span-12">
            <button
              type="button"
              onClick={() => setSwitchSheetOpen(true)}
              className="flex-1 h-9 px-3 rounded-xl bg-[#141418] border border-white/[0.08] text-[11px] font-mono text-[#F5F5F7] flex items-center justify-between gap-2"
            >
              <span className="truncate">Switch Exercise</span>
              <ChevronDown className="w-3.5 h-3.5 text-[#8E8E98] shrink-0" />
            </button>

            <button
              type="button"
              onClick={openLogUnscheduled}
              className="h-9 px-3 rounded-xl bg-[#141418] border border-white/[0.08] text-[11px] font-mono text-[#00E5FF] inline-flex items-center gap-1.5 shrink-0"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Unscheduled</span>
            </button>

            <button
              type="button"
              onClick={() => setLibraryOpen(true)}
              className="h-9 px-3 rounded-xl bg-[#141418] border border-white/[0.08] text-[11px] font-mono text-[#8E8E98] hover:text-[#F5F5F7] inline-flex items-center gap-1 shrink-0"
            >
              <Layers className="w-3.5 h-3.5" />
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

      {/* Switch Exercise / Switch Split Bottom Sheet */}
      <AnimatePresence>
        {switchSheetOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSwitchSheetOpen(false)}
            className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4"
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md max-h-[82dvh] overflow-y-auto rounded-2xl bg-[#141418] border border-white/[0.10] p-4 space-y-3.5"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-[#F5F5F7]">
                  Switch Exercise or Split
                </h2>
                <button
                  type="button"
                  onClick={() => setSwitchSheetOpen(false)}
                  className="text-[#8E8E98]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {splits.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  {splits.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => {
                        setActiveSplitOverrideId(sp.id);
                        setExerciseIdx(0);
                        setSetIdx(0);
                        setSessionCompleted(false);
                      }}
                      className={`px-3 h-8 rounded-lg text-[11px] font-mono whitespace-nowrap border ${
                        activeSplit?.id === sp.id
                          ? 'bg-[#00E5FF]/15 border-[#00E5FF]/50 text-[#00E5FF]'
                          : 'bg-[#0A0A0C] border-white/[0.07] text-[#8E8E98]'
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
                        setExerciseIdx(idx);
                        setSetIdx(Math.min(doneCount, Math.max(0, count - 1)));
                        setSessionCompleted(false);
                        setSwitchSheetOpen(false);
                      }}
                      className={`w-full rounded-xl border px-3 py-2.5 flex items-center justify-between text-left ${
                        idx === safeExerciseIdx
                          ? 'bg-[#00E5FF]/10 border-[#00E5FF]/45'
                          : 'bg-[#0A0A0C] border-white/[0.07]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-[#F5F5F7] truncate">
                          {ex?.name ?? 'Exercise'}
                        </div>
                        <div className="text-[10px] font-mono text-[#8E8E98]">
                          {count}×{se.rep_min}–{se.rep_max} · {doneCount}/{count} logged
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-[#00E5FF] shrink-0">
                        {idx === safeExerciseIdx ? 'Active' : 'Jump →'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  setSwitchSheetOpen(false);
                  setEditingSplit(activeSplit);
                  setBuilderOpen(true);
                }}
                className="w-full h-9 rounded-xl bg-[#0A0A0C] border border-white/[0.10] text-[12px] font-mono text-[#9D6BFF]"
              >
                Edit Split Sequence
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
            className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4"
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[86dvh] rounded-2xl bg-[#141418] border border-white/[0.10] flex flex-col overflow-hidden"
            >
              <div className="p-3.5 border-b border-white/[0.08] flex items-center justify-between gap-2">
                <span className="text-[14px] font-semibold text-[#F5F5F7]">
                  Exercise Library ({exercises.length})
                </span>
                <button
                  type="button"
                  onClick={() => setLibraryOpen(false)}
                  className="text-[#8E8E98]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-3 border-b border-white/[0.06]">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#8E8E98] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={librarySearch}
                    onChange={(e) => setLibrarySearch(e.target.value)}
                    placeholder="Search exercises, muscle, equipment…"
                    className="w-full h-9 pl-9 pr-3 rounded-xl bg-[#0A0A0C] border border-white/[0.08] text-[13px] text-[#F5F5F7] focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {filteredLibrary.map((ex) => (
                  <div
                    key={ex.id}
                    className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-2.5 flex items-center gap-3"
                  >
                    <ExercisePostureSvg frames={ex.posture_frames} size={64} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-medium text-[#F5F5F7] truncate">
                        {ex.name}
                      </div>
                      <div className="text-[10px] font-mono text-[#8E8E98]">
                        {ex.primary_muscle} · {ex.equipment}
                      </div>
                      <p className="text-[11px] text-[#8E8E98] line-clamp-1 mt-0.5">
                        {ex.form_cue}
                      </p>
                    </div>
                  </div>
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
          onExerciseCreated={(ex) => setExercises((prev) => [ex, ...prev])}
          onSaved={({ split, splitExercises: savedRows }) => {
            setSplits((prev) => {
              const exists = prev.some((s) => s.id === split.id);
              return exists
                ? prev.map((s) => (s.id === split.id ? split : s))
                : [...prev, split];
            });
            setSplitExercises((prev) => [
              ...prev.filter((se) => se.split_id !== split.id),
              ...savedRows,
            ]);
            setActiveSplitOverrideId(split.id);
            setExerciseIdx(0);
            setSetIdx(0);
            setBuilderOpen(false);
            setEditingSplit(null);
            router.refresh();
          }}
        />
      )}
    </AppShell>
  );
}
