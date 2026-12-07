'use client';

import React, { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { createCustomExercise } from '@/lib/splitMutations';
import { filterExercises } from '@/lib/workoutHelpers';
import type { Exercise } from '@/types/database';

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

export function ExercisePickerSection({
  userId,
  exercises,
  activeCount,
  onAddExercise,
  onExerciseCreated,
  onError,
}: {
  userId: string;
  exercises: Exercise[];
  activeCount: number;
  onAddExercise: (exercise: Exercise) => void;
  onExerciseCreated: (exercise: Exercise) => void;
  onError: (message: string | null) => void;
}) {
  const [query, setQuery] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState('Chest');
  const [customEquipment, setCustomEquipment] = useState('Dumbbell');
  const [customCue, setCustomCue] = useState('');
  const [creatingCustom, setCreatingCustom] = useState(false);

  const searchResults = useMemo(() => {
    if (!query.trim()) return [];
    return filterExercises(exercises, query, 8);
  }, [exercises, query]);

  const handleCreateCustom = async () => {
    if (!customName.trim()) return;
    setCreatingCustom(true);
    onError(null);
    try {
      const supabase = createClient();
      const created = await createCustomExercise(supabase, userId, {
        name: customName,
        primary_muscle: customMuscle,
        equipment: customEquipment,
        movement_pattern: 'Custom',
        form_cue: customCue,
      });

      onExerciseCreated(created);
      onAddExercise(created);
      setCustomName('');
      setCustomCue('');
      setShowCustomForm(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to create exercise.');
    } finally {
      setCreatingCustom(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-medium text-muted tabular-nums">
          Exercises ({activeCount} active)
        </span>
        <button
          type="button"
          onClick={() => setShowCustomForm((prev) => !prev)}
          className="min-h-12 px-2 -my-2 text-[12px] font-medium text-accent hover:underline"
        >
          {showCustomForm ? 'Cancel' : '+ Custom Exercise'}
        </button>
      </div>

      {showCustomForm && (
        <div className="rounded-xl bg-elevated border border-accent/30 p-3 space-y-2.5">
          <input
            type="text"
            aria-label="Custom exercise name"
            placeholder="Custom exercise name…"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            className="w-full h-12 px-3 rounded-lg bg-surface border border-line text-[13px] text-ink focus:outline-none focus:border-accent"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Primary muscle"
              value={customMuscle}
              onChange={(e) => setCustomMuscle(e.target.value)}
              className="h-12 px-2.5 rounded-lg bg-surface border border-line text-[12px] text-ink"
            >
              {MUSCLES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <select
              aria-label="Equipment"
              value={customEquipment}
              onChange={(e) => setCustomEquipment(e.target.value)}
              className="h-12 px-2.5 rounded-lg bg-surface border border-line text-[12px] text-ink"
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
            aria-label="Form cue"
            placeholder="Concise 1-line form cue…"
            value={customCue}
            onChange={(e) => setCustomCue(e.target.value)}
            className="w-full h-12 px-3 rounded-lg bg-surface border border-line text-[12px] text-ink focus:outline-none focus:border-accent"
          />
          <button
            type="button"
            disabled={creatingCustom || !customName.trim()}
            onClick={handleCreateCustom}
            className="w-full h-12 rounded-lg bg-accent text-on-accent text-[13px] font-semibold disabled:opacity-50"
          >
            {creatingCustom ? 'Creating…' : 'Save & Add'}
          </button>
        </div>
      )}

      <div className="relative">
        <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          aria-label="Search exercise library to add"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search exercises to add…"
          className="w-full h-12 pl-10 pr-3 rounded-xl bg-elevated border border-line text-[13px] text-ink placeholder:text-muted/60 focus:outline-none focus:border-accent"
        />
      </div>

      {searchResults.length > 0 && (
        <div className="rounded-xl bg-elevated border border-line-strong divide-y divide-line max-h-48 overflow-y-auto">
          {searchResults.map((ex) => (
            <button
              key={ex.id}
              type="button"
              onClick={() => {
                onAddExercise(ex);
                setQuery('');
              }}
              className="w-full min-h-12 px-3 py-2 flex items-center justify-between text-left hover:bg-surface transition-colors"
            >
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-ink truncate">{ex.name}</div>
                <div className="text-[11px] text-muted">
                  {ex.primary_muscle} · {ex.equipment}
                </div>
              </div>
              <Plus className="w-4 h-4 text-accent shrink-0" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
