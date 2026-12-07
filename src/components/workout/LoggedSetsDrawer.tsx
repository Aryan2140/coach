'use client';

import React from 'react';
import { Trash2 } from 'lucide-react';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { SmartEmptyState } from '@/components/ui/SmartEmptyState';
import { UnitDisplay } from '@/components/ui/UnitDisplay';

export interface LoggedExerciseGroup {
  key: string;
  exerciseId: string;
  exerciseName: string;
  workoutLogId: string;
  startedAt: string;
  isCurrentSession: boolean;
  sets: Array<{
    setLogId: string;
    setNumber: number;
    weightKg: number;
    reps: number;
    isEstimated: boolean;
  }>;
}

export function LoggedSetsDrawer({
  isOpen,
  onClose,
  groups,
  onDeleteSets,
}: {
  isOpen: boolean;
  onClose: () => void;
  groups: LoggedExerciseGroup[];
  onDeleteSets: (setIds: string[], label?: string) => void;
}) {
  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Logged Sets"
      subtitle="Tap delete to remove synced sets"
      closeLabel="Close logged exercises"
      bodyClassName="flex-1 overflow-y-auto p-3.5 space-y-3"
    >
      {groups.length === 0 ? (
        <SmartEmptyState compact title="No sets logged yet" />
      ) : (
        groups.map((group) => (
          <div
            key={group.key}
            className="rounded-xl bg-elevated border border-line p-3 space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[14px] font-semibold text-ink truncate">
                    {group.exerciseName}
                  </span>
                  {group.isCurrentSession && (
                    <span className="px-2 py-0.5 rounded bg-accent-tint text-accent text-[11px] font-medium">
                      Current
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-muted mt-0.5 tabular-nums">
                  {new Date(group.startedAt).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                  })}{' '}
                  · {group.sets.length} set{group.sets.length === 1 ? '' : 's'}
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  onDeleteSets(
                    group.sets.map((s) => s.setLogId),
                    group.exerciseName
                  )
                }
                aria-label={`Delete all logged sets for ${group.exerciseName}`}
                className="min-h-12 px-3 rounded-lg bg-danger/10 border border-danger/35 text-danger text-[12px] font-medium shrink-0"
              >
                Delete All
              </button>
            </div>

            <div className="space-y-1.5">
              {group.sets.map((s) => (
                <div
                  key={s.setLogId}
                  className="flex items-center justify-between gap-2 rounded-lg bg-surface border border-line pl-3 pr-1 py-1"
                >
                  <div className="text-[13px] text-ink flex items-center gap-2 tabular-nums">
                    <span className="text-muted">Set {s.setNumber}</span>
                    <UnitDisplay
                      type="mass"
                      value={s.weightKg}
                      className="text-[13px]"
                    />
                    <span className="text-muted">×</span>
                    <span className="text-positive font-semibold">{s.reps} reps</span>
                    {s.isEstimated && (
                      <span className="px-1.5 py-0.5 rounded bg-elevated border border-line text-muted text-[10px] font-medium">
                        Est.
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onDeleteSets(
                        [s.setLogId],
                        `${group.exerciseName} Set ${s.setNumber}`
                      )
                    }
                    aria-label={`Delete ${group.exerciseName} Set ${s.setNumber}`}
                    className="w-12 h-12 rounded-lg flex items-center justify-center text-muted hover:text-danger"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))
      )}
    </ModalSheet>
  );
}
