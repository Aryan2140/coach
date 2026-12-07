'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Reorder } from 'framer-motion';
import { Layers } from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { SmartEmptyState } from '@/components/ui/SmartEmptyState';
import { ExercisePickerSection } from '@/components/workout/ExercisePickerSection';
import {
  SplitExerciseRowEditor,
  type DraftWithKey,
} from '@/components/workout/SplitExerciseRowEditor';
import { SplitScheduleEditor } from '@/components/workout/SplitScheduleEditor';
import { createClient } from '@/lib/supabase/client';
import { getTodayIsoDate } from '@/lib/schedule';
import { saveSplitWithExercises } from '@/lib/splitMutations';
import { lbsToKg } from '@/lib/units';
import type {
  AccentColor,
  Exercise,
  RecurrenceType,
  Split,
  SplitExercise,
} from '@/types/database';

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
  const { userId, ensureExercisesLoaded } = useAppData();
  const { preferences } = usePreferences();

  useEffect(() => {
    if (isOpen) {
      void ensureExercisesLoaded();
    }
  }, [ensureExercisesLoaded, isOpen]);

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
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const exercisesById = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );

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
        weight_step_kg:
          preferences.primary_mass_unit === 'lbs' ? Number(lbsToKg(5).toFixed(3)) : 2.5,
        rest_seconds: 120,
        is_active: true,
        notes: null,
      },
    ]);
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
      const normalizedDrafts = drafts.map((d, idx) => ({
        ...d,
        rep_min: Math.max(1, d.rep_min),
        rep_max: Math.max(Math.max(1, d.rep_min), d.rep_max),
        sort_order: idx,
      }));

      const result = await saveSplitWithExercises(supabase, userId, {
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
    <ModalSheet
      isOpen={isOpen}
      onClose={onClose}
      title={editingSplit ? 'Edit Split' : 'New Split'}
      icon={<Layers className="w-4 h-4 text-secondary shrink-0" />}
      closeLabel="Close builder"
      maxWidthClass="max-w-xl"
      bodyClassName="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-4 space-y-4">
        {error && (
          <div className="rounded-xl bg-danger/10 border border-danger/35 px-3.5 py-2 text-[12px] text-danger">
            {error}
          </div>
        )}

        <SplitScheduleEditor
          name={name}
          onNameChange={setName}
          accentColor={accentColor}
          onAccentColorChange={setAccentColor}
          recurrenceType={recurrenceType}
          onRecurrenceTypeChange={setRecurrenceType}
          weekdays={weekdays}
          onWeekdaysChange={setWeekdays}
          intervalValue={intervalValue}
          onIntervalValueChange={setIntervalValue}
          anchorDate={anchorDate}
          onAnchorDateChange={setAnchorDate}
          shortEnabled={shortEnabled}
          onShortEnabledChange={setShortEnabled}
          sessionTab={sessionTab}
          onSessionTabChange={setSessionTab}
        />

        <ExercisePickerSection
          userId={userId}
          exercises={exercises}
          activeCount={drafts.filter((d) => d.is_active).length}
          onAddExercise={handleAddExercise}
          onExerciseCreated={onExerciseCreated}
          onError={setError}
        />

        {drafts.length === 0 ? (
          <SmartEmptyState
            compact
            title="No exercises added"
            hint="Search above to add exercises."
          />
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
              <SplitExerciseRowEditor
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

        <div className="pt-2 sticky bottom-0 bg-surface">
          <button
            type="submit"
            disabled={saving}
            className="w-full h-12 rounded-xl bg-accent text-on-accent text-[14px] font-semibold hover:brightness-105 active:scale-[0.99] transition-all disabled:opacity-60"
          >
            {saving ? 'Saving Split…' : editingSplit ? 'Save Changes' : 'Create Split'}
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}
