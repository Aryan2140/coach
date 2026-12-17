'use client';

import React, { useState } from 'react';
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
    loggedAt?: string;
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
  const [pendingDeleteKey, setPendingDeleteKey] = useState<string | null>(null);

  const handleClose = () => {
    setPendingDeleteKey(null);
    onClose();
  };

  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={handleClose}
      title="Logged Sets"
      subtitle="Today's workout · Requires confirmation to delete"
      closeLabel="Close logged exercises"
      bodyClassName="flex-1 overflow-y-auto p-3.5 space-y-3"
    >
      {groups.length === 0 ? (
        <SmartEmptyState
          compact
          title="No sets logged today"
          hint="View older history in Settings → Splits → All Logged Sets."
        />
      ) : (
        groups.map((group) => {
          const groupConfirmKey = `group:${group.key}`;
          const isConfirmingGroup = pendingDeleteKey === groupConfirmKey;

          return (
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
                        Today
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-muted mt-0.5 tabular-nums">
                    {new Date(group.startedAt).toLocaleTimeString('en-US', {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}{' '}
                    · {group.sets.length} set{group.sets.length === 1 ? '' : 's'}
                  </div>
                </div>

                {!isConfirmingGroup && (
                  <button
                    type="button"
                    onClick={() => setPendingDeleteKey(groupConfirmKey)}
                    aria-label={`Delete all logged sets for ${group.exerciseName}`}
                    className="min-h-10 px-3 rounded-lg bg-danger/10 border border-danger/35 text-danger text-[12px] font-medium shrink-0"
                  >
                    Delete All
                  </button>
                )}
              </div>

              {isConfirmingGroup && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-danger/10 border border-danger/35 px-3 py-2">
                  <span className="text-[12px] text-danger font-medium">
                    Delete all {group.sets.length} sets?
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPendingDeleteKey(null)}
                      className="min-h-9 px-2.5 rounded-lg text-[12px] font-medium text-muted hover:text-ink"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingDeleteKey(null);
                        onDeleteSets(
                          group.sets.map((s) => s.setLogId),
                          group.exerciseName
                        );
                      }}
                      className="min-h-9 px-3 rounded-lg bg-danger text-on-danger text-[12px] font-semibold"
                    >
                      Confirm Delete
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                {group.sets.map((s) => {
                  const setConfirmKey = `set:${s.setLogId}`;
                  const isConfirmingSet = pendingDeleteKey === setConfirmKey;

                  return (
                    <div key={s.setLogId} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 rounded-lg bg-surface border border-line pl-3 pr-1 py-1">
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
                            setPendingDeleteKey(isConfirmingSet ? null : setConfirmKey)
                          }
                          aria-label={`Delete ${group.exerciseName} Set ${s.setNumber}`}
                          className="w-11 h-11 rounded-lg flex items-center justify-center text-muted hover:text-danger"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {isConfirmingSet && (
                        <div className="flex items-center justify-between gap-2 rounded-lg bg-danger/10 border border-danger/35 px-3 py-1.5">
                          <span className="text-[12px] text-danger">
                            Remove Set {s.setNumber}?
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setPendingDeleteKey(null)}
                              className="min-h-9 px-2.5 rounded-lg text-[12px] font-medium text-muted hover:text-ink"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPendingDeleteKey(null);
                                onDeleteSets(
                                  [s.setLogId],
                                  `${group.exerciseName} Set ${s.setNumber}`
                                );
                              }}
                              className="min-h-9 px-3 rounded-lg bg-danger text-on-danger text-[12px] font-semibold"
                            >
                              Confirm Delete
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })
      )}
    </ModalSheet>
  );
}
