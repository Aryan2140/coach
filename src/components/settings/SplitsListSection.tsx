'use client';

import React, { useState } from 'react';
import { Edit3, Layers, Plus, Share2, Trash2, Upload } from 'lucide-react';
import { OverflowMenu } from '@/components/ui/OverflowMenu';
import { SmartEmptyState } from '@/components/ui/SmartEmptyState';
import { accentColorVar } from '@/lib/accentColors';
import { formatRecurrenceSummary } from '@/lib/schedule';
import { createClient } from '@/lib/supabase/client';
import type { Split, SplitExercise } from '@/types/database';

export function SplitsListSection({
  splits,
  splitExercises,
  onNewSplit,
  onEditSplit,
  onImportSplit,
  onExportSplit,
  onDeletedSplit,
}: {
  splits: Split[];
  splitExercises: SplitExercise[];
  onNewSplit: () => void;
  onEditSplit: (split: Split) => void;
  onImportSplit: () => void;
  onExportSplit: (split: Split) => void;
  onDeletedSplit: (splitId: string) => void;
}) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleDeleteSplit = async (splitId: string) => {
    const supabase = createClient();
    const { error } = await supabase.from('splits').delete().eq('id', splitId);
    if (!error) {
      onDeletedSplit(splitId);
      setConfirmDeleteId(null);
    }
  };

  return (
    <section className="rounded-2xl bg-surface border border-line p-4 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold text-ink tabular-nums">
          Splits ({splits.length})
        </h2>
        <div className="flex items-center gap-2">
          <OverflowMenu
            ariaLabel="Split import options"
            items={[
              {
                id: 'import',
                label: 'Import JSON',
                icon: <Upload className="w-4 h-4 text-accent" />,
                onSelect: onImportSplit,
              },
            ]}
          />
          <button
            type="button"
            onClick={onNewSplit}
            className="h-12 px-3.5 rounded-xl bg-accent text-on-accent text-[13px] font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>New Split</span>
          </button>
        </div>
      </div>

      {splits.length === 0 ? (
        <SmartEmptyState
          compact
          icon={<Layers className="w-4 h-4" />}
          title="No splits yet"
          actions={[
            {
              label: 'Create Split',
              variant: 'primary',
              icon: <Plus className="w-4 h-4" />,
              onClick: onNewSplit,
            },
            {
              label: 'Import Split',
              variant: 'outline',
              icon: <Upload className="w-4 h-4 text-accent" />,
              onClick: onImportSplit,
            },
          ]}
        />
      ) : (
        <div className="space-y-2.5">
          {splits.map((s) => {
            const rows = splitExercises.filter((se) => se.split_id === s.id);
            const activeCount = rows.filter((r) => r.is_active).length;
            const archivedCount = rows.length - activeCount;

            return (
              <div
                key={s.id}
                className="rounded-xl bg-elevated border border-line p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: accentColorVar(s.accent_color) }}
                      />
                      <span className="text-[15px] font-semibold text-ink truncate">
                        {s.name}
                      </span>
                      {s.short_enabled && (
                        <span className="px-2 py-0.5 rounded bg-accent-tint text-positive text-[11px] font-medium">
                          Short
                        </span>
                      )}
                    </div>
                    <div className="text-[12px] text-muted mt-1 tabular-nums">
                      {formatRecurrenceSummary(s)} · {activeCount} active
                      {archivedCount > 0 ? ` · ${archivedCount} archived` : ''}
                    </div>
                  </div>

                  <OverflowMenu
                    ariaLabel={`Actions for ${s.name}`}
                    items={[
                      {
                        id: 'edit',
                        label: 'Edit Split',
                        icon: <Edit3 className="w-4 h-4" />,
                        onSelect: () => onEditSplit(s),
                      },
                      {
                        id: 'export',
                        label: 'Export JSON',
                        icon: <Share2 className="w-4 h-4 text-accent" />,
                        onSelect: () => onExportSplit(s),
                      },
                      {
                        id: 'delete',
                        label: 'Delete Split',
                        icon: <Trash2 className="w-4 h-4" />,
                        tone: 'danger',
                        onSelect: () =>
                          setConfirmDeleteId((prev) => (prev === s.id ? null : s.id)),
                      },
                    ]}
                  />
                </div>

                {confirmDeleteId === s.id && (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-danger/10 border border-danger/35 px-3 py-2">
                    <span className="text-[12px] text-danger">
                      Delete split? Workout logs stay intact.
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-12 px-3 rounded-lg text-[12px] font-medium text-muted hover:text-ink"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteSplit(s.id)}
                        className="min-h-12 px-3 rounded-lg bg-danger text-on-danger text-[12px] font-semibold"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
