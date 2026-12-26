'use client';

import React from 'react';
import { Share2, Zap } from 'lucide-react';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { getResumeSetIndex, getTargetSetsForSplitExercise } from '@/lib/workoutHelpers';
import type { Exercise, Split, SplitExercise } from '@/types/database';

export function ExerciseSwitcherDrawer({
  isOpen,
  onClose,
  splits,
  activeSplit,
  activeQueue,
  safeExerciseIdx,
  sessionMode,
  loggedSlots,
  exerciseSetCursors,
  switchedExerciseName,
  exercisesById,
  onSessionModeChange,
  onSelectSplit,
  onJumpExercise,
  onEditSplit,
  onImportSplit,
  onOpenUnscheduled,
}: {
  isOpen: boolean;
  onClose: () => void;
  splits: Split[];
  activeSplit: Split | null;
  activeQueue: SplitExercise[];
  safeExerciseIdx: number;
  sessionMode: 'regular' | 'short';
  loggedSlots: Record<string, { setLogId: string }>;
  exerciseSetCursors?: Record<string, number>;
  switchedExerciseName?: string | null;
  exercisesById: Map<string, Exercise>;
  onSessionModeChange: (mode: 'regular' | 'short') => void;
  onSelectSplit: (splitId: string) => void;
  onJumpExercise: (idx: number, nextSetIdx: number, slotKey: string) => void;
  onEditSplit: () => void;
  onImportSplit: () => void;
  onOpenUnscheduled: () => void;
}) {
  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Jump to Exercise or Split"
      closeLabel="Close exercise jumper"
      bodyClassName="flex-1 overflow-y-auto p-4 space-y-3.5"
    >
      {switchedExerciseName && (
        <div className="rounded-xl bg-accent-tint border border-accent/35 px-3.5 py-2.5 text-[12px] text-ink">
          <span className="font-semibold text-accent">Switched exercise:</span>{' '}
          {switchedExerciseName} (∞ sets). Tap any split exercise below to return to your split.
        </div>
      )}

      {activeSplit?.short_enabled && (
        <div
          role="group"
          aria-label="Session length mode"
          className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-elevated border border-line"
        >
          {(['regular', 'short'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={sessionMode === m}
              onClick={() => onSessionModeChange(m)}
              className={`h-12 rounded-lg text-[12px] font-medium transition-colors ${
                sessionMode === m
                  ? 'bg-accent text-on-accent font-semibold'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {m === 'regular' ? 'Regular' : 'Short'}
            </button>
          ))}
        </div>
      )}

      {splits.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {splits.map((sp) => (
            <button
              key={sp.id}
              type="button"
              aria-pressed={activeSplit?.id === sp.id}
              onClick={() => onSelectSplit(sp.id)}
              className={`px-3.5 h-12 rounded-xl text-[12px] font-medium whitespace-nowrap border ${
                activeSplit?.id === sp.id
                  ? 'bg-accent-tint border-accent/50 text-accent font-semibold'
                  : 'bg-elevated border-line text-muted'
              }`}
            >
              {sp.name}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-1.5">
        {activeQueue.map((se, idx) => {
          const ex = exercisesById.get(se.exercise_id);
          const count = getTargetSetsForSplitExercise(
            se,
            sessionMode,
            activeSplit?.short_enabled
          );
          const doneCount = Array.from({ length: count }).filter((_, sIdx) =>
            Boolean(loggedSlots[`${se.id}:${sIdx}`])
          ).length;
          const isActiveRow = !switchedExerciseName && idx === safeExerciseIdx;

          return (
            <button
              key={se.id}
              type="button"
              onClick={() => {
                const nextSIdx = getResumeSetIndex(
                  se.id,
                  count,
                  loggedSlots,
                  exerciseSetCursors?.[se.id]
                );
                onJumpExercise(idx, nextSIdx, `${se.id}:${nextSIdx}`);
              }}
              className={`w-full min-h-12 rounded-xl border px-3.5 py-2.5 flex items-center justify-between text-left ${
                isActiveRow
                  ? 'bg-accent-tint border-accent/45'
                  : 'bg-elevated border-line'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[14px] font-medium text-ink truncate">
                  {ex?.name ?? 'Exercise'}
                </div>
                <div className="text-[11px] text-muted tabular-nums">
                  {count} × {se.rep_min}-{se.rep_max} · {doneCount}/{count} logged
                </div>
              </div>
              <span className="text-[12px] font-medium text-accent shrink-0">
                {isActiveRow ? 'Active' : 'Jump'}
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onEditSplit}
          className="h-12 rounded-xl bg-elevated border border-line-strong text-[12px] font-medium text-ink"
        >
          Edit Split
        </button>
        <button
          type="button"
          onClick={onImportSplit}
          className="h-12 rounded-xl bg-elevated border border-line-strong text-[12px] font-medium text-accent inline-flex items-center justify-center gap-1.5"
        >
          <Share2 className="w-4 h-4" />
          <span>Import Split</span>
        </button>
      </div>

      <button
        type="button"
        onClick={onOpenUnscheduled}
        className="w-full h-12 rounded-xl bg-accent-tint border border-accent/35 text-[13px] font-semibold text-accent inline-flex items-center justify-center gap-1.5"
      >
        <Zap className="w-4 h-4" />
        <span>Log Set</span>
      </button>
    </ModalSheet>
  );
}
