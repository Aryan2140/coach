'use client';

import React, { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Layers, Plus, Search, X, Zap } from 'lucide-react';
import { AppShell } from '@/components/shell/AppShell';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { ExercisePostureSvg } from '@/components/workout/ExercisePostureSvg';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { createClient } from '@/lib/supabase/client';
import { lbsToKg } from '@/lib/units';
import type { AccentColor, Exercise, RecurrenceType, Split } from '@/types/database';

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

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function WorkoutView({
  initialSplits,
  exercises,
}: {
  initialSplits: Split[];
  exercises: Exercise[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { preferences } = usePreferences();

  const actionParam = searchParams.get('action');

  const [splits, setSplits] = useState<Split[]>(initialSplits);
  const [search, setSearch] = useState('');
  const [muscle, setMuscle] = useState('All');

  // New Split modal state
  const [splitName, setSplitName] = useState('');
  const [recurrenceType, setRecurrenceType] = useState<RecurrenceType>('weekdays');
  const [weekdays, setWeekdays] = useState<number[]>([1, 3, 5]);
  const [intervalVal, setIntervalVal] = useState(2);
  const [accentColor, setAccentColor] = useState<AccentColor>('cyan');
  const [savingSplit, setSavingSplit] = useState(false);

  // Unscheduled quick exercise log modal state
  const [selectedExerciseId, setSelectedExerciseId] = useState<string>(exercises[0]?.id ?? '');
  const [weightInput, setWeightInput] = useState('60');
  const [repsInput, setRepsInput] = useState('10');
  const [isEstimated, setIsEstimated] = useState(false);
  const [savingSet, setSavingSet] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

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

  const closeActionModal = () => {
    router.replace('/workout');
  };

  const handleCreateSplit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!splitName.trim()) return;
    setSavingSplit(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from('splits')
        .insert({
          user_id: user.id,
          name: splitName.trim(),
          accent_color: accentColor,
          recurrence_type: recurrenceType,
          weekdays: recurrenceType === 'weekdays' ? weekdays : [],
          interval_value:
            recurrenceType === 'fortnightly' ? 2 : Math.max(1, Number(intervalVal) || 1),
        })
        .select('*')
        .single<Split>();

      if (!error && data) {
        setSplits((prev) => [...prev, data]);
        setSplitName('');
        setToast(`Created split "${data.name}"`);
        closeActionModal();
        router.refresh();
      }
    } finally {
      setSavingSplit(false);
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
      subtitle={`${exercises.length} Science-Based Exercises`}
      rightSlot={
        <button
          type="button"
          onClick={() => router.push('/workout?action=new-split')}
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

        {/* Splits Strip */}
        <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-mono uppercase tracking-wider text-[#8E8E98]">
              Splits ({splits.length})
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
            <div className="rounded-xl bg-[#0A0A0C] border border-dashed border-white/[0.10] p-3.5 text-[12px] text-[#8E8E98] flex items-center justify-between">
              <span>Create your first recurring split.</span>
              <UnitDisplay type="mass" value={20} className="text-[12px]" />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {splits.map((s) => (
                <div
                  key={s.id}
                  className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] px-3.5 py-3 flex items-center justify-between"
                >
                  <div>
                    <div className="text-[14px] font-medium text-[#F5F5F7]">{s.name}</div>
                    <div className="text-[11px] font-mono text-[#8E8E98] mt-0.5">
                      {s.recurrence_type === 'weekdays'
                        ? s.weekdays.map((d) => WEEKDAY_LABELS[d]).join(' · ') || 'Custom days'
                        : s.recurrence_type.replace('_', ' ')}
                    </div>
                  </div>
                  <span
                    className="w-2.5 h-2.5 rounded-full"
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
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Exercise Library with Interactive Start/End Posture SVG */}
        <section className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#8E8E98] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search 168 exercises, equipment, or muscle…"
              className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#141418] border border-white/[0.08] text-[14px] text-[#F5F5F7] placeholder:text-[#8E8E98]/60 focus:outline-none focus:border-[#00E5FF]/50"
            />
          </div>

          {/* Muscle Group Chips */}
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

      {/* Context-Aware Sheets */}
      <AnimatePresence>
        {(actionParam === 'new-split' || actionParam === 'unscheduled') && (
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
              {actionParam === 'new-split' ? (
                <form onSubmit={handleCreateSplit} className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Layers className="w-4 h-4 text-[#9D6BFF]" />
                      <h2 className="text-[15px] font-semibold text-[#F5F5F7]">Create New Split</h2>
                    </div>
                    <button type="button" onClick={closeActionModal} className="text-[#8E8E98]">
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <input
                    type="text"
                    required
                    value={splitName}
                    onChange={(e) => setSplitName(e.target.value)}
                    placeholder="Upper Hypertrophy, Push A…"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#0A0A0C] border border-white/[0.09] text-[14px] text-[#F5F5F7] focus:outline-none focus:border-[#9D6BFF]"
                  />

                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ['daily', 'Daily'],
                        ['weekdays', 'Specific Weekdays'],
                        ['interval_days', 'Every N Days'],
                        ['fortnightly', 'Fortnightly'],
                      ] as [RecurrenceType, string][]
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setRecurrenceType(id)}
                        className={`h-9 rounded-xl border text-[12px] font-medium ${
                          recurrenceType === id
                            ? 'bg-[#9D6BFF]/15 border-[#9D6BFF]/50 text-[#F5F5F7]'
                            : 'bg-[#0A0A0C] border-white/[0.07] text-[#8E8E98]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {recurrenceType === 'weekdays' && (
                    <div className="grid grid-cols-7 gap-1">
                      {WEEKDAY_LABELS.map((lbl, idx) => {
                        const on = weekdays.includes(idx);
                        return (
                          <button
                            key={lbl}
                            type="button"
                            onClick={() =>
                              setWeekdays((prev) =>
                                prev.includes(idx)
                                  ? prev.filter((d) => d !== idx)
                                  : [...prev, idx].sort()
                              )
                            }
                            className={`h-9 rounded-lg text-[11px] font-mono border ${
                              on
                                ? 'bg-[#00E5FF]/15 border-[#00E5FF]/50 text-[#00E5FF]'
                                : 'bg-[#0A0A0C] border-white/[0.07] text-[#8E8E98]'
                            }`}
                          >
                            {lbl}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {(recurrenceType === 'interval_days' || recurrenceType === 'interval_weeks') && (
                    <div className="flex items-center justify-between rounded-xl bg-[#0A0A0C] border border-white/[0.07] px-3.5 h-11">
                      <span className="text-[12px] font-mono text-[#8E8E98]">Repeat Every</span>
                      <input
                        type="number"
                        min={1}
                        value={intervalVal}
                        onChange={(e) => setIntervalVal(Number(e.target.value) || 1)}
                        className="w-16 text-right bg-transparent font-mono text-[14px] text-[#F5F5F7] focus:outline-none"
                      />
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    {(['cyan', 'lime', 'coral', 'violet'] as AccentColor[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setAccentColor(c)}
                        className={`h-8 flex-1 rounded-lg border text-[11px] font-mono uppercase ${
                          accentColor === c
                            ? 'border-white/50 text-[#F5F5F7] bg-[#1C1C22]'
                            : 'border-white/[0.07] text-[#8E8E98] bg-[#0A0A0C]'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>

                  <button
                    type="submit"
                    disabled={savingSplit}
                    className="w-full h-11 rounded-xl bg-[#9D6BFF] text-[#0A0A0C] text-[14px] font-semibold"
                  >
                    {savingSplit ? 'Saving…' : 'Create Split'}
                  </button>
                </form>
              ) : (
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
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AppShell>
  );
}
