'use client';

import React from 'react';
import { ArrowRight, Dumbbell, Plus, Upload } from 'lucide-react';
import { CoachAiIcon } from '@/components/ui/CoachAiIcon';
import { SmartEmptyState } from '@/components/ui/SmartEmptyState';
import { accentColorVar } from '@/lib/accentColors';
import type { DailyPriorityGoal } from '@/lib/progressionEngine';
import type { Split } from '@/types/database';

export function TodaySplitWidget({
  splits,
  selectedSplit,
  dailyGoal,
  isDeloadActive = false,
  sessionMode,
  onSelectSplitAndOpen,
  onSetSessionMode,
  onOpenWorkout,
  onCreateSplit,
  onImportSplit,
}: {
  splits: Split[];
  selectedSplit: Split | null;
  dailyGoal: DailyPriorityGoal;
  isDeloadActive?: boolean;
  activeExerciseCount?: number;
  sessionMode: 'regular' | 'short';
  onSelectSplitAndOpen: (splitId: string) => void;
  onSetSessionMode: (mode: 'regular' | 'short') => void;
  onOpenWorkout: () => void;
  onCreateSplit: () => void;
  onImportSplit: () => void;
}) {
  return (
    <section
      data-testid="widget-today-split"
      className="rounded-2xl bg-surface border border-line p-4 space-y-3 flex flex-col justify-between"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className="w-2 h-2 rounded-full shrink-0"
            style={{
              backgroundColor: selectedSplit
                ? accentColorVar(selectedSplit.accent_color)
                : 'var(--border-strong)',
            }}
          />
          <span className="text-[12px] font-medium text-muted truncate">
            Today&apos;s Split
          </span>
          {isDeloadActive && (
            <span className="inline-flex items-center rounded-full bg-accent-tint border border-accent/35 px-2 py-0.5 text-[10px] font-semibold text-accent shrink-0">
              Deload · 85%
            </span>
          )}
        </div>

        {selectedSplit && selectedSplit.short_enabled && (
          <div
            role="group"
            aria-label="Session length"
            className="inline-flex h-8 rounded-lg bg-control border border-line p-0.5 gap-0.5 shrink-0"
          >
            {(['regular', 'short'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={sessionMode === m}
                onClick={() => onSetSessionMode(m)}
                className={`h-full min-w-[50px] px-2 rounded-[6px] text-[11px] transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  sessionMode === m
                    ? 'bg-accent text-on-accent font-semibold'
                    : 'border border-transparent text-muted font-medium hover:text-ink'
                }`}
              >
                {m === 'regular' ? 'Regular' : 'Short'}
              </button>
            ))}
          </div>
        )}
      </div>

      {splits.length === 0 ? (
        <SmartEmptyState
          compact
          icon={<Dumbbell className="w-4 h-4" aria-hidden="true" />}
          title="No split scheduled today"
          actions={[
            {
              label: 'Create Split',
              variant: 'outline',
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
      ) : selectedSplit ? (
        <>
          <div className="space-y-2.5">
            <h2 className="text-[18px] font-semibold tracking-tight text-ink leading-tight truncate">
              {selectedSplit.name}
            </h2>

            <div
              data-testid="widget-priority-goal"
              className="rounded-xl bg-accent-tint/85 border border-accent/25 px-3 py-2.5 space-y-1"
            >
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-accent">
                <CoachAiIcon className="w-3 h-3 shrink-0" />
                <span>Coach Focus</span>
              </div>
              <p className="text-[13.5px] font-medium text-ink leading-snug text-pretty">
                {isDeloadActive
                  ? 'Deload week active. Weights auto-scaled to 85% with reduced sets to clear fatigue.'
                  : dailyGoal.headline}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenWorkout}
            className="w-full h-10 px-3.5 rounded-xl bg-control border border-line text-ink text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 hover:border-accent/45 transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <span className="truncate">Open Workout</span>
            <ArrowRight className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
          </button>
        </>
      ) : (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2.5">
            <span className="text-[16px] font-semibold text-ink">
              Rest day
            </span>
            <select
              aria-label="Start any split"
              defaultValue=""
              onChange={(e) => {
                if (!e.target.value) return;
                onSelectSplitAndOpen(e.target.value);
              }}
              className="h-9 px-3 rounded-xl bg-control border border-line text-[12.5px] font-medium text-ink hover:border-line-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <option value="" disabled>
                Start split…
              </option>
              {splits.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div
            data-testid="widget-priority-goal"
            className="rounded-xl bg-accent-tint/70 border border-accent/25 px-3 py-2 space-y-0.5"
          >
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-accent">
              <CoachAiIcon className="w-3 h-3 shrink-0" />
              <span>Coach Focus</span>
            </div>
            <p className="text-[13px] font-medium text-ink leading-snug text-pretty">
              {dailyGoal.headline}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
