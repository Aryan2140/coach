'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { ExercisePostureSvg } from '@/components/workout/ExercisePostureSvg';
import { filterExercises } from '@/lib/workoutHelpers';
import type { Exercise } from '@/types/database';

export function ExerciseLibraryModal({
  isOpen,
  onClose,
  exercises,
  onSelectExercise,
  title,
  subtitle,
  badgeByExerciseId,
  selectedExerciseId,
}: {
  isOpen: boolean;
  onClose: () => void;
  exercises: Exercise[];
  onSelectExercise: (exercise: Exercise) => void;
  title?: string;
  subtitle?: string;
  badgeByExerciseId?: Map<string, string>;
  selectedExerciseId?: string | null;
}) {
  const { ensureExercisesLoaded } = useAppData();
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (isOpen) {
      void ensureExercisesLoaded();
    }
  }, [ensureExercisesLoaded, isOpen]);

  const filtered = useMemo(() => filterExercises(exercises, search, 80), [exercises, search]);

  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={onClose}
      title={title ?? `Switch Exercise (${exercises.length})`}
      subtitle={subtitle}
      maxWidthClass="max-w-lg"
      bodyClassName="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      <div className="p-3 border-b border-line shrink-0">
        <div className="relative">
          <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label="Search exercises"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search exercises, muscle, equipment…"
            className="w-full h-12 pl-10 pr-3 rounded-xl bg-elevated border border-line text-[13px] text-ink placeholder:text-muted/70 focus:outline-none focus:border-accent"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {filtered.length === 0 ? (
          <p className="text-[13px] text-muted text-center py-6">
            No matching exercises found.
          </p>
        ) : (
          filtered.map((ex) => {
            const badge = badgeByExerciseId?.get(ex.id);
            const isSelected = Boolean(selectedExerciseId && ex.id === selectedExerciseId);
            return (
              <button
                key={ex.id}
                type="button"
                onClick={() => onSelectExercise(ex)}
                className={`w-full min-h-12 text-left rounded-xl border p-2.5 flex items-center gap-3 transition-colors ${
                  isSelected
                    ? 'bg-accent-tint border-accent/45'
                    : 'bg-elevated border-line hover:border-accent/40'
                }`}
              >
                <ExercisePostureSvg
                  key={ex.id}
                  frames={ex.posture_frames}
                  size={64}
                  interactive={false}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[14px] font-medium text-ink truncate">{ex.name}</div>
                    {badge && (
                      <span className="px-2 py-0.5 rounded-full bg-surface border border-line text-[10px] font-semibold text-accent shrink-0 tabular-nums">
                        {badge}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-muted">
                    {ex.primary_muscle} · {ex.equipment}
                  </div>
                  <p className="text-[11px] text-muted line-clamp-1 mt-0.5">{ex.form_cue}</p>
                </div>
              </button>
            );
          })
        )}
      </div>
    </ModalSheet>
  );
}
