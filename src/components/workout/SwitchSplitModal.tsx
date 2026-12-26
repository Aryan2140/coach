'use client';

import React, { useMemo, useState } from 'react';
import { Check, Layers, Plus, Search, Share2 } from 'lucide-react';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { accentColorVar } from '@/lib/accentColors';
import type { Split, SplitExercise } from '@/types/database';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function formatSplitSchedule(split: Split): string {
  if (split.recurrence_type === 'unscheduled') return 'Unscheduled';
  if (split.recurrence_type === 'daily') return 'Every day';
  if (split.recurrence_type === 'fortnightly') return 'Fortnightly';
  if (split.recurrence_type === 'interval_days') {
    const n = split.interval_value || 1;
    return n === 1 ? 'Every day' : `Every ${n} days`;
  }
  if (split.recurrence_type === 'interval_weeks') {
    const n = split.interval_value || 1;
    return n === 1 ? 'Weekly' : `Every ${n} weeks`;
  }
  if (!split.weekdays || split.weekdays.length === 0) return 'Flexible';
  const sorted = [...split.weekdays].sort((a, b) => a - b);
  return sorted
    .map((d) => DAY_LABELS[d] ?? '')
    .filter(Boolean)
    .join(', ');
}

export function SwitchSplitModal({
  isOpen,
  onClose,
  splits,
  splitExercises,
  activeSplitId,
  title = 'Switch Split',
  onSelectSplit,
  onCreateSplit,
  onImportSplit,
}: {
  isOpen: boolean;
  onClose: () => void;
  splits: Split[];
  splitExercises: SplitExercise[];
  activeSplitId: string | null;
  title?: string;
  onSelectSplit: (splitId: string) => void;
  onCreateSplit?: () => void;
  onImportSplit?: () => void;
}) {
  const [query, setQuery] = useState('');

  const handleClose = () => {
    setQuery('');
    onClose();
  };

  const countsBySplit = useMemo(() => {
    const counts = new Map<string, number>();
    for (const se of splitExercises) {
      if (!se.is_active) continue;
      counts.set(se.split_id, (counts.get(se.split_id) ?? 0) + 1);
    }
    return counts;
  }, [splitExercises]);

  const filteredSplits = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return splits;
    return splits.filter((sp) => sp.name.toLowerCase().includes(trimmed));
  }, [splits, query]);

  const showSearch = splits.length > 5;

  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={handleClose}
      title={title}
      subtitle={
        splits.length > 0
          ? `${splits.length} ${splits.length === 1 ? 'split' : 'splits'}`
          : undefined
      }
      icon={<Layers className="w-4 h-4 text-accent shrink-0" />}
      closeLabel="Close switch split"
      bodyClassName="flex-1 overflow-y-auto p-4 space-y-3"
    >
      {showSearch && (
        <div className="relative">
          <Search
            className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter splits..."
            aria-label="Filter splits"
            className="w-full h-10 pl-8.5 pr-3 rounded-xl bg-control border border-line text-[13px] text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>
      )}

      {splits.length === 0 ? (
        <p className="text-[13px] text-muted text-center py-4">
          No splits created yet.
        </p>
      ) : filteredSplits.length === 0 ? (
        <p className="text-[13px] text-muted text-center py-4">
          No splits match &ldquo;{query.trim()}&rdquo;.
        </p>
      ) : (
        <div className="space-y-1.5">
          {filteredSplits.map((sp) => {
            const isActive = activeSplitId === sp.id;
            const exCount = countsBySplit.get(sp.id) ?? 0;
            const dayText = formatSplitSchedule(sp);
            return (
              <button
                key={sp.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => {
                  onSelectSplit(sp.id);
                  handleClose();
                }}
                className={`w-full min-h-12 rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  isActive
                    ? 'bg-accent-tint border-accent/45'
                    : 'bg-elevated border-line hover:border-line-strong'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: accentColorVar(sp.accent_color) }}
                  />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[14px] font-semibold text-ink truncate">
                        {sp.name}
                      </span>
                      {sp.short_enabled && (
                        <span className="text-[10px] font-medium text-muted bg-control border border-line rounded px-1.5 py-0.5 shrink-0">
                          Short
                        </span>
                      )}
                    </span>
                    <span className="block text-[11px] text-muted tabular-nums truncate">
                      {exCount} {exCount === 1 ? 'exercise' : 'exercises'} · {dayText}
                    </span>
                  </span>
                </span>
                {isActive && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent shrink-0">
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Active</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {(onCreateSplit || onImportSplit) && (
        <div
          className={`grid gap-2 pt-2 border-t border-line ${
            onCreateSplit && onImportSplit ? 'grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {onCreateSplit && (
            <button
              type="button"
              onClick={() => {
                handleClose();
                onCreateSplit();
              }}
              className="h-11 rounded-xl bg-elevated border border-line-strong text-[12px] font-medium text-ink inline-flex items-center justify-center gap-1.5 hover:border-accent/45 transition-colors touch-manipulation"
            >
              <Plus className="w-4 h-4 text-accent" aria-hidden="true" />
              <span>New Split</span>
            </button>
          )}
          {onImportSplit && (
            <button
              type="button"
              onClick={() => {
                handleClose();
                onImportSplit();
              }}
              className="h-11 rounded-xl bg-elevated border border-line-strong text-[12px] font-medium text-accent inline-flex items-center justify-center gap-1.5 hover:border-accent/45 transition-colors touch-manipulation"
            >
              <Share2 className="w-4 h-4" aria-hidden="true" />
              <span>Import Split</span>
            </button>
          )}
        </div>
      )}
    </ModalSheet>
  );
}
