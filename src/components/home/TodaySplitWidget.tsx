'use client';

import React from 'react';
import { ArrowRight, Dumbbell, Plus, Upload } from 'lucide-react';
import { SmartEmptyState } from '@/components/ui/SmartEmptyState';
import { accentColorVar } from '@/lib/accentColors';
import { formatRecurrenceSummary } from '@/lib/schedule';
import type { Split } from '@/types/database';

export function TodaySplitWidget({
  splits,
  selectedSplit,
  activeExerciseCount,
  sessionMode,
  onSelectSplitAndOpen,
  onSetSessionMode,
  onOpenWorkout,
  onCreateSplit,
  onImportSplit,
}: {
  splits: Split[];
  selectedSplit: Split | null;
  activeExerciseCount: number;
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
      className="rounded-2xl bg-surface border border-line p-4 space-y-2.5 flex flex-col justify-between"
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
        </div>

        {selectedSplit && (
          <span className="text-[12px] text-muted shrink-0 tabular-nums">
            {activeExerciseCount} ex · {formatRecurrenceSummary(selectedSplit)}
          </span>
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
          <div className="flex items-center justify-between gap-2">
            <div className="text-[15px] font-semibold text-ink truncate">
              {selectedSplit.name}
            </div>
            {splits.length > 1 && (
              <select
                aria-label="Swap today's split"
                value={selectedSplit.id}
                onChange={(e) => {
                  if (!e.target.value) return;
                  onSelectSplitAndOpen(e.target.value);
                }}
                className="h-8 max-w-[132px] px-2 rounded-lg bg-control border border-line text-[11px] font-medium text-muted hover:text-ink hover:border-line-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent shrink-0 transition-colors"
              >
                {splits.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id === selectedSplit.id ? `Swap: ${s.name}` : s.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-2">
            {selectedSplit.short_enabled && (
              <div
                role="group"
                aria-label="Session length"
                className="inline-flex h-10 rounded-xl bg-control border border-line p-0.5 gap-0.5 shrink-0"
              >
                {(['regular', 'short'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={sessionMode === m}
                    onClick={() => onSetSessionMode(m)}
                    className={`h-full min-w-[56px] px-2.5 rounded-[10px] text-[12px] transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      sessionMode === m
                        ? 'bg-surface border border-line-strong text-ink font-semibold'
                        : 'border border-transparent text-muted font-medium hover:text-ink'
                    }`}
                  >
                    {m === 'regular' ? 'Regular' : 'Short'}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={onOpenWorkout}
              className="flex-1 h-10 px-3.5 rounded-xl bg-control border border-line text-ink text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 hover:border-line-strong transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span className="truncate">Open Workout</span>
              <ArrowRight className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
            </button>
          </div>
        </>
      ) : (
        <div className="flex items-center justify-between gap-2.5">
          <span className="text-[14px] font-medium text-ink">
            Rest day
          </span>
          <select
            aria-label="Start any split"
            defaultValue=""
            onChange={(e) => {
              if (!e.target.value) return;
              onSelectSplitAndOpen(e.target.value);
            }}
            className="h-10 px-3 rounded-xl bg-control border border-line text-[13px] font-medium text-ink hover:border-line-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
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
      )}
    </section>
  );
}
