'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  History,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAppData, useWorkoutSession } from '@/components/providers/AppDataProvider';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { SmartEmptyState } from '@/components/ui/SmartEmptyState';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { getLookbackIsoDate } from '@/lib/schedule';
import { toLocalIsoDate } from '@/lib/workoutHelpers';

type HistoryRange = 'all' | '7d' | '30d' | '90d';

interface HistorySetRow {
  setLogId: string;
  setNumber: number;
  weightKg: number;
  reps: number;
  isEstimated: boolean;
  loggedAt: string;
}

interface HistoryExerciseGroup {
  key: string;
  exerciseId: string;
  exerciseName: string;
  primaryMuscle: string;
  sets: HistorySetRow[];
  latestAtMs: number;
}

interface HistoryDateSection {
  dateIso: string;
  displayDate: string;
  totalSets: number;
  groups: HistoryExerciseGroup[];
}

function formatDateHeading(dateIso: string): string {
  const [y, m, d] = dateIso.split('-').map((n) => Number.parseInt(n, 10));
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return dateIso;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function AllLoggedSetsModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const {
    userId,
    exercises,
    historyByExercise,
    removeSetLogs,
    queueWorkoutSyncOp,
    ensureExercisesLoaded,
    ensureExtendedHistoryLoaded,
  } = useAppData();
  const { setLoggedSlots } = useWorkoutSession();

  const [search, setSearch] = useState('');
  const [range, setRange] = useState<HistoryRange>('all');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(null);
  const [expandedDates, setExpandedDates] = useState<Record<string, boolean>>({});
  const [visibleDayCount, setVisibleDayCount] = useState(15);
  const [pendingDeleteKey, setPendingDeleteKey] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    void ensureExercisesLoaded();
    void ensureExtendedHistoryLoaded();
  }, [ensureExercisesLoaded, ensureExtendedHistoryLoaded, isOpen]);

  const exercisesById = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );

  const rangeCutoffIso = useMemo(() => {
    if (range === '7d') return getLookbackIsoDate(7);
    if (range === '30d') return getLookbackIsoDate(30);
    if (range === '90d') return getLookbackIsoDate(90);
    return null;
  }, [range]);

  const dateSections = useMemo<HistoryDateSection[]>(() => {
    const q = search.trim().toLowerCase();
    const byDate = new Map<string, Map<string, HistoryExerciseGroup>>();

    for (const [exerciseId, sessions] of Object.entries(historyByExercise)) {
      if (selectedExerciseId && exerciseId !== selectedExerciseId) continue;

      const ex = exercisesById.get(exerciseId);
      const exerciseName = ex?.name ?? 'Exercise';
      const primaryMuscle = ex?.primary_muscle ?? '';

      for (const sess of sessions) {
        for (const s of sess.sets) {
          if (!s.setLogId) continue;
          const loggedAt = s.loggedAt ?? sess.startedAt;
          const dateIso = toLocalIsoDate(loggedAt);

          if (selectedDate && dateIso !== selectedDate) continue;
          if (rangeCutoffIso && dateIso < rangeCutoffIso) continue;

          const displayDate = formatDateHeading(dateIso);
          if (q) {
            const haystack = `${exerciseName} ${primaryMuscle} ${dateIso} ${displayDate} ${s.weightKg} ${s.reps}`.toLowerCase();
            if (!haystack.includes(q)) continue;
          }

          let dayMap = byDate.get(dateIso);
          if (!dayMap) {
            dayMap = new Map();
            byDate.set(dateIso, dayMap);
          }

          let group = dayMap.get(exerciseId);
          if (!group) {
            group = {
              key: `${dateIso}:${exerciseId}`,
              exerciseId,
              exerciseName,
              primaryMuscle,
              sets: [],
              latestAtMs: 0,
            };
            dayMap.set(exerciseId, group);
          }

          const ts = new Date(loggedAt).getTime();
          if (Number.isFinite(ts) && ts > group.latestAtMs) {
            group.latestAtMs = ts;
          }

          group.sets.push({
            setLogId: s.setLogId,
            setNumber: s.setNumber,
            weightKg: Number(s.weightKg),
            reps: s.reps,
            isEstimated: s.isEstimated,
            loggedAt,
          });
        }
      }
    }

    const sections: HistoryDateSection[] = [];
    for (const [dateIso, dayMap] of byDate.entries()) {
      const groups = Array.from(dayMap.values())
        .map((g) => ({
          ...g,
          sets: [...g.sets].sort(
            (a, b) =>
              new Date(a.loggedAt).getTime() - new Date(b.loggedAt).getTime() ||
              a.setNumber - b.setNumber
          ),
        }))
        .sort((a, b) => b.latestAtMs - a.latestAtMs);

      const totalSets = groups.reduce((sum, g) => sum + g.sets.length, 0);
      sections.push({
        dateIso,
        displayDate: formatDateHeading(dateIso),
        totalSets,
        groups,
      });
    }

    return sections.sort((a, b) => b.dateIso.localeCompare(a.dateIso));
  }, [
    exercisesById,
    historyByExercise,
    rangeCutoffIso,
    search,
    selectedDate,
    selectedExerciseId,
  ]);

  const totalMatchingSets = useMemo(
    () => dateSections.reduce((sum, sec) => sum + sec.totalSets, 0),
    [dateSections]
  );

  const visibleSections = useMemo(
    () => dateSections.slice(0, visibleDayCount),
    [dateSections, visibleDayCount]
  );

  const hasActiveFilter = Boolean(search.trim() || selectedDate || selectedExerciseId);

  const isDateExpanded = (dateIso: string, idx: number): boolean => {
    if (dateIso in expandedDates) return expandedDates[dateIso];
    return hasActiveFilter || idx < 3;
  };

  const toggleDateExpanded = (dateIso: string, idx: number) => {
    const currentlyOpen = isDateExpanded(dateIso, idx);
    setExpandedDates((prev) => ({ ...prev, [dateIso]: !currentlyOpen }));
  };

  const handleDeleteSets = (setIds: string[], label: string) => {
    const cleanIds = setIds.filter(Boolean);
    if (cleanIds.length === 0) return;

    const idSet = new Set(cleanIds);
    removeSetLogs(cleanIds);
    setLoggedSlots((prev) => {
      const next: typeof prev = {};
      for (const [k, v] of Object.entries(prev)) {
        if (!idSet.has(v.setLogId)) next[k] = v;
      }
      return next;
    });

    for (const id of cleanIds) {
      queueWorkoutSyncOp({
        id: crypto.randomUUID(),
        op: 'delete_set',
        payload: { id, user_id: userId },
      });
    }

    setPendingDeleteKey(null);
    setStatusNotice(`Deleted ${label}`);
    window.setTimeout(() => setStatusNotice(null), 2600);
  };

  const selectedExerciseName = selectedExerciseId
    ? exercisesById.get(selectedExerciseId)?.name ?? 'Exercise'
    : null;

  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={() => {
        setPendingDeleteKey(null);
        onClose();
      }}
      title="All Logged Sets"
      subtitle="Search by exercise, muscle, or date · Double-verify to delete"
      icon={<History className="w-4 h-4 text-accent shrink-0" />}
      closeLabel="Close logged sets history"
      maxWidthClass="max-w-xl"
      bodyClassName="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      {/* Sticky Search & Navigation Controls */}
      <div className="p-3.5 border-b border-line space-y-2.5 shrink-0">
        <div className="relative">
          <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label="Search logged sets by exercise, muscle, or date"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setVisibleDayCount(15);
            }}
            placeholder="Search exercise, muscle, date (e.g. Dec 17)…"
            className="w-full h-11 pl-10 pr-3 rounded-xl bg-elevated border border-line text-[13px] text-ink placeholder:text-muted/70 focus:outline-none focus:border-accent"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div
            role="group"
            aria-label="History timeframe"
            className="inline-flex rounded-xl bg-elevated border border-line p-0.5 gap-0.5"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: '7d', label: '7D' },
                { id: '30d', label: '30D' },
                { id: '90d', label: '90D' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={range === opt.id}
                onClick={() => {
                  setRange(opt.id);
                  setSelectedDate('');
                  setVisibleDayCount(15);
                }}
                className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold transition-colors ${
                  range === opt.id
                    ? 'bg-surface border border-accent/40 text-accent'
                    : 'text-muted hover:text-ink border border-transparent'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[140px]">
            <Calendar className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="date"
              aria-label="Filter by specific date"
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                if (e.target.value) setRange('all');
              }}
              className="w-full h-9 pl-8 pr-2 rounded-xl bg-elevated border border-line text-[12px] text-ink tabular-nums focus:outline-none focus:border-accent"
            />
          </div>

          {(selectedDate || selectedExerciseId || search.trim()) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setSelectedDate('');
                setSelectedExerciseId(null);
                setRange('all');
              }}
              className="h-9 px-2.5 rounded-xl bg-elevated border border-line text-[11px] font-medium text-muted hover:text-ink inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] text-muted tabular-nums">
          <span>
            {totalMatchingSets} set{totalMatchingSets === 1 ? '' : 's'} across{' '}
            {dateSections.length} day{dateSections.length === 1 ? '' : 's'}
          </span>
          {selectedExerciseName && (
            <button
              type="button"
              onClick={() => setSelectedExerciseId(null)}
              className="px-2 py-0.5 rounded-full bg-accent-tint border border-accent/35 text-accent font-medium inline-flex items-center gap-1"
            >
              <span className="truncate max-w-[140px]">{selectedExerciseName}</span>
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {statusNotice && (
          <div className="rounded-lg bg-accent-tint border border-accent/35 px-3 py-1.5 text-[12px] text-accent font-medium">
            {statusNotice}
          </div>
        )}
      </div>

      {/* Chronological Date Accordion List */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
        {dateSections.length === 0 ? (
          <SmartEmptyState
            compact
            title="No logged sets found"
            hint={
              hasActiveFilter
                ? 'Try clearing your search or date filter.'
                : 'Start a workout to see your full set history here.'
            }
          />
        ) : (
          <>
            {visibleSections.map((section, idx) => {
              const expanded = isDateExpanded(section.dateIso, idx);

              return (
                <div
                  key={section.dateIso}
                  className="rounded-xl bg-elevated border border-line overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => toggleDateExpanded(section.dateIso, idx)}
                    className="w-full min-h-12 px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-surface/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-ink truncate">
                        {section.displayDate}
                      </div>
                      <div className="text-[11px] text-muted tabular-nums">
                        {section.groups.length} exercise
                        {section.groups.length === 1 ? '' : 's'} · {section.totalSets} set
                        {section.totalSets === 1 ? '' : 's'}
                      </div>
                    </div>
                    {expanded ? (
                      <ChevronUp className="w-4 h-4 text-muted shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-muted shrink-0" />
                    )}
                  </button>

                  {expanded && (
                    <div className="px-3 pb-3 pt-1.5 border-t border-line space-y-2.5">
                      {section.groups.map((group) => {
                        const groupConfirmKey = `group:${group.key}`;
                        const isConfirmingGroup = pendingDeleteKey === groupConfirmKey;

                        return (
                          <div
                            key={group.key}
                            className="rounded-xl bg-surface border border-line p-2.5 space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedExerciseId((prev) =>
                                    prev === group.exerciseId ? null : group.exerciseId
                                  )
                                }
                                title="Filter by this exercise"
                                className="min-w-0 text-left group"
                              >
                                <div className="text-[13px] font-semibold text-ink group-hover:text-accent transition-colors truncate">
                                  {group.exerciseName}
                                </div>
                                {group.primaryMuscle && (
                                  <div className="text-[11px] text-muted">
                                    {group.primaryMuscle} · {group.sets.length} set
                                    {group.sets.length === 1 ? '' : 's'}
                                  </div>
                                )}
                              </button>

                              {!isConfirmingGroup && (
                                <button
                                  type="button"
                                  onClick={() => setPendingDeleteKey(groupConfirmKey)}
                                  className="min-h-9 px-2.5 rounded-lg bg-danger/10 border border-danger/35 text-danger text-[11px] font-medium shrink-0"
                                >
                                  Delete All
                                </button>
                              )}
                            </div>

                            {isConfirmingGroup && (
                              <div className="flex items-center justify-between gap-2 rounded-lg bg-danger/10 border border-danger/35 px-2.5 py-2">
                                <span className="text-[11px] text-danger font-medium">
                                  Delete all {group.sets.length} sets?
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => setPendingDeleteKey(null)}
                                    className="min-h-8 px-2 rounded-lg text-[11px] font-medium text-muted hover:text-ink"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleDeleteSets(
                                        group.sets.map((s) => s.setLogId),
                                        `${group.exerciseName} (${section.dateIso})`
                                      )
                                    }
                                    className="min-h-8 px-2.5 rounded-lg bg-danger text-on-danger text-[11px] font-semibold"
                                  >
                                    Confirm Delete
                                  </button>
                                </div>
                              </div>
                            )}

                            <div className="space-y-1">
                              {group.sets.map((s) => {
                                const setConfirmKey = `set:${s.setLogId}`;
                                const isConfirmingSet = pendingDeleteKey === setConfirmKey;

                                return (
                                  <div key={s.setLogId} className="space-y-1">
                                    <div className="flex items-center justify-between gap-2 rounded-lg bg-elevated/60 border border-line pl-2.5 pr-1 py-0.5">
                                      <div className="text-[12px] text-ink flex items-center gap-2 tabular-nums">
                                        <span className="text-muted">Set {s.setNumber}</span>
                                        <UnitDisplay
                                          type="mass"
                                          value={s.weightKg}
                                          className="text-[12px]"
                                        />
                                        <span className="text-muted">×</span>
                                        <span className="text-positive font-semibold">
                                          {s.reps} reps
                                        </span>
                                        {s.isEstimated && (
                                          <span className="px-1.5 py-0.5 rounded bg-surface border border-line text-muted text-[10px]">
                                            Est.
                                          </span>
                                        )}
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPendingDeleteKey(
                                            isConfirmingSet ? null : setConfirmKey
                                          )
                                        }
                                        aria-label={`Delete ${group.exerciseName} Set ${s.setNumber}`}
                                        className="w-9 h-9 rounded-lg flex items-center justify-center text-muted hover:text-danger"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>

                                    {isConfirmingSet && (
                                      <div className="flex items-center justify-between gap-2 rounded-lg bg-danger/10 border border-danger/35 px-2.5 py-1.5">
                                        <span className="text-[11px] text-danger">
                                          Confirm delete Set {s.setNumber}?
                                        </span>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() => setPendingDeleteKey(null)}
                                            className="min-h-8 px-2 rounded-lg text-[11px] font-medium text-muted hover:text-ink"
                                          >
                                            Cancel
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleDeleteSets(
                                                [s.setLogId],
                                                `${group.exerciseName} Set ${s.setNumber}`
                                              )
                                            }
                                            className="min-h-8 px-2.5 rounded-lg bg-danger text-on-danger text-[11px] font-semibold"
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
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {dateSections.length > visibleDayCount && (
              <button
                type="button"
                onClick={() => setVisibleDayCount((n) => n + 15)}
                className="w-full h-11 rounded-xl bg-elevated border border-line-strong text-[12px] font-semibold text-ink hover:border-accent/50 transition-colors"
              >
                Show more days ({dateSections.length - visibleDayCount} remaining)
              </button>
            )}
          </>
        )}
      </div>
    </ModalSheet>
  );
}
