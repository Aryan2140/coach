'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, Reorder, motion, useDragControls } from 'framer-motion';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  GripVertical,
  Layers,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { createClient } from '@/lib/supabase/client';
import { WEEKDAY_ORDER, getTodayIsoDate } from '@/lib/schedule';
import {
  createCustomExercise,
  saveSplitWithExercises,
  type SplitExerciseDraft,
} from '@/lib/splitMutations';
import { kgToLbs, lbsToKg } from '@/lib/units';
import type {
  AccentColor,
  Exercise,
  RecurrenceType,
  Split,
  SplitExercise,
} from '@/types/database';

const MUSCLES = [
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

const EQUIPMENTS = [
  'Barbell',
  'Dumbbell',
  'Cable',
  'Machine',
  'Smith Machine',
  'Bodyweight',
  'Kettlebell',
  'Band',
];

interface DraftWithKey extends SplitExerciseDraft {
  localKey: string;
}

interface SortableExerciseRowProps {
  item: DraftWithKey;
  exercise: Exercise | undefined;
  index: number;
  total: number;
  sessionMode: 'regular' | 'short';
  primaryMassUnit: 'kg' | 'lbs';
  onMove: (index: number, delta: -1 | 1) => void;
  onChange: (localKey: string, patch: Partial<DraftWithKey>) => void;
  onRemove: (item: DraftWithKey) => void;
}

function SortableExerciseRow({
  item,
  exercise,
  index,
  total,
  sessionMode,
  primaryMassUnit,
  onMove,
  onChange,
  onRemove,
}: SortableExerciseRowProps) {
  const dragControls = useDragControls();
  const displayStep =
    primaryMassUnit === 'lbs'
      ? Number(kgToLbs(item.weight_step_kg).toFixed(1))
      : Number(item.weight_step_kg.toFixed(2));

  const shortSetsValue = item.short_target_sets ?? Math.max(1, item.target_sets - 1);

  return (
    <Reorder.Item
      value={item}
      dragListener={false}
      dragControls={dragControls}
      className={`rounded-xl border p-3 space-y-2.5 transition-colors ${
        item.is_active
          ? 'bg-[#0A0A0C] border-white/[0.08]'
          : 'bg-[#0A0A0C]/55 border-white/[0.04] opacity-65'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onPointerDown={(e) => dragControls.start(e)}
            aria-label="Drag to reorder"
            className="touch-none p-1 text-[#8E8E98] hover:text-[#F5F5F7] cursor-grab active:cursor-grabbing shrink-0"
          >
            <GripVertical className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="text-[13px] font-medium text-[#F5F5F7] truncate">
              {exercise?.name ?? 'Exercise'}
            </div>
            <div className="text-[10px] font-mono text-[#8E8E98] flex items-center gap-1.5">
              <span>{exercise?.primary_muscle}</span>
              <span>·</span>
              <span>{exercise?.equipment}</span>
              {!item.is_active && (
                <span className="text-[#FF5A5F] uppercase">· Archived</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onMove(index, -1)}
            disabled={index === 0}
            aria-label="Move up"
            className="w-7 h-7 rounded-lg bg-[#141418] border border-white/[0.07] flex items-center justify-center text-[#8E8E98] disabled:opacity-30"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onMove(index, 1)}
            disabled={index === total - 1}
            aria-label="Move down"
            className="w-7 h-7 rounded-lg bg-[#141418] border border-white/[0.07] flex items-center justify-center text-[#8E8E98] disabled:opacity-30"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onChange(item.localKey, { is_active: !item.is_active })}
            title={item.is_active ? 'Archive (keeps set history)' : 'Restore to active'}
            aria-label={item.is_active ? 'Archive exercise' : 'Restore exercise'}
            className={`h-7 px-2 rounded-lg border text-[10px] font-mono inline-flex items-center gap-1 ${
              item.is_active
                ? 'bg-[#141418] border-white/[0.08] text-[#8E8E98] hover:text-[#F5F5F7]'
                : 'bg-[#B8FF3B]/15 border-[#B8FF3B]/40 text-[#B8FF3B]'
            }`}
          >
            <Archive className="w-3 h-3" />
            <span>{item.is_active ? 'Active' : 'Restore'}</span>
          </button>
          <button
            type="button"
            onClick={() => onRemove(item)}
            aria-label="Remove from split"
            className="w-7 h-7 rounded-lg bg-[#141418] border border-white/[0.07] flex items-center justify-center text-[#8E8E98] hover:text-[#FF5A5F]"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {sessionMode === 'regular' ? (
        <div className="grid grid-cols-4 gap-2 pt-0.5">
          <div className="rounded-lg bg-[#141418] border border-white/[0.06] px-2.5 py-1.5">
            <label className="block text-[9px] font-mono uppercase text-[#8E8E98]">Sets</label>
            <input
              type="number"
              min={1}
              max={20}
              value={item.target_sets}
              onChange={(e) =>
                onChange(item.localKey, {
                  target_sets: Math.min(20, Math.max(1, Number(e.target.value) || 1)),
                })
              }
              className="w-full bg-transparent text-[13px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
            />
          </div>

          <div className="rounded-lg bg-[#141418] border border-white/[0.06] px-2.5 py-1.5">
            <label className="block text-[9px] font-mono uppercase text-[#8E8E98]">Rep Min</label>
            <input
              type="number"
              min={1}
              max={50}
              value={item.rep_min}
              onChange={(e) => {
                const min = Math.max(1, Number(e.target.value) || 1);
                onChange(item.localKey, {
                  rep_min: min,
                  rep_max: Math.max(min, item.rep_max),
                });
              }}
              className="w-full bg-transparent text-[13px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
            />
          </div>

          <div className="rounded-lg bg-[#141418] border border-white/[0.06] px-2.5 py-1.5">
            <label className="block text-[9px] font-mono uppercase text-[#8E8E98]">Rep Max</label>
            <input
              type="number"
              min={item.rep_min}
              max={60}
              value={item.rep_max}
              onChange={(e) =>
                onChange(item.localKey, {
                  rep_max: Math.max(item.rep_min, Number(e.target.value) || item.rep_min),
                })
              }
              className="w-full bg-transparent text-[13px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
            />
          </div>

          <div className="rounded-lg bg-[#141418] border border-white/[0.06] px-2.5 py-1.5">
            <label className="block text-[9px] font-mono uppercase text-[#00E5FF]">
              Step ({primaryMassUnit})
            </label>
            <input
              type="number"
              step="any"
              min="0.01"
              value={displayStep}
              onChange={(e) => {
                const raw = Math.max(0.25, Number(e.target.value) || 0.25);
                const kg = primaryMassUnit === 'lbs' ? lbsToKg(raw) : raw;
                onChange(item.localKey, { weight_step_kg: Number(kg.toFixed(3)) });
              }}
              className="w-full bg-transparent text-[13px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
            />
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-lg bg-[#141418] border border-white/[0.06] px-3 py-2">
          <button
            type="button"
            onClick={() =>
              onChange(item.localKey, { include_in_short: !item.include_in_short })
            }
            className={`px-2.5 h-7 rounded-md text-[11px] font-mono border transition-colors ${
              item.include_in_short
                ? 'bg-[#00E5FF]/15 border-[#00E5FF]/45 text-[#00E5FF]'
                : 'bg-[#0A0A0C] border-white/[0.07] text-[#8E8E98]'
            }`}
          >
            {item.include_in_short ? 'Included in Short' : 'Skipped in Short'}
          </button>

          {item.include_in_short && (
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-[#8E8E98]">Short Sets</span>
              <input
                type="number"
                min={1}
                max={20}
                value={shortSetsValue}
                onChange={(e) =>
                  onChange(item.localKey, {
                    short_target_sets: Math.min(20, Math.max(1, Number(e.target.value) || 1)),
                  })
                }
                className="w-14 h-7 px-2 rounded-md bg-[#0A0A0C] border border-white/[0.08] text-center text-[13px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
              />
              <span className="text-[10px] font-mono text-[#8E8E98]">
                (Reg {item.target_sets})
              </span>
            </div>
          )}
        </div>
      )}

      {sessionMode === 'regular' && (
        <div className="flex items-center justify-between text-[10px] font-mono text-[#8E8E98] px-0.5">
          <span>
            Double Progression: {item.target_sets}×{item.rep_min}–{item.rep_max}
          </span>
          <span>
            +<UnitDisplay type="mass" value={item.weight_step_kg} className="text-[10px]" />
          </span>
        </div>
      )}
    </Reorder.Item>
  );
}

export function SplitBuilderModal({
  isOpen,
  editingSplit,
  existingSplitExercises,
  exercises,
  onClose,
  onSaved,
  onExerciseCreated,
}: {
  isOpen: boolean;
  editingSplit: Split | null;
  existingSplitExercises: SplitExercise[];
  exercises: Exercise[];
  onClose: () => void;
  onSaved: (result: { split: Split; splitExercises: SplitExercise[] }) => void;
  onExerciseCreated: (exercise: Exercise) => void;
}) {
  const { preferences } = usePreferences();

  const [name, setName] = useState(editingSplit?.name ?? '');
  const [accentColor, setAccentColor] = useState<AccentColor>(
    editingSplit?.accent_color ?? 'cyan'
  );
  const [recurrenceType, setRecurrenceType] = useState<RecurrenceType>(
    editingSplit?.recurrence_type ?? 'weekdays'
  );
  const [weekdays, setWeekdays] = useState<number[]>(
    editingSplit?.weekdays?.length ? editingSplit.weekdays : [1, 3, 5]
  );
  const [intervalValue, setIntervalValue] = useState<number>(
    editingSplit?.interval_value ?? 2
  );
  const [anchorDate, setAnchorDate] = useState<string>(
    editingSplit?.anchor_date ?? getTodayIsoDate()
  );
  const [shortEnabled, setShortEnabled] = useState<boolean>(
    editingSplit?.short_enabled ?? false
  );
  const [sessionTab, setSessionTab] = useState<'regular' | 'short'>('regular');

  const [drafts, setDrafts] = useState<DraftWithKey[]>(() =>
    [...existingSplitExercises]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((se) => ({
        localKey: se.id,
        id: se.id,
        exercise_id: se.exercise_id,
        sort_order: se.sort_order,
        target_sets: se.target_sets,
        short_target_sets: se.short_target_sets,
        include_in_short: se.include_in_short,
        rep_min: se.rep_min,
        rep_max: se.rep_max,
        weight_step_kg: Number(se.weight_step_kg),
        rest_seconds: se.rest_seconds,
        is_active: se.is_active,
        notes: se.notes,
      }))
  );
  const [removedIds, setRemovedIds] = useState<string[]>([]);

  // Autocomplete search & custom exercise creation
  const [query, setQuery] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState('Chest');
  const [customEquipment, setCustomEquipment] = useState('Dumbbell');
  const [customCue, setCustomCue] = useState('');
  const [creatingCustom, setCreatingCustom] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const exercisesById = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return exercises
      .filter(
        (ex) =>
          ex.name.toLowerCase().includes(q) ||
          ex.primary_muscle.toLowerCase().includes(q) ||
          ex.equipment.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [exercises, query]);

  if (!isOpen) return null;

  const scheduleCategory: 'daily' | 'weekdays' | 'interval' =
    recurrenceType === 'daily'
      ? 'daily'
      : recurrenceType === 'weekdays'
      ? 'weekdays'
      : 'interval';

  const handleAddExercise = (ex: Exercise) => {
    setDrafts((prev) => [
      ...prev,
      {
        localKey: `${ex.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        exercise_id: ex.id,
        sort_order: prev.length,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 8,
        rep_max: 10,
        weight_step_kg: preferences.primary_mass_unit === 'lbs' ? Number(lbsToKg(5).toFixed(3)) : 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
    ]);
    setQuery('');
  };

  const handleMove = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= drafts.length) return;
    setDrafts((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next.map((item, i) => ({ ...item, sort_order: i }));
    });
  };

  const handleUpdateDraft = (localKey: string, patch: Partial<DraftWithKey>) => {
    setDrafts((prev) =>
      prev.map((d) => (d.localKey === localKey ? { ...d, ...patch } : d))
    );
  };

  const handleRemoveDraft = (item: DraftWithKey) => {
    if (item.id) {
      setRemovedIds((prev) => [...prev, item.id!]);
    }
    setDrafts((prev) =>
      prev
        .filter((d) => d.localKey !== item.localKey)
        .map((d, i) => ({ ...d, sort_order: i }))
    );
  };

  const handleCreateCustom = async () => {
    if (!customName.trim()) return;
    setCreatingCustom(true);
    setError(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const created = await createCustomExercise(supabase, user.id, {
        name: customName,
        primary_muscle: customMuscle,
        equipment: customEquipment,
        movement_pattern: 'Custom',
        form_cue: customCue,
      });

      onExerciseCreated(created);
      handleAddExercise(created);
      setCustomName('');
      setCustomCue('');
      setShowCustomForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create exercise.');
    } finally {
      setCreatingCustom(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Split title is required.');
      return;
    }
    if (recurrenceType === 'weekdays' && weekdays.length === 0) {
      setError('Select at least one weekday.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const normalizedDrafts = drafts.map((d, idx) => ({
        ...d,
        sort_order: idx,
      }));

      const result = await saveSplitWithExercises(supabase, user.id, {
        splitId: editingSplit?.id,
        name,
        accent_color: accentColor,
        recurrence_type: recurrenceType,
        weekdays,
        interval_value: recurrenceType === 'daily' ? 1 : intervalValue,
        anchor_date: anchorDate,
        short_enabled: shortEnabled,
        exercises: normalizedDrafts,
        removedExerciseRowIds: removedIds,
      });

      onSaved(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save split.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4"
      >
        <motion.div
          initial={{ y: 36, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 36, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 30 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-xl max-h-[90dvh] rounded-2xl bg-[#141418] border border-white/[0.10] flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3.5 border-b border-white/[0.08] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#9D6BFF]" />
              <h2 className="text-[15px] font-semibold text-[#F5F5F7]">
                {editingSplit ? 'Edit Split & Schedule' : 'Custom Split Builder'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close builder"
              className="p-1 text-[#8E8E98] hover:text-[#F5F5F7]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-4 space-y-4">
            {error && (
              <div className="rounded-xl bg-[#FF5A5F]/10 border border-[#FF5A5F]/35 px-3.5 py-2 text-[12px] text-[#FF5A5F]">
                {error}
              </div>
            )}

            {/* Split Title + Accent Color */}
            <div className="space-y-2.5">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Split title (e.g. Upper Hypertrophy, Pull A)…"
                className="w-full h-11 px-3.5 rounded-xl bg-[#0A0A0C] border border-white/[0.09] text-[14px] text-[#F5F5F7] placeholder:text-[#8E8E98]/60 focus:outline-none focus:border-[#00E5FF]/60"
              />

              <div className="grid grid-cols-4 gap-2">
                {(['cyan', 'lime', 'coral', 'violet'] as AccentColor[]).map((c) => {
                  const hex =
                    c === 'cyan'
                      ? '#00E5FF'
                      : c === 'lime'
                      ? '#B8FF3B'
                      : c === 'coral'
                      ? '#FF5A5F'
                      : '#9D6BFF';
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setAccentColor(c)}
                      className={`h-8 rounded-lg border text-[11px] font-mono uppercase flex items-center justify-center gap-1.5 ${
                        accentColor === c
                          ? 'bg-[#1C1C22] border-white/40 text-[#F5F5F7]'
                          : 'bg-[#0A0A0C] border-white/[0.07] text-[#8E8E98]'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: hex }}
                      />
                      <span>{c}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dynamic Recurrence Selector */}
            <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-3.5 space-y-3">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#8E8E98]">
                Schedule Recurrence
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'daily', label: 'Daily' },
                  { id: 'weekdays', label: 'Weekly' },
                  { id: 'interval', label: 'Interval' },
                ].map((opt) => {
                  const active = scheduleCategory === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        if (opt.id === 'daily') setRecurrenceType('daily');
                        else if (opt.id === 'weekdays') setRecurrenceType('weekdays');
                        else if (recurrenceType === 'daily' || recurrenceType === 'weekdays') {
                          setRecurrenceType('interval_days');
                        }
                      }}
                      className={`h-9 rounded-lg border text-[12px] font-medium transition-colors ${
                        active
                          ? 'bg-[#9D6BFF]/15 border-[#9D6BFF]/50 text-[#F5F5F7]'
                          : 'bg-[#141418] border-white/[0.07] text-[#8E8E98]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {scheduleCategory === 'weekdays' && (
                <div className="grid grid-cols-7 gap-1">
                  {WEEKDAY_ORDER.map((w) => {
                    const on = weekdays.includes(w.day);
                    return (
                      <button
                        key={w.day}
                        type="button"
                        onClick={() =>
                          setWeekdays((prev) =>
                            prev.includes(w.day)
                              ? prev.filter((d) => d !== w.day)
                              : [...prev, w.day]
                          )
                        }
                        className={`h-9 rounded-lg text-[11px] font-mono border ${
                          on
                            ? 'bg-[#00E5FF]/15 border-[#00E5FF]/50 text-[#00E5FF]'
                            : 'bg-[#141418] border-white/[0.07] text-[#8E8E98]'
                        }`}
                      >
                        {w.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {scheduleCategory === 'interval' && (
                <div className="grid grid-cols-12 gap-2">
                  <div className="col-span-3 rounded-lg bg-[#141418] border border-white/[0.07] px-2.5 py-1.5">
                    <label className="block text-[9px] font-mono uppercase text-[#8E8E98]">
                      Every
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={90}
                      value={intervalValue}
                      onChange={(e) => setIntervalValue(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full bg-transparent text-[13px] font-mono font-semibold text-[#F5F5F7] focus:outline-none"
                    />
                  </div>
                  <div className="col-span-4 rounded-lg bg-[#141418] border border-white/[0.07] px-2 py-1.5">
                    <label className="block text-[9px] font-mono uppercase text-[#8E8E98]">
                      Unit
                    </label>
                    <select
                      value={recurrenceType}
                      onChange={(e) => setRecurrenceType(e.target.value as RecurrenceType)}
                      className="w-full bg-transparent text-[13px] font-medium text-[#F5F5F7] focus:outline-none"
                    >
                      <option value="interval_days">Days</option>
                      <option value="interval_weeks">Weeks</option>
                      <option value="fortnightly">Fortnights</option>
                    </select>
                  </div>
                  <div className="col-span-5 rounded-lg bg-[#141418] border border-white/[0.07] px-2.5 py-1.5">
                    <label className="block text-[9px] font-mono uppercase text-[#8E8E98]">
                      Anchor Date
                    </label>
                    <input
                      type="date"
                      value={anchorDate}
                      onChange={(e) => setAnchorDate(e.target.value)}
                      className="w-full bg-transparent text-[12px] font-mono text-[#F5F5F7] focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Regular vs Short Session Config Switch */}
            <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-[#F5F5F7]">
                  Short Session Variant
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = !shortEnabled;
                    setShortEnabled(next);
                    if (!next) setSessionTab('regular');
                  }}
                  className={`px-3 h-7 rounded-lg border text-[11px] font-mono ${
                    shortEnabled
                      ? 'bg-[#B8FF3B]/15 border-[#B8FF3B]/45 text-[#B8FF3B]'
                      : 'bg-[#141418] border-white/[0.07] text-[#8E8E98]'
                  }`}
                >
                  {shortEnabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              {shortEnabled && (
                <div className="grid grid-cols-2 gap-1.5">
                  {(['regular', 'short'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setSessionTab(tab)}
                      className={`h-8 rounded-lg border text-[12px] font-medium capitalize ${
                        sessionTab === tab
                          ? 'bg-[#1C1C22] border-[#00E5FF]/45 text-[#00E5FF]'
                          : 'bg-[#141418] border-white/[0.07] text-[#8E8E98]'
                      }`}
                    >
                      {tab === 'regular' ? 'Regular Targets' : 'Short Session Overrides'}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Exercise Autocomplete & Custom Exercise Creator */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#8E8E98]">
                  Exercises ({drafts.filter((d) => d.is_active).length} active)
                </span>
                <button
                  type="button"
                  onClick={() => setShowCustomForm((prev) => !prev)}
                  className="text-[11px] font-mono text-[#00E5FF] hover:underline"
                >
                  {showCustomForm ? 'Cancel Custom' : '+ Custom Exercise'}
                </button>
              </div>

              {showCustomForm && (
                <div className="rounded-xl bg-[#0A0A0C] border border-[#00E5FF]/30 p-3 space-y-2.5">
                  <input
                    type="text"
                    placeholder="Custom exercise name…"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#141418] border border-white/[0.08] text-[13px] text-[#F5F5F7] focus:outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={customMuscle}
                      onChange={(e) => setCustomMuscle(e.target.value)}
                      className="h-9 px-2.5 rounded-lg bg-[#141418] border border-white/[0.08] text-[12px] text-[#F5F5F7]"
                    >
                      {MUSCLES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                    <select
                      value={customEquipment}
                      onChange={(e) => setCustomEquipment(e.target.value)}
                      className="h-9 px-2.5 rounded-lg bg-[#141418] border border-white/[0.08] text-[12px] text-[#F5F5F7]"
                    >
                      {EQUIPMENTS.map((eq) => (
                        <option key={eq} value={eq}>
                          {eq}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="text"
                    placeholder="Concise 1-line form cue…"
                    value={customCue}
                    onChange={(e) => setCustomCue(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#141418] border border-white/[0.08] text-[12px] text-[#F5F5F7] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={creatingCustom || !customName.trim()}
                    onClick={handleCreateCustom}
                    className="w-full h-9 rounded-lg bg-[#00E5FF] text-[#0A0A0C] text-[12px] font-semibold disabled:opacity-50"
                  >
                    {creatingCustom ? 'Creating…' : 'Save & Add to Split'}
                  </button>
                </div>
              )}

              <div className="relative">
                <Search className="w-4 h-4 text-[#8E8E98] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search exercise library to add…"
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#0A0A0C] border border-white/[0.08] text-[13px] text-[#F5F5F7] placeholder:text-[#8E8E98]/60 focus:outline-none focus:border-[#00E5FF]/50"
                />
              </div>

              {searchResults.length > 0 && (
                <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.10] divide-y divide-white/[0.06] max-h-48 overflow-y-auto">
                  {searchResults.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => handleAddExercise(ex)}
                      className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-[#141418] transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-[#F5F5F7] truncate">
                          {ex.name}
                        </div>
                        <div className="text-[10px] font-mono text-[#8E8E98]">
                          {ex.primary_muscle} · {ex.equipment}
                        </div>
                      </div>
                      <Plus className="w-4 h-4 text-[#00E5FF] shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Ordered Split Exercises */}
            {drafts.length === 0 ? (
              <div className="rounded-xl bg-[#0A0A0C] border border-dashed border-white/[0.10] p-4 text-center text-[12px] text-[#8E8E98]">
                Search above to add exercises to this split.
              </div>
            ) : (
              <Reorder.Group
                axis="y"
                values={drafts}
                onReorder={(newOrder) =>
                  setDrafts(newOrder.map((item, i) => ({ ...item, sort_order: i })))
                }
                className="space-y-2.5"
              >
                {drafts.map((item, idx) => (
                  <SortableExerciseRow
                    key={item.localKey}
                    item={item}
                    exercise={exercisesById.get(item.exercise_id)}
                    index={idx}
                    total={drafts.length}
                    sessionMode={shortEnabled ? sessionTab : 'regular'}
                    primaryMassUnit={preferences.primary_mass_unit}
                    onMove={handleMove}
                    onChange={handleUpdateDraft}
                    onRemove={handleRemoveDraft}
                  />
                ))}
              </Reorder.Group>
            )}

            {/* Save Button */}
            <div className="pt-2 sticky bottom-0 bg-[#141418]">
              <button
                type="submit"
                disabled={saving}
                className="w-full h-11 rounded-xl bg-[#00E5FF] text-[#0A0A0C] text-[14px] font-semibold hover:brightness-105 active:scale-[0.99] transition-all disabled:opacity-60"
              >
                {saving
                  ? 'Saving Split…'
                  : editingSplit
                  ? 'Save Changes'
                  : 'Create Split'}
              </button>
            </div>
          </form>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
