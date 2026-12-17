'use client';

import React from 'react';
import { Check, Circle, X } from 'lucide-react';
import { ModalSheet } from '@/components/ui/ModalSheet';
import type { ExerciseListItem, ExerciseListStatus } from '@/lib/workoutHelpers';

function getRowCardStyle(status: ExerciseListStatus): React.CSSProperties | undefined {
  if (status === 'completed') {
    return {
      backgroundColor: 'color-mix(in srgb, var(--accent-lime) 14%, var(--bg-surface))',
      borderColor: 'color-mix(in srgb, var(--accent-lime) 48%, transparent)',
    };
  }
  if (status === 'partial') {
    return {
      backgroundColor: 'color-mix(in srgb, var(--tone-ochre) 15%, var(--bg-surface))',
      borderColor: 'color-mix(in srgb, var(--tone-ochre) 50%, transparent)',
    };
  }
  if (status === 'missed') {
    return {
      backgroundColor: 'color-mix(in srgb, var(--accent-coral) 14%, var(--bg-surface))',
      borderColor: 'color-mix(in srgb, var(--accent-coral) 48%, transparent)',
    };
  }
  return undefined;
}

function getStatusBoxStyle(status: ExerciseListStatus): React.CSSProperties | undefined {
  if (status === 'completed') {
    return {
      borderColor: 'color-mix(in srgb, var(--accent-lime) 42%, var(--border-subtle))',
    };
  }
  if (status === 'partial') {
    return {
      borderColor: 'color-mix(in srgb, var(--tone-ochre) 42%, var(--border-subtle))',
    };
  }
  if (status === 'missed') {
    return {
      borderColor: 'color-mix(in srgb, var(--accent-coral) 42%, var(--border-subtle))',
    };
  }
  return undefined;
}

function StatusGlyph({ status }: { status: ExerciseListStatus }) {
  if (status === 'completed') {
    return (
      <Check
        className="w-5 h-5"
        strokeWidth={2.75}
        style={{ color: 'var(--accent-lime)' }}
        aria-label="Completed"
      />
    );
  }
  if (status === 'partial') {
    return (
      <Circle
        className="w-4 h-4"
        strokeWidth={2.75}
        style={{ color: 'var(--tone-ochre)' }}
        aria-label="Partially completed"
      />
    );
  }
  if (status === 'missed') {
    return (
      <X
        className="w-5 h-5"
        strokeWidth={2.75}
        style={{ color: 'var(--accent-coral)' }}
        aria-label="Missed"
      />
    );
  }
  return (
    <Circle
      className="w-3.5 h-3.5 text-muted/60"
      strokeWidth={2}
      aria-label="Not started"
    />
  );
}

export function ExerciseListModal({
  isOpen,
  onClose,
  splitName,
  items,
  activeItemKey,
  onSelectItem,
}: {
  isOpen: boolean;
  onClose: () => void;
  splitName: string;
  items: ExerciseListItem[];
  activeItemKey: string | null;
  onSelectItem: (item: ExerciseListItem) => void;
}) {
  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={onClose}
      title={splitName || 'Exercise List'}
      closeLabel="Close exercise list"
      bodyClassName="flex-1 overflow-y-auto p-3.5 space-y-2"
    >
      {items.length === 0 ? (
        <p className="text-[13px] text-muted text-center py-6">
          No exercises in this split yet.
        </p>
      ) : (
        items.map((item) => {
          const isIdle = item.status === 'idle';
          const isActive = activeItemKey === item.key;
          const setsText =
            item.targetSets === null
              ? `${item.completedSets}/∞`
              : `${item.completedSets}/${item.targetSets}`;

          return (
            <div key={item.key} className="flex items-stretch gap-2">
              <button
                type="button"
                onClick={() => onSelectItem(item)}
                style={getRowCardStyle(item.status)}
                className={`flex-1 min-w-0 min-h-[48px] rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left transition-colors ${
                  isIdle
                    ? 'bg-elevated/60 border-line opacity-55 hover:opacity-80'
                    : 'hover:brightness-105'
                } ${isActive ? 'ring-1 ring-inset ring-accent/55' : ''}`}
              >
                <div className="min-w-0 flex items-center gap-2">
                  <span className="text-[14px] font-medium text-ink truncate">
                    {item.exerciseName}
                  </span>
                  {item.kind === 'unscheduled' && (
                    <span className="px-1.5 py-0.5 rounded-md bg-surface/70 border border-line text-[10px] font-semibold text-muted shrink-0">
                      ∞
                    </span>
                  )}
                </div>

                <span className="text-[12px] font-semibold text-muted tabular-nums shrink-0">
                  {setsText}
                </span>
              </button>

              <div
                style={getStatusBoxStyle(item.status)}
                className={`w-12 min-w-12 rounded-xl border flex items-center justify-center shrink-0 ${
                  isIdle ? 'bg-elevated/50 border-line opacity-55' : 'bg-elevated'
                }`}
              >
                <StatusGlyph status={item.status} />
              </div>
            </div>
          );
        })
      )}
    </ModalSheet>
  );
}
