'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Dumbbell, Search } from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { NumericInput } from '@/components/ui/NumericInput';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { lbsToKg } from '@/lib/units';
import { filterExercises } from '@/lib/workoutHelpers';
import type { SetLog } from '@/types/database';

function QuickUnscheduledExerciseBody({ onClose }: { onClose: () => void }) {
  const {
    userId,
    exercises,
    historyByExercise,
    recordSetLog,
    queueWorkoutSyncOp,
    ensureExercisesLoaded,
  } = useAppData();
  const { preferences, activeWorkoutLogId, setActiveWorkoutLogId } =
    usePreferences();

  useEffect(() => {
    void ensureExercisesLoaded();
  }, [ensureExercisesLoaded]);

  const [exSearch, setExSearch] = useState('');
  const [selectedExId, setSelectedExId] = useState<string>(
    exercises[0]?.id ?? ''
  );
  const [exWeight, setExWeight] = useState<number>(
    preferences.primary_mass_unit === 'lbs' ? 45 : 20
  );
  const [exReps, setExReps] = useState<number>(10);
  const [exEstimated, setExEstimated] = useState(false);

  const filtered = useMemo(
    () => filterExercises(exercises, exSearch, 40),
    [exercises, exSearch]
  );

  const effectiveExerciseId = useMemo(() => {
    if (selectedExId && exercises.some((ex) => ex.id === selectedExId)) {
      return selectedExId;
    }
    return filtered[0]?.id ?? exercises[0]?.id ?? '';
  }, [selectedExId, exercises, filtered]);

  const weightKg = useMemo(
    () =>
      preferences.primary_mass_unit === 'lbs'
        ? lbsToKg(Math.max(0, exWeight || 0))
        : Math.max(0, exWeight || 0),
    [exWeight, preferences.primary_mass_unit]
  );

  const handleQuickUnscheduledSet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveExerciseId) return;

    const ex = exercises.find((item) => item.id === effectiveExerciseId);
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

    const existingSess = (historyByExercise[effectiveExerciseId] ?? []).find(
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
      exercise_id: effectiveExerciseId,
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
    onClose();
  };

  return (
    <form onSubmit={handleQuickUnscheduledSet} className="space-y-3">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={exSearch}
          onChange={(e) => setExSearch(e.target.value)}
          placeholder="Search exercise…"
          className="w-full h-12 rounded-xl bg-canvas border border-line pl-9 pr-3 text-[14px] text-ink focus:outline-none focus:border-accent"
        />
      </div>

      <select
        aria-label="Exercise"
        value={effectiveExerciseId}
        onChange={(e) => {
          setSelectedExId(e.target.value);
          setExEstimated(false);
        }}
        className="w-full h-12 rounded-xl bg-canvas border border-line px-3 text-[14px] text-ink focus:outline-none focus:border-accent"
      >
        {filtered.map((ex) => (
          <option key={ex.id} value={ex.id}>
            {ex.name} ({ex.primary_muscle})
          </option>
        ))}
      </select>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl bg-canvas border border-line p-3">
          <div className="flex items-center justify-between mb-1">
            <label
              htmlFor="quick-unsched-weight"
              className="text-[12px] font-medium text-muted"
            >
              Weight ({preferences.primary_mass_unit})
            </label>
            <UnitDisplay
              type="mass"
              value={weightKg}
              primaryClassName="hidden"
              secondaryClassName="text-[11px] text-muted"
            />
          </div>
          <NumericInput
            id="quick-unsched-weight"
            decimals={1}
            min={0}
            max={preferences.primary_mass_unit === 'lbs' ? 1500 : 700}
            value={exWeight}
            fallback={exWeight}
            onLiveChange={setExWeight}
            onCommit={setExWeight}
            className="w-full bg-transparent text-[18px] font-semibold text-ink focus:outline-none tabular-nums"
          />
        </div>

        <div className="rounded-xl bg-canvas border border-line p-3">
          <label
            htmlFor="quick-unsched-reps"
            className="block text-[12px] font-medium text-muted mb-1"
          >
            Reps
          </label>
          <NumericInput
            id="quick-unsched-reps"
            integer
            min={0}
            max={200}
            value={exReps}
            fallback={exReps}
            onLiveChange={setExReps}
            onCommit={setExReps}
            className="w-full bg-transparent text-[18px] font-semibold text-ink focus:outline-none tabular-nums"
          />
        </div>
      </div>

      <label className="min-h-12 flex items-center gap-2.5 rounded-xl bg-canvas border border-line px-3.5 py-2.5 cursor-pointer">
        <input
          type="checkbox"
          checked={exEstimated}
          onChange={(e) => setExEstimated(e.target.checked)}
          className="w-4 h-4 rounded accent-[var(--accent-cyan)]"
        />
        <span className="text-[13px] text-ink">Estimated set</span>
      </label>

      <button
        type="submit"
        disabled={!effectiveExerciseId}
        className="w-full h-12 rounded-xl bg-accent text-on-accent text-[14px] font-semibold transition-transform active:scale-95 disabled:opacity-50"
      >
        Log Unscheduled Set
      </button>
    </form>
  );
}

export function QuickUnscheduledExerciseSheet({
  isOpen,
  openNonce,
  onClose,
}: {
  isOpen: boolean;
  openNonce: number;
  onClose: () => void;
}) {
  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Log Unscheduled Set"
      subtitle="Recorded offline-first · Syncs automatically"
      icon={<Dumbbell className="w-4 h-4 text-accent" />}
      bodyClassName="flex-1 overflow-y-auto p-4 space-y-3"
    >
      <QuickUnscheduledExerciseBody key={openNonce} onClose={onClose} />
    </ModalSheet>
  );
}
