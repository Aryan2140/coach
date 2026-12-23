'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  History,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import { CoachAiIcon } from '@/components/ui/CoachAiIcon';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { AllLoggedSetsModal } from '@/components/settings/AllLoggedSetsModal';
import { OverflowMenu } from '@/components/ui/OverflowMenu';
import { SmartEmptyState } from '@/components/ui/SmartEmptyState';
import { accentColorVar } from '@/lib/accentColors';
import { hasAnyDefaultSplits } from '@/lib/defaultProgramMeta';
import { formatRecurrenceSummary } from '@/lib/schedule';
import { computeSplitPlanHash } from '@/lib/splitProgressionPlanner';
import { createClient } from '@/lib/supabase/client';
import type { Split, SplitExercise, SplitProgressionPlan } from '@/types/database';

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
  const { userId, exercises, upsertSplit, addSplitsBatch, removeSplitsBatch } = useAppData();
  const { updatePreferences } = usePreferences();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDefaultsStep, setConfirmDefaultsStep] = useState(false);
  const [defaultsBusy, setDefaultsBusy] = useState(false);
  const [defaultsError, setDefaultsError] = useState<string | null>(null);
  const [allLoggedOpen, setAllLoggedOpen] = useState(false);
  const [planningSplitIds, setPlanningSplitIds] = useState<Record<string, boolean>>({});

  const handlePlanSplit = async (split: Split, force = false) => {
    if (planningSplitIds[split.id]) return;
    setPlanningSplitIds((prev) => ({ ...prev, [split.id]: true }));
    try {
      const res = await fetch('/api/plan-split-progression', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ splitId: split.id, force }),
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        plan?: SplitProgressionPlan;
        planHash?: string;
      };
      if (json.plan && json.planHash) {
        upsertSplit({
          ...split,
          progression_plan: json.plan,
          progression_plan_hash: json.planHash,
        });
      }
    } catch {
      // Non-fatal
    } finally {
      setPlanningSplitIds((prev) => {
        const next = { ...prev };
        delete next[split.id];
        return next;
      });
    }
  };

  const hasDefaults = hasAnyDefaultSplits(splits);

  useEffect(() => {
    if (!confirmDefaultsStep) return;
    const id = window.setTimeout(() => setConfirmDefaultsStep(false), 4500);
    return () => window.clearTimeout(id);
  }, [confirmDefaultsStep]);

  const handleToggleDefaults = async () => {
    if (defaultsBusy || !userId) return;
    if (!confirmDefaultsStep) {
      setConfirmDefaultsStep(true);
      return;
    }

    setConfirmDefaultsStep(false);
    setDefaultsBusy(true);
    setDefaultsError(null);
    try {
      const supabase = createClient();
      const { removeDefaultSplitsForUser, seedDefaultSplitsForUser } =
        await import('@/lib/defaultPrograms');
      if (hasDefaults) {
        const { removedSplitIds } = await removeDefaultSplitsForUser(
          supabase,
          userId,
          splits
        );
        removeSplitsBatch(removedSplitIds);
        await updatePreferences({ default_splits_dismissed: true });
      } else {
        const res = await seedDefaultSplitsForUser(
          supabase,
          userId,
          splits,
          exercises
        );
        addSplitsBatch(res.splits, res.splitExercises, res.createdExercises);
        await updatePreferences({ default_splits_dismissed: false });
      }
    } catch (err) {
      setDefaultsError(
        err instanceof Error ? err.message : 'Failed to update default splits.'
      );
    } finally {
      setDefaultsBusy(false);
    }
  };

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

      {/* Searchable history of all logged sets across all dates */}
      <div className="rounded-xl bg-elevated/70 border border-line px-3 py-2.5 flex items-center justify-between gap-2 flex-wrap">
        <div className="min-w-0">
          <p className="text-[12px] font-medium text-ink">
            Logged Sets History
          </p>
          <p className="text-[11px] text-muted">
            Search, browse by date, or delete past sets
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAllLoggedOpen(true)}
          className="min-h-11 px-3.5 rounded-xl border border-line bg-surface text-ink text-[12px] font-semibold inline-flex items-center gap-1.5 hover:border-accent/50 transition-colors"
        >
          <History className="w-3.5 h-3.5 text-accent" />
          <span>View All Sets</span>
        </button>
      </div>

      {/* Quick button with double confirmation to remove or re-add default splits */}
      <div className="rounded-xl bg-elevated/70 border border-line px-3 py-2.5 flex items-center justify-between gap-2 flex-wrap">
        <div className="min-w-0">
          <p className="text-[12px] font-medium text-ink">
            Default Split Templates
          </p>
          <p className="text-[11px] text-muted">
            {hasDefaults
              ? '7 Anytime starter splits are active'
              : 'Re-add the 7 Anytime starter splits'}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {confirmDefaultsStep && (
            <button
              type="button"
              onClick={() => setConfirmDefaultsStep(false)}
              className="min-h-12 px-3 rounded-lg text-[12px] font-medium text-muted hover:text-ink"
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            disabled={defaultsBusy}
            onClick={() => void handleToggleDefaults()}
            className={`min-h-12 px-3.5 rounded-xl border text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 ${
              confirmDefaultsStep
                ? hasDefaults
                  ? 'border-danger bg-danger text-on-danger'
                  : 'border-accent bg-accent text-on-accent'
                : hasDefaults
                  ? 'border-line bg-surface text-muted hover:text-danger hover:border-danger/40'
                  : 'border-accent/40 bg-accent-soft text-accent hover:border-accent'
            }`}
          >
            {hasDefaults ? (
              <Trash2 className="w-3.5 h-3.5" />
            ) : (
              <RotateCcw className="w-3.5 h-3.5" />
            )}
            <span>
              {defaultsBusy
                ? hasDefaults
                  ? 'Removing…'
                  : 'Adding…'
                : confirmDefaultsStep
                  ? hasDefaults
                    ? 'Tap Again to Remove'
                    : 'Tap Again to Add'
                  : hasDefaults
                    ? 'Remove Default Splits'
                    : 'Add Default Splits'}
            </span>
          </button>
        </div>
      </div>

      {defaultsError && (
        <div className="rounded-xl bg-danger/10 border border-danger/35 px-3 py-2 text-[12px] text-danger">
          {defaultsError}
        </div>
      )}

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
            const activeRows = rows.filter((r) => r.is_active);
            const activeCount = activeRows.length;
            const archivedCount = rows.length - activeCount;

            const expectedHash =
              activeCount > 0
                ? computeSplitPlanHash(
                    activeRows.map((se) => ({
                      exerciseId: se.exercise_id,
                      sortOrder: se.sort_order,
                      targetSets: se.target_sets,
                      repMin: se.rep_min,
                      repMax: se.rep_max,
                      weightStepKg: Number(se.weight_step_kg) || 2.5,
                    }))
                  )
                : null;

            const isPlanning = Boolean(planningSplitIds[s.id]);
            const hasCurrentPlan = Boolean(
              expectedHash &&
                s.progression_plan &&
                s.progression_plan_hash === expectedHash
            );
            const isGeminiPlan =
              hasCurrentPlan && s.progression_plan?.source === 'gemini';
            const waveCount = hasCurrentPlan
              ? s.progression_plan?.waves.length ?? 0
              : 0;

            return (
              <div
                key={s.id}
                className="rounded-xl bg-elevated border border-line p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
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
                      {activeCount > 0 && (
                        <button
                          type="button"
                          disabled={isPlanning}
                          onClick={() => void handlePlanSplit(s, hasCurrentPlan)}
                          title={
                            s.progression_plan?.strategySummary ??
                            'Generate AI progression plan for this split'
                          }
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-medium transition-colors disabled:opacity-70 ${
                            isPlanning
                              ? 'bg-surface border-accent/40 text-accent animate-pulse'
                              : isGeminiPlan
                                ? 'bg-accent-tint border-accent/35 text-positive'
                                : hasCurrentPlan
                                  ? 'bg-surface border-line-strong text-muted hover:text-ink'
                                  : 'bg-surface border-line text-muted hover:border-accent/50 hover:text-ink'
                          }`}
                        >
                          {isPlanning ? (
                            <>
                              <RefreshCw className="w-3 h-3 animate-spin" />
                              <span>Planning…</span>
                            </>
                          ) : isGeminiPlan ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              <span>
                                AI Plan{waveCount > 0 ? ` · ${waveCount}w` : ''}
                              </span>
                            </>
                          ) : hasCurrentPlan ? (
                            <>
                              <CoachAiIcon className="w-3 h-3" />
                              <span>
                                Auto Plan{waveCount > 0 ? ` · ${waveCount}w` : ''}
                              </span>
                            </>
                          ) : (
                            <>
                              <CoachAiIcon className="w-3 h-3" />
                              <span>Plan Pending</span>
                            </>
                          )}
                        </button>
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
                      ...(activeCount > 0
                        ? [
                            {
                              id: 'replan',
                              label: isPlanning ? 'Planning…' : 'Refresh AI Plan',
                              icon: <CoachAiIcon className="w-4 h-4 text-accent" />,
                              onSelect: () => void handlePlanSplit(s, true),
                            },
                          ]
                        : []),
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
      <AllLoggedSetsModal
        isOpen={allLoggedOpen}
        onClose={() => setAllLoggedOpen(false)}
      />
    </section>
  );
}
