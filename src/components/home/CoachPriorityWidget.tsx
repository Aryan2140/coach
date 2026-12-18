'use client';

import React from 'react';
import { ArrowRight, Plus, Upload } from 'lucide-react';
import { SmartEmptyState } from '@/components/ui/SmartEmptyState';
import type { DailyPriorityGoal } from '@/lib/progressionEngine';
import type { Split } from '@/types/database';

const GOAL_BADGE_LABELS: Record<DailyPriorityGoal['category'], string> = {
  close_to_jump: 'Unlock Jump',
  stalled: 'Break Plateau',
  progression: 'Target Focus',
  baseline: 'Baseline',
  rest: 'Recovery',
};

export function CoachPriorityWidget({
  splitsCount,
  selectedSplit,
  dailyGoal,
  onTrainGoal,
  onCreateSplit,
  onImportSplit,
}: {
  splitsCount: number;
  selectedSplit: Split | null;
  dailyGoal: DailyPriorityGoal;
  onTrainGoal: (focusExerciseId: string | null) => void;
  onCreateSplit: () => void;
  onImportSplit: () => void;
}) {
  return (
    <section
      data-testid="widget-priority-goal"
      className="rounded-2xl bg-accent-tint border border-accent/35 p-4 space-y-2.5 flex flex-col justify-between h-full"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-semibold text-accent">
          Today&apos;s Focus
        </span>
        <span className="px-2.5 py-0.5 rounded-full bg-surface border border-accent/25 text-[11px] font-medium text-accent shrink-0">
          {GOAL_BADGE_LABELS[dailyGoal.category]}
        </span>
      </div>

      {splitsCount === 0 ? (
        <SmartEmptyState
          compact
          title="No split scheduled today"
          actions={[
            {
              label: 'Create Split',
              variant: 'primary',
              icon: <Plus className="w-4 h-4" aria-hidden="true" />,
              onClick: onCreateSplit,
            },
            {
              label: 'Import Split',
              variant: 'outline',
              icon: <Upload className="w-4 h-4 text-muted" aria-hidden="true" />,
              onClick: onImportSplit,
            },
          ]}
        />
      ) : (
        <>
          <p className="text-[15px] font-semibold text-ink leading-snug text-pretty">
            {dailyGoal.headline}
          </p>

          {selectedSplit && (
            <button
              type="button"
              onClick={() => onTrainGoal(dailyGoal.focusExerciseId)}
              className="w-full h-12 px-4 rounded-xl bg-accent text-on-accent text-[13px] font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.99] transition-transform touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              <span className="truncate">
                {dailyGoal.focusExerciseName
                  ? `Train ${dailyGoal.focusExerciseName}`
                  : `Start ${selectedSplit.name}`}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          )}
        </>
      )}
    </section>
  );
}
