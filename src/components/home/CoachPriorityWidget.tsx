'use client';

import React from 'react';
import { Plus, Upload } from 'lucide-react';
import { SmartEmptyState } from '@/components/ui/SmartEmptyState';
import type { DailyPriorityGoal } from '@/lib/progressionEngine';

export function CoachPriorityWidget({
  splitsCount,
  dailyGoal,
  onCreateSplit,
  onImportSplit,
}: {
  splitsCount: number;
  dailyGoal: DailyPriorityGoal;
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
        <p className="text-[15px] font-semibold text-ink leading-snug text-pretty">
          {dailyGoal.headline}
        </p>
      )}
    </section>
  );
}
