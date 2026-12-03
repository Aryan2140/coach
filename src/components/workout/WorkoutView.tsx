'use client';

import React, { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Edit3, Plus, Search, Sparkles, X, Zap } from 'lucide-react';
import { AppShell } from '@/components/shell/AppShell';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { ExercisePostureSvg } from '@/components/workout/ExercisePostureSvg';
import { SplitBuilderModal } from '@/components/workout/SplitBuilderModal';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { createClient } from '@/lib/supabase/client';
import {
  calculateNextSessionTarget,
  generateDailyPriorityGoal,
  type ExerciseSessionHistory,
} from '@/lib/progressionEngine';
import {
  formatRecurrenceSummary,
  getTodayIsoDate,
  isSplitScheduledOnDate,
} from '@/lib/schedule';
import { lbsToKg } from '@/lib/units';
import type { Exercise, Split, SplitExercise } from '@/types/database';

const MUSCLE_FILTERS = [
  'All',
  'Chest',
  'Back',
  'Shoulders',
  'Quads',
  'Hamstrings',
  'Glutes',
  'Biceps',
  'Triceps',
  'Calves',
  'Core',
  'Forearms',
  'Full Body',
];

export function WorkoutView({
  initialSplits,
  initialSplitExercises,
  initialExercises,
  historyByExercise,
}: {
  initialSplits: Split[];
  initialSplitExercises: SplitExercise[];
  initialExercises: Exercise[];
  historyByExercise: Record<string, ExerciseSessionHistory[]>;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { preferences } = usePreferences();

  const actionParam = searchParams.get('action');

  const [splits, setSplits] = useState<Split[]>(initialSplits);
  const [splitExercises, setSplitExercises] = useState<SplitExercise[]>(initialSplitExercises);
  const [exercises, setExercises] = useState<Exercise[]>(initialExercises);
  const [editingSplit, setEditingSplit] = useState<Split | null>(null);
  const [manualBuilderOpen, setManualBuilderOpen] = useState(false);
  const [sessionModes, setSessionModes] = useState<Record<string, 'regular' | 'short'>>({});

  const [search, setSearch] = useState('');
  const [muscle, setMuscle] = useState('All');

  // Unscheduled quick exercise log modal state
  const [selectedExerciseId, setSelectedExerciseId] = useState<string>(
    initialExercises[0]?.id ?? ''
  );
  const [weightInput, setWeightInput] = useState('60');
  const [repsInput, setRepsInput] = useState('10');
  const [isEstimated, setIsEstimated] = useState(false);
  const [savingSet, setSavingSet] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const exercisesById = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );

  const todayIso = getTodayIsoDate();

  const scheduledTodaySplits = useMemo(
    () => splits.filter((s) => isSplitScheduledOnDate(s, todayIso)),
    [splits, todayIso]
  );

  const dailyPriorityGoal = useMemo(() => {
    const items = scheduledTodaySplits.flatMap((split) =>
      splitExercises
        .filter((se) => se.split_id === split.id && se.is_active)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((se) => {
          const ex = exercisesById.get(se.exercise_id);
          return {
            config: {
              exerciseId: se.exercise_id,
              exerciseName: ex?.name ?? 'Exercise',
              targetSets: se.target_sets,
              repMin: se.rep_min,
              repMax: se.rep_max,
              weightStepKg: Number(se.weight_step_kg),
            },
            sessions: historyByExercise[se.exercise_id] ?? [],
          };
        })
    );

    return generateDailyPriorityGoal(items, preferences);
  }, [exercisesById, historyByExercise, preferences, scheduledTodaySplits, splitExercises]);

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exercises.filter((ex) => {
      if (muscle !== 'All' && ex.primary_muscle !== muscle) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q) ||
        ex.primary_muscle.toLowerCase().includes(q)
      );
    });
  }, [exercises, muscle, search]);

  const builderOpen = manualBuilderOpen || actionParam === 'new-split';

  const closeActionModal = () => {
    setManualBuilderOpen(false);
    setEditingSplit(null);
    if (actionParam) {
      router.replace('/workout');
    }
  };

  const handleLogUnscheduledSet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExerciseId) return;
    setSavingSet(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const ex = exercises.find((item) => item.id === selectedExerciseId);
      const rawWeight = Math.max(0, Number(weightInput) || 0);
      const weightKg =
        preferences.primary_mass_unit === 'lbs' ? lbsToKg(rawWeight) : rawWeight;
      const reps = Math.max(0, Math.round(Number(repsInput) || 0));

      const { data: workout, error: wErr } = await supabase
        .from('workout_logs')
        .insert({
          user_id: user.id,
          title: ex?.name ?? 'Unscheduled Exercise',
          session_type: 'unscheduled',
          completed_at: new Date().toISOString(),
        })
        .select('id')
        .single();

      if (!wErr && workout) {
        await supabase.from('set_logs').insert({
          user_id: user.id,
          workout_log_id: workout.id,
          exercise_id: selectedExerciseId,
          set_number: 1,
          weight_kg: Number(weightKg.toFixed(3)),
          reps,
          is_estimated: isEstimated,
        });
        setToast(`Logged ${ex?.name ?? 'set'}`);
        closeActionModal();
        router.refresh();
      }
    } finally {
      setSavingSet(false);
    }
  };

  return (
    <AppShell
      title="Workout"
      subtitle={`${splits.length} Splits · ${exercises.length} Exercises`}
      rightSlot={
        <button
          type="button"
          onClick={() => {
            setEditingSplit(null);
            setManualBuilderOpen(true);
          }}
          className="h-8 px-2.5 rounded-lg bg-[#9D6BFF]/15 border border-[#9D6BFF]/40 text-[#9D6BFF] text-[11px] font-mono font-medium inline-flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Split</span>
        </button>
      }
    >
      <div className="space-y-4">
        {toast && (
          <div className="rounded-xl bg-[#00E5FF]/10 border border-[#00E5FF]/35 px-3.5 py-2 text-[12px] font-mono text-[#00E5FF] flex items-center justify-between">
            <span>{toast}</span>
            <button type="button" onClick={() => setToast(null)}>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Daily Priority Coaching Goal */}
        <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#00E5FF]" />
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#00E5FF]">
                Daily Priority Goal
              </span>
            </div>
            <span className="text-[10px] font-mono uppercase text-[#8E8E98]">
              {scheduledTodaySplits.length > 0
                ? scheduledTodaySplits.map((s) => s.name).join(' · ')
                : 'Rest / Unscheduled'}
            </span>
          </div>
          <p className="text-[14px] font-medium text-[#F5F5F7] leading-snug">
            {dailyPriorityGoal.headline}
          </p>
        </section>

        {/* Programmed Splits & Double Progression Targets */}
        <section className="space-y-3">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[12px] font-mono uppercase tracking-wider text-[#8E8E98]">
              Programmed Splits ({splits.length})
            </span>
            <button
              type="button"
              onClick={() => router.push('/workout?action=unscheduled')}
              className="text-[11px] font-mono text-[#00E5FF] hover:underline"
            >
              + Log Unscheduled
            </button>
          </div>

          {splits.length === 0 ? (
            <div className="rounded-2xl bg-[#141418] border border-dashed border-white/[0.10] p-4 flex items-center justify-between">
              <span className="text-[13px] text-[#8E8E98]">
                Build a custom split to unlock daily progression targets.
              </span>
              <button
                type="button"
                onClick={() => {
                  setEditingSplit(null);
                  setManualBuilderOpen(true);
                }}
                className="px-3 h-8 rounded-lg bg-[#9D6BFF] text-[#0A0A0C] text-[12px] font-semibold shrink-0"
              >
                + Builder
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {splits.map((s) => {
                const mode = sessionModes[s.id] ?? 'regular';
                const scheduledToday = isSplitScheduledOnDate(s, todayIso);
                const rows = splitExercises
                  .filter((se) => se.split_id === s.id && se.is_active)
                  .sort((a, b) => a.sort_order - b.sort_order)
                  .filter((se) => (mode === 'short' && s.short_enabled ? se.include_in_short : true));

                const archivedCount = splitExercises.filter(
                  (se) => se.split_id === s.id && !se.is_active
                ).length;

                return (
                  <div
                    key={s.id}
                    className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{
                              backgroundColor:
                                s.accent_color === 'cyan'
                                  ? '#00E5FF'
                                  : s.accent_color === 'lime'
                                  ? '#B8FF3B'
                                  : s.accent_color === 'coral'
                                  ? '#FF5A5F'
                                  : '#9D6BFF',
                            }}
                          />
                          <h3 className="text-[15px] font-semibold text-[#F5F5F7] truncate">
                            {s.name}
                          </h3>
                          {scheduledToday && (
                            <span className="px-1.5 py-0.5 rounded bg-[#00E5FF]/15 border border-[#00E5FF]/35 text-[#00E5FF] text-[9px] font-mono uppercase">
                              Today
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-[#8E8E98] mt-0.5">
                          {formatRecurrenceSummary(s)} · {rows.length} active
                          {archivedCount > 0 ? ` · ${archivedCount} archived` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {s.short_enabled && (
                          <div className="inline-flex rounded-lg bg-[#0A0A0C] border border-white/[0.08] p-0.5">
                            {(['regular', 'short'] as const).map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() =>
                                  setSessionModes((prev) => ({ ...prev, [s.id]: m }))
                                }
                                className={`px-2 py-1 rounded-md text-[10px] font-mono uppercase ${
                                  mode === m
                                    ? 'bg-[#B8FF3B] text-[#0A0A0C] font-semibold'
                                    : 'text-[#8E8E98]'
                                }`}
                              >
                                {m === 'regular' ? 'Reg' : 'Short'}
                              </button>
                            ))}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setEditingSplit(s);
                            setManualBuilderOpen(true);
                          }}
                          aria-label={`Edit ${s.name}`}
                          className="w-8 h-8 rounded-lg bg-[#0A0A0C] border border-white/[0.08] flex items-center justify-center text-[#8E8E98] hover:text-[#F5F5F7]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {rows.length > 0 && (
                      <div className="space-y-1.5">
                        {rows.map((se) => {
                          const ex = exercisesById.get(se.exercise_id);
                          const setsCount =
                            mode === 'short' && s.short_enabled
                              ? se.short_target_sets ?? Math.max(1, se.target_sets - 1)
                              : se.target_sets;

                          const target = calculateNextSessionTarget(
                            {
                              exerciseId: se.exercise_id,
                              exerciseName: ex?.name ?? 'Exercise',
                              targetSets: setsCount,
                              repMin: se.rep_min,
                              repMax: se.rep_max,
                              weightStepKg: Number(se.weight_step_kg),
                            },
                            historyByExercise[se.exercise_id] ?? []
                          );

                          return (
                            <div
                              key={se.id}
                              className="rounded-xl bg-[#0A0A0C] border border-white/[0.06] px-3 py-2 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="text-[13px] font-medium text-[#F5F5F7] truncate">
                                  {ex?.name ?? 'Exercise'}
                                </div>
                                <div className="text-[10px] font-mono text-[#8E8E98]">
                                  {setsCount}×{se.rep_min}–{se.rep_max} · Target:{' '}
                                  {target.targetRepsPerSet.join(',')} reps
                                </div>
                              </div>

                              <div className="shrink-0 text-right">
                                {target.targetWeightKg !== null ? (
                                  <UnitDisplay
                                    type="mass"
                                    value={target.targetWeightKg}
                                    className="text-[12px]"
                                  />
                                ) : (
                                  <span className="text-[11px] font-mono text-[#8E8E98]">
                                    Baseline
                                  </span>
                                )}
                                <div
                                  className={`text-[9px] font-mono uppercase ${
                                    target.action === 'increase_weight'
                                      ? 'text-[#B8FF3B]'
                                      : target.action === 'confirm_estimated'
                                      ? 'text-[#FF5A5F]'
                                      : 'text-[#00E5FF]'
                                  }`}
                                >
                                  {target.action === 'increase_weight'
                                    ? 'Weight Jump'
                                    : target.action === 'confirm_estimated'
                                    ? 'Confirm Est'
                                    : target.action === 'add_reps'
                                    ? 'Rep Push'
                                    : 'New'}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Exercise Library with Interactive Start/End Posture SVG */}
        <section className="space-y-3 pt-1">
          <div className="relative">
            <Search className="w-4 h-4 text-[#8E8E98] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${exercises.length} exercises, equipment, or muscle…`}
              className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#141418] border border-white/[0.08] text-[14px] text-[#F5F5F7] placeholder:text-[#8E8E98]/60 focus:outline-none focus:border-[#00E5FF]/50"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {MUSCLE_FILTERS.map((m) => {
              const active = muscle === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMuscle(m)}
                  className={`px-3 h-8 rounded-lg text-[12px] font-medium whitespace-nowrap border transition-colors ${
                    active
                      ? 'bg-[#00E5FF]/15 border-[#00E5FF]/45 text-[#00E5FF]'
                      : 'bg-[#141418] border-white/[0.07] text-[#8E8E98] hover:text-[#F5F5F7]'
                  }`}
                >
                  {m}
                </button>
              );
            })}
          </div>

          <div className="text-[11px] font-mono text-[#8E8E98] flex items-center justify-between px-0.5">
            <span>{filteredExercises.length} exercises</span>
            <span>Tap diagram to toggle Start / End</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {filteredExercises.map((ex) => (
              <div
                key={ex.id}
                className="rounded-2xl bg-[#141418] border border-white/[0.08] p-3 flex items-center gap-3"
              >
                <ExercisePostureSvg frames={ex.posture_frames} size={78} />

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#0A0A0C] border border-white/[0.07] text-[#00E5FF]">
                      {ex.primary_muscle}
                    </span>
                    <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#0A0A0C] border border-white/[0.07] text-[#8E8E98]">
                      {ex.equipment}
                    </span>
                    {ex.is_custom && (
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#9D6BFF]/15 border border-[#9D6BFF]/35 text-[#9D6BFF]">
                        Custom
                      </span>
                    )}
                  </div>
                  <h3 className="text-[14px] font-semibold text-[#F5F5F7] leading-snug truncate">
                    {ex.name}
                  </h3>
                  <p className="text-[12px] text-[#8E8E98] leading-snug line-clamp-2">
                    {ex.form_cue}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Full Custom Split & Routine Builder Modal */}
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
          onClose={closeActionModal}
          onExerciseCreated={(ex) => setExercises((prev) => [ex, ...prev])}
          onSaved={({ split, splitExercises: savedRows }) => {
            setSplits((prev) => {
              const exists = prev.some((s) => s.id === split.id);
              return exists ? prev.map((s) => (s.id === split.id ? split : s)) : [...prev, split];
            });
            setSplitExercises((prev) => [
              ...prev.filter((se) => se.split_id !== split.id),
              ...savedRows,
            ]);
            setToast(`Saved split "${split.name}"`);
            closeActionModal();
            router.refresh();
          }}
        />
      )}

      {/* Unscheduled Exercise Quick Log Modal */}
      <AnimatePresence>
        {actionParam === 'unscheduled' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeActionModal}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-[#141418] border border-white/[0.10] p-5 space-y-4"
            >
              <form onSubmit={handleLogUnscheduledSet} className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-[#00E5FF]" />
                    <h2 className="text-[15px] font-semibold text-[#F5F5F7]">
                      Log Unscheduled Exercise
                    </h2>
                  </div>
                  <button type="button" onClick={closeActionModal} className="text-[#8E8E98]">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <select
                  value={selectedExerciseId}
                  onChange={(e) => setSelectedExerciseId(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[#0A0A0C] border border-white/[0.09] text-[13px] text-[#F5F5F7] focus:outline-none focus:border-[#00E5FF]"
                >
                  {exercises.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name} ({ex.primary_muscle})
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-3">
                    <label className="block text-[10px] font-mono uppercase text-[#8E8E98] mb-1">
                      Weight ({preferences.primary_mass_unit})
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      inputMode="decimal"
                      value={weightInput}
                      onChange={(e) => setWeightInput(e.target.value)}
                      className="w-full bg-transparent text-[16px] font-mono font-semibold text-[#F5F5F7] focus:outline-none"
                    />
                  </div>

                  <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-3">
                    <label className="block text-[10px] font-mono uppercase text-[#8E8E98] mb-1">
                      Reps
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={repsInput}
                      onChange={(e) => setRepsInput(e.target.value)}
                      className="w-full bg-transparent text-[16px] font-mono font-semibold text-[#F5F5F7] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsEstimated((prev) => !prev)}
                  className={`w-full h-10 px-3.5 rounded-xl border text-[12px] font-mono flex items-center justify-between ${
                    isEstimated
                      ? 'bg-[#B8FF3B]/10 border-[#B8FF3B]/40 text-[#B8FF3B]'
                      : 'bg-[#0A0A0C] border-white/[0.08] text-[#8E8E98]'
                  }`}
                >
                  <span>Mark as Estimated</span>
                  <span>{isEstimated ? 'TRUE' : 'FALSE'}</span>
                </button>

                <button
                  type="submit"
                  disabled={savingSet}
                  className="w-full h-11 rounded-xl bg-[#00E5FF] text-[#0A0A0C] text-[14px] font-semibold"
                >
                  {savingSet ? 'Logging…' : 'Log Set'}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AppShell>
  );
}
