'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Reorder } from 'framer-motion';
import { Layers } from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { NumericInput } from '@/components/ui/NumericInput';
import { SmartEmptyState } from '@/components/ui/SmartEmptyState';
import { ExercisePickerSection } from '@/components/workout/ExercisePickerSection';
import {
  SplitExerciseRowEditor,
  type DraftWithKey,
} from '@/components/workout/SplitExerciseRowEditor';
import { SplitScheduleEditor } from '@/components/workout/SplitScheduleEditor';
import { CARDIO_MODALITIES, getModalityMeta } from '@/lib/cardio';
import type { CardioModality } from '@/types/database';
import { createClient } from '@/lib/supabase/client';
import { getTodayIsoDate } from '@/lib/schedule';
import { saveSplitWithExercises } from '@/lib/splitMutations';
import { lbsToKg } from '@/lib/units';
import { getRememberedExerciseDefault } from '@/lib/workoutHelpers';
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
  const [cardioEnabled, setCardioEnabled] = useState<boolean>(
    editingSplit?.cardio_enabled ?? false
  );
  const [cardioModality, setCardioModality] = useState<CardioModality>(
    editingSplit?.cardio_modality ?? 'treadmill'
  );
  const [cardioDuration, setCardioDuration] = useState<number>(
    editingSplit?.cardio_duration_minutes ?? 15
  );
  const [cardioIncline, setCardioIncline] = useState<number>(
    editingSplit?.cardio_incline ?? 10.0
  );
  const [cardioSpeed, setCardioSpeed] = useState<number>(
    editingSplit?.cardio_speed ?? 5.0
  );
  const [cardioResistance, setCardioResistance] = useState<number>(
    editingSplit?.cardio_resistance ?? 5
  );
  const [cardioIncludeInShort, setCardioIncludeInShort] = useState<boolean>(
    editingSplit?.cardio_include_in_short ?? false
  );
  const [cardioNotes, setCardioNotes] = useState<string>(
    editingSplit?.cardio_notes ?? ''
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
    const remembered = getRememberedExerciseDefault(userId, ex.id);
    const defaultStep =
      preferences.primary_mass_unit === 'lbs' ? Number(lbsToKg(5).toFixed(3)) : 2.5;
    const inferredReps = remembered?.reps && remembered.reps > 0 ? Math.round(remembered.reps) : null;
    const repMin =
      remembered?.repMin ??
      (inferredReps ? Math.max(1, inferredReps - 1) : 8);
    const repMax =
      remembered?.repMax ??
      (inferredReps ? Math.max(repMin, inferredReps + 1) : Math.max(repMin, 10));

    setDrafts((prev) => [
      ...prev,
      {
        localKey: `${ex.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        exercise_id: ex.id,
        sort_order: prev.length,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: repMin,
        rep_max: repMax,
        weight_step_kg: remembered?.weightStepKg ?? defaultStep,
        rest_seconds: remembered?.restSeconds ?? 120,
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

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Split title is required.');
      return;
    }
    if (recurrenceType === 'weekdays' && weekdays.length === 0) {
      setError('Select at least one weekday.');
      return;
    }

    const readNum = (
      fieldName: string,
      fallback: number,
      min: number,
      max: number,
      integer: boolean
    ) => {
      const el = e.currentTarget.elements.namedItem(
        fieldName
      ) as HTMLInputElement | null;
      if (!el) return fallback;
      const raw = Number(el.value);
      if (!Number.isFinite(raw) || el.value.trim() === '') return fallback;
      const clamped = Math.max(min, Math.min(max, raw));
      return integer ? Math.round(clamped) : Number(clamped.toFixed(1));
    };

    const committedDuration = readNum('cardio_duration', cardioDuration, 1, 240, true);
    const committedIncline = readNum('cardio_incline', cardioIncline, 0, 25, false);
    const committedSpeed = readNum('cardio_speed', cardioSpeed, 0.5, 40, false);
    const committedResistance = readNum('cardio_resistance', cardioResistance, 1, 20, true);

    setCardioDuration(committedDuration);
    setCardioIncline(committedIncline);
    setCardioSpeed(committedSpeed);
    setCardioResistance(committedResistance);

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
        cardio_enabled: cardioEnabled,
        cardio_modality: cardioModality,
        cardio_duration_minutes: committedDuration,
        cardio_incline: committedIncline,
        cardio_speed: committedSpeed,
        cardio_resistance: committedResistance,
        cardio_include_in_short: cardioIncludeInShort,
        cardio_notes: cardioNotes.trim() || null,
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

  const applyStarterTemplate = (template: {
    name: string;
    weekdays: number[];
    keywords: string[];
  }) => {
    setName(template.name);
    setRecurrenceType('weekdays');
    setWeekdays(template.weekdays);
    const stepKg =
      preferences.primary_mass_unit === 'lbs'
        ? Number(lbsToKg(5).toFixed(3))
        : 2.5;
    const picked: DraftWithKey[] = [];
    const usedIds = new Set<string>();
    for (const kw of template.keywords) {
      const lower = kw.toLowerCase();
      const match = exercises.find(
        (ex) => !usedIds.has(ex.id) && ex.name.toLowerCase().includes(lower)
      );
      if (match) {
        usedIds.add(match.id);
        picked.push({
          localKey: `tpl-${match.id}-${picked.length}`,
          exercise_id: match.id,
          sort_order: picked.length,
          target_sets: 3,
          short_target_sets: 2,
          include_in_short: picked.length < 4,
          rep_min: 8,
          rep_max: 10,
          weight_step_kg: stepKg,
          rest_seconds: 150,
          is_active: true,
          notes: null,
        });
      }
    }
    if (picked.length > 0) {
      setDrafts(picked);
    }
  };

  const STARTER_TEMPLATES = [
    {
      name: 'Push Day',
      weekdays: [1, 4],
      keywords: ['bench press', 'incline', 'overhead press', 'lateral raise', 'tricep'],
    },
    {
      name: 'Pull Day',
      weekdays: [2, 5],
      keywords: ['lat pulldown', 'barbell row', 'cable row', 'face pull', 'curl'],
    },
    {
      name: 'Leg Day',
      weekdays: [3, 6],
      keywords: ['squat', 'romanian deadlift', 'leg press', 'leg curl', 'calf'],
    },
    {
      name: 'Full Body',
      weekdays: [1, 3, 5],
      keywords: ['squat', 'bench press', 'barbell row', 'overhead press', 'romanian deadlift'],
    },
  ];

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

        {!editingSplit && (
          <div className="rounded-xl bg-elevated border border-line p-3 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Quick Starter Templates
            </div>
            <div className="flex flex-wrap gap-1.5">
              {STARTER_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.name}
                  type="button"
                  onClick={() => applyStarterTemplate(tpl)}
                  className="h-8 px-3 rounded-lg bg-surface border border-line text-[12px] font-medium text-ink hover:border-accent/50 hover:text-accent transition-colors"
                >
                  {tpl.name}
                </button>
              ))}
            </div>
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

        <div className="rounded-xl border border-line bg-elevated p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[13px] font-semibold text-ink">
                Cardio Finisher
              </p>
              <p className="text-[12px] text-muted">
                Optional cardio session after the last set
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={cardioEnabled}
              onClick={() => setCardioEnabled((v) => !v)}
              className={`min-h-[48px] px-3 rounded-lg text-[12px] font-semibold transition-colors ${
                cardioEnabled
                  ? 'bg-accent text-on-accent'
                  : 'bg-surface border border-line text-muted hover:text-ink'
              }`}
            >
              {cardioEnabled ? 'Enabled' : 'Off'}
            </button>
          </div>

          {cardioEnabled && (
            <div className="space-y-3 pt-1 border-t border-line">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">
                    Modality
                  </label>
                  <select
                    value={cardioModality}
                    onChange={(e) =>
                      setCardioModality(e.target.value as CardioModality)
                    }
                    className="w-full h-11 rounded-lg border border-line bg-surface px-2.5 text-[13px] text-ink focus:outline-none focus:border-accent"
                  >
                    {CARDIO_MODALITIES.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">
                    Duration (min)
                  </label>
                  <NumericInput
                    name="cardio_duration"
                    aria-label="Duration (min)"
                    integer
                    min={1}
                    max={240}
                    fallback={15}
                    value={cardioDuration}
                    onCommit={setCardioDuration}
                    onLiveChange={setCardioDuration}
                    className="w-full h-11 rounded-lg border border-line bg-surface px-3 text-[13px] text-ink tabular-nums focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {getModalityMeta(cardioModality).hasIncline && (
                  <div>
                    <label className="block text-[11px] font-medium text-muted mb-1">
                      Incline (%)
                    </label>
                    <NumericInput
                      name="cardio_incline"
                      aria-label="Incline (%)"
                      decimals={1}
                      min={0}
                      max={25}
                      fallback={0}
                      value={cardioIncline}
                      onCommit={setCardioIncline}
                      onLiveChange={setCardioIncline}
                      className="w-full h-11 rounded-lg border border-line bg-surface px-2.5 text-[13px] text-ink tabular-nums focus:outline-none focus:border-accent"
                    />
                  </div>
                )}

                {getModalityMeta(cardioModality).hasSpeed && (
                  <div>
                    <label className="block text-[11px] font-medium text-muted mb-1">
                      Speed (km/h)
                    </label>
                    <NumericInput
                      name="cardio_speed"
                      aria-label="Speed (km/h)"
                      decimals={1}
                      min={0.5}
                      max={40}
                      fallback={5}
                      value={cardioSpeed}
                      onCommit={setCardioSpeed}
                      onLiveChange={setCardioSpeed}
                      className="w-full h-11 rounded-lg border border-line bg-surface px-2.5 text-[13px] text-ink tabular-nums focus:outline-none focus:border-accent"
                    />
                  </div>
                )}

                {getModalityMeta(cardioModality).hasResistance && (
                  <div>
                    <label className="block text-[11px] font-medium text-muted mb-1">
                      Level / Res
                    </label>
                    <NumericInput
                      name="cardio_resistance"
                      aria-label="Level / Res"
                      integer
                      min={1}
                      max={20}
                      fallback={5}
                      value={cardioResistance}
                      onCommit={setCardioResistance}
                      onLiveChange={setCardioResistance}
                      className="w-full h-11 rounded-lg border border-line bg-surface px-2.5 text-[13px] text-ink tabular-nums focus:outline-none focus:border-accent"
                    />
                  </div>
                )}
              </div>

              {shortEnabled && (
                <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer min-h-[44px]">
                  <span className="text-[12px] text-ink">
                    Include cardio in Short Session mode
                  </span>
                  <input
                    type="checkbox"
                    checked={cardioIncludeInShort}
                    onChange={(e) => setCardioIncludeInShort(e.target.checked)}
                    className="h-5 w-5 accent-[var(--accent)] rounded"
                  />
                </label>
              )}

              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">
                  Cardio Notes (optional)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={cardioNotes}
                  onChange={(e) => setCardioNotes(e.target.value)}
                  placeholder="e.g. Zone 2 steady state"
                  className="w-full h-11 rounded-lg border border-line bg-surface px-3 text-[13px] text-ink focus:outline-none focus:border-accent"
                />
              </div>
            </div>
          )}
        </div>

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
