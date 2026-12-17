'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  BarChart3,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Flame,
  Search,
  Settings,
  TrendingUp,
} from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { AppShell } from '@/components/shell/AppShell';
import { ExerciseLibraryModal } from '@/components/workout/ExerciseLibraryModal';
import { kmhToMph } from '@/lib/cardio';
import { displayEnergyFromKcal } from '@/lib/macroHelpers';
import { getResolvedMacroTargets } from '@/lib/nutrition';
import {
  buildCardioTrends,
  buildConsistencyGrid,
  buildNutritionStrengthWeekly,
  buildStrengthSeries,
  buildWeeklyMuscleSets,
  type ProgressTimeframe,
} from '@/lib/progressAnalytics';
import {
  PROGRESS_LAYOUT_EVENT,
  readProgressLayout,
  writeProgressLayout,
  type ProgressChartId,
  type ProgressLayoutPreferences,
} from '@/lib/progressLayout';
import { getTodayIsoDate } from '@/lib/schedule';
import { createClient } from '@/lib/supabase/client';
import { kgToLbs } from '@/lib/units';
import type { CardioLog } from '@/types/database';

const TIMEFRAMES: ProgressTimeframe[] = ['4W', '12W', '6M', 'All'];

function formatShortDate(iso: string): string {
  const [, m, d] = iso.split('-').map((n) => Number.parseInt(n, 10));
  if (!Number.isFinite(m) || !Number.isFinite(d)) return iso;
  return `${m}/${d}`;
}

export function ProgressView() {
  const {
    userId,
    exercises,
    historyByExercise,
    nutritionLogs,
    ensureExercisesLoaded,
    ensureExtendedHistoryLoaded,
  } = useAppData();
  const { preferences } = usePreferences();
  const todayIso = getTodayIsoDate();

  const massUnit = preferences.primary_mass_unit;
  const energyUnit = preferences.primary_energy_unit;
  const useImperial = massUnit === 'lbs';

  const [timeframe, setTimeframe] = useState<ProgressTimeframe>('12W');
  const [correlationMetric, setCorrelationMetric] = useState<'energy' | 'protein'>('energy');
  const [exerciseSearchOpen, setExerciseSearchOpen] = useState(false);
  const [cardioLogs, setCardioLogs] = useState<CardioLog[]>([]);

  const [layout, setLayout] = useState<ProgressLayoutPreferences>(() =>
    readProgressLayout(userId)
  );
  const [layoutUserId, setLayoutUserId] = useState(userId);
  if (userId !== layoutUserId) {
    setLayoutUserId(userId);
    setLayout(readProgressLayout(userId));
  }

  useEffect(() => {
    const handleSync = () => setLayout(readProgressLayout(userId));
    window.addEventListener(PROGRESS_LAYOUT_EVENT, handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener(PROGRESS_LAYOUT_EVENT, handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, [userId]);

  const toggleChart = (chartId: ProgressChartId) => {
    const next: ProgressLayoutPreferences = {
      ...layout,
      expanded: {
        ...layout.expanded,
        [chartId]: !layout.expanded[chartId],
      },
    };
    setLayout(writeProgressLayout(userId, next));
  };

  const toggleConsistency = () => {
    const next: ProgressLayoutPreferences = {
      ...layout,
      consistencyExpanded: !layout.consistencyExpanded,
    };
    setLayout(writeProgressLayout(userId, next));
  };

  useEffect(() => {
    void ensureExtendedHistoryLoaded();
  }, [ensureExtendedHistoryLoaded]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const loadCardio = async () => {
      try {
        const supabase = createClient();
        const { data, error } = await supabase
          .from('cardio_logs')
          .select('*')
          .eq('user_id', userId)
          .order('logged_at', { ascending: false })
          .limit(180);
        if (!cancelled && !error && data) {
          setCardioLogs(data as CardioLog[]);
        }
      } catch {
        // non-fatal
      }
    };
    void loadCardio();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const sortedExercisesForPicker = useMemo(() => {
    return [...exercises].sort((a, b) => {
      const aCount = historyByExercise[a.id]?.length ?? 0;
      const bCount = historyByExercise[b.id]?.length ?? 0;
      if (bCount !== aCount) return bCount - aCount;
      return a.name.localeCompare(b.name);
    });
  }, [exercises, historyByExercise]);

  const sessionBadgeByExerciseId = useMemo(() => {
    const map = new Map<string, string>();
    for (const [exId, sessions] of Object.entries(historyByExercise)) {
      if (sessions.length > 0) {
        map.set(exId, `${sessions.length} ${sessions.length === 1 ? 'session' : 'sessions'}`);
      }
    }
    return map;
  }, [historyByExercise]);

  const [selectedExerciseId, setSelectedExerciseId] = useState<string>('');
  const effectiveExerciseId = useMemo(() => {
    if (
      selectedExerciseId &&
      sortedExercisesForPicker.some((e) => e.id === selectedExerciseId)
    ) {
      return selectedExerciseId;
    }
    return sortedExercisesForPicker[0]?.id ?? '';
  }, [sortedExercisesForPicker, selectedExerciseId]);

  const selectedExercise = useMemo(
    () => sortedExercisesForPicker.find((e) => e.id === effectiveExerciseId) ?? null,
    [effectiveExerciseId, sortedExercisesForPicker]
  );

  const strengthSeries = useMemo(() => {
    if (!effectiveExerciseId) return [];
    return buildStrengthSeries(
      historyByExercise[effectiveExerciseId] ?? [],
      timeframe,
      todayIso
    );
  }, [effectiveExerciseId, historyByExercise, timeframe, todayIso]);

  const weeklyCorrelation = useMemo(
    () =>
      buildNutritionStrengthWeekly({
        historyByExercise,
        nutritionLogs,
        timeframe,
        todayIso,
      }),
    [historyByExercise, nutritionLogs, timeframe, todayIso]
  );

  const weeklyMuscleSets = useMemo(
    () =>
      buildWeeklyMuscleSets({
        historyByExercise,
        exercises,
        todayIso,
      }),
    [exercises, historyByExercise, todayIso]
  );

  const cardioTrends = useMemo(
    () =>
      buildCardioTrends({
        cardioLogs,
        timeframe,
        todayIso,
      }),
    [cardioLogs, timeframe, todayIso]
  );

  const resolvedTargets = useMemo(
    () => getResolvedMacroTargets(preferences, todayIso),
    [preferences, todayIso]
  );

  const consistencyDays = useMemo(
    () =>
      buildConsistencyGrid({
        historyByExercise,
        cardioLogs,
        nutritionLogs,
        targetKcal: resolvedTargets.energy_kcal,
        targetProteinG: resolvedTargets.protein_g,
        todayIso,
      }),
    [
      cardioLogs,
      historyByExercise,
      nutritionLogs,
      resolvedTargets.energy_kcal,
      resolvedTargets.protein_g,
      todayIso,
    ]
  );

  const formatMass = (kg: number) => {
    const val = massUnit === 'lbs' ? kgToLbs(kg) : kg;
    return `${Math.round(val * 10) / 10} ${massUnit}`;
  };

  const formatMassTick = (kg: number) => {
    const val = massUnit === 'lbs' ? kgToLbs(kg) : kg;
    return `${Math.round(val)}`;
  };

  const formatCompactMetric = (val: number, kind: 'energy' | 'protein') => {
    if (kind === 'protein') return `${Math.round(val)}g`;
    const disp = displayEnergyFromKcal(val, energyUnit);
    if (disp >= 1000) {
      return `${(disp / 1000).toFixed(1).replace(/\.0$/, '')}k`;
    }
    return `${Math.round(disp)}`;
  };

  /* ---------------------------------------------------------------- */
  /* Chart 1 Geometry: Strength Progression (e1RM + Top Weight)       */
  /* ---------------------------------------------------------------- */
  const strengthSvg = useMemo(() => {
    if (strengthSeries.length < 2) return null;
    const w = 340;
    const h = 168;
    const padL = 44;
    const padR = 12;
    const padT = 16;
    const padB = 26;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const vals = strengthSeries.flatMap((p) => [p.e1rmKg, p.topWeightKg]);
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const span = Math.max(5, rawMax - rawMin);
    const minY = Math.max(0, rawMin - span * 0.14);
    const maxY = rawMax + span * 0.14;
    const midY = (minY + maxY) / 2;

    const xAt = (i: number) =>
      padL + (i / (strengthSeries.length - 1)) * plotW;
    const yAt = (v: number) =>
      padT + plotH - ((v - minY) / Math.max(1, maxY - minY)) * plotH;

    const e1rmPath = strengthSeries
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(p.e1rmKg).toFixed(1)}`)
      .join(' ');
    const weightPath = strengthSeries
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(p.topWeightKg).toFixed(1)}`)
      .join(' ');

    const firstX = xAt(0);
    const lastX = xAt(strengthSeries.length - 1);
    const baselineY = padT + plotH;
    const areaPath = `${e1rmPath} L ${lastX.toFixed(1)} ${baselineY.toFixed(1)} L ${firstX.toFixed(1)} ${baselineY.toFixed(1)} Z`;

    const yTicks = [
      { val: maxY, y: yAt(maxY) },
      { val: midY, y: yAt(midY) },
      { val: minY, y: yAt(minY) },
    ];

    const points = strengthSeries.map((p, i) => ({
      ...p,
      x: xAt(i),
      yE1rm: yAt(p.e1rmKg),
      yWeight: yAt(p.topWeightKg),
    }));

    const midIdx =
      strengthSeries.length >= 4 ? Math.floor((strengthSeries.length - 1) / 2) : null;

    return {
      w,
      h,
      padL,
      padR,
      padT,
      padB,
      plotH,
      e1rmPath,
      weightPath,
      areaPath,
      yTicks,
      points,
      midIdx,
    };
  }, [strengthSeries]);

  const latestStrength = strengthSeries[strengthSeries.length - 1] ?? null;
  const firstStrength = strengthSeries[0] ?? null;
  const e1rmDeltaKg =
    latestStrength && firstStrength && strengthSeries.length > 1
      ? Math.round((latestStrength.e1rmKg - firstStrength.e1rmKg) * 10) / 10
      : null;

  /* ---------------------------------------------------------------- */
  /* Chart 2 Geometry: Nutrition vs Strength Correlation              */
  /* ---------------------------------------------------------------- */
  const correlationSvg = useMemo(() => {
    if (weeklyCorrelation.length < 2) return null;
    const w = 340;
    const h = 168;
    const padL = 42;
    const padR = 30;
    const padT = 16;
    const padB = 26;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const barVals = weeklyCorrelation.map((wk) =>
      correlationMetric === 'energy' ? wk.avgKcal : wk.avgProteinG
    );
    const maxBar = Math.max(1, ...barVals) * 1.15;

    const strengthVals = weeklyCorrelation
      .map((wk) => wk.strengthIndex)
      .filter((v): v is number => v !== null);
    const hasStrengthSeries = strengthVals.length >= 2;
    const minStr = strengthVals.length ? Math.min(96, ...strengthVals) - 2 : 95;
    const maxStr = strengthVals.length ? Math.max(104, ...strengthVals) + 2 : 105;

    const slotW = plotW / weeklyCorrelation.length;
    const barW = Math.max(8, Math.min(22, slotW * 0.54));

    const items = weeklyCorrelation.map((wk, i) => {
      const cx = padL + slotW * i + slotW / 2;
      const barVal = correlationMetric === 'energy' ? wk.avgKcal : wk.avgProteinG;
      const barH = (barVal / maxBar) * plotH;
      const yStr =
        wk.strengthIndex !== null
          ? padT +
            plotH -
            ((wk.strengthIndex - minStr) / Math.max(1, maxStr - minStr)) * plotH
          : null;
      return { ...wk, cx, barX: cx - barW / 2, barY: padT + plotH - barH, barH, barW, yStr };
    });

    const strengthPoints = items.filter((it) => it.yStr !== null);
    const strengthPath =
      strengthPoints.length >= 2
        ? strengthPoints
            .map((it, idx) => `${idx === 0 ? 'M' : 'L'} ${it.cx.toFixed(1)} ${it.yStr!.toFixed(1)}`)
            .join(' ')
        : '';

    const leftTicks = [
      { val: maxBar, y: padT },
      { val: maxBar / 2, y: padT + plotH / 2 },
      { val: 0, y: padT + plotH },
    ];

    const rightTicks = hasStrengthSeries
      ? [
          { val: Math.round(maxStr), y: padT },
          { val: Math.round((minStr + maxStr) / 2), y: padT + plotH / 2 },
          { val: Math.round(minStr), y: padT + plotH },
        ]
      : [];

    const midIdx =
      weeklyCorrelation.length >= 4
        ? Math.floor((weeklyCorrelation.length - 1) / 2)
        : null;

    return {
      w,
      h,
      padL,
      padR,
      padT,
      padB,
      plotH,
      items,
      strengthPath,
      leftTicks,
      rightTicks,
      midIdx,
    };
  }, [correlationMetric, weeklyCorrelation]);

  const maxMuscleSets = Math.max(1, ...weeklyMuscleSets.map((m) => m.sets));
  const totalWeeklySets = weeklyMuscleSets.reduce((sum, m) => sum + m.sets, 0);
  const activeConsistencyDays = consistencyDays.filter(
    (d) => d.hasWorkout || d.hasCardio || d.hitMacros
  ).length;

  const renderChartSection = (chartId: ProgressChartId) => {
    const isExpanded = Boolean(layout.expanded[chartId]);

    if (chartId === 'strength') {
      return (
        <section
          key="strength"
          className="rounded-2xl bg-surface border border-line overflow-hidden"
        >
          <button
            type="button"
            aria-expanded={isExpanded}
            onClick={() => toggleChart('strength')}
            className="w-full h-12 px-4 flex items-center justify-between gap-2 text-left hover:bg-control/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <TrendingUp className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
              <span className="text-[14px] font-semibold text-ink truncate">
                Strength Progression
              </span>
            </span>
            <span className="inline-flex items-center gap-2 text-[12px] text-muted shrink-0 tabular-nums">
              {e1rmDeltaKg !== null ? (
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                    e1rmDeltaKg >= 0
                      ? 'bg-accent-tint border-accent/30 text-accent'
                      : 'bg-control border-line text-muted'
                  }`}
                >
                  {e1rmDeltaKg >= 0 ? '+' : ''}
                  {formatMass(e1rmDeltaKg)}
                </span>
              ) : selectedExercise ? (
                <span className="truncate max-w-[110px]">{selectedExercise.name}</span>
              ) : null}
              {isExpanded ? (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              )}
            </span>
          </button>

          {isExpanded && (
            <div className="px-4 pb-4 pt-3 border-t border-line space-y-3">
              {/* Searchable exercise selector button (opens library-style searchable modal) */}
              <button
                type="button"
                data-testid="strength-exercise-search-btn"
                onClick={() => {
                  void ensureExercisesLoaded();
                  setExerciseSearchOpen(true);
                }}
                className="w-full min-h-11 rounded-xl border border-line bg-control px-3 py-2 flex items-center justify-between gap-2 text-left hover:border-accent/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Search className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-ink truncate">
                      {selectedExercise ? selectedExercise.name : 'Search exercises…'}
                    </span>
                    {selectedExercise && (
                      <span className="block text-[11px] text-muted truncate">
                        {selectedExercise.primary_muscle} · {selectedExercise.equipment}
                      </span>
                    )}
                  </span>
                </span>
                <span className="text-[11px] font-semibold text-accent shrink-0">
                  Search
                </span>
              </button>

              {latestStrength ? (
                <>
                  <div className="grid grid-cols-2 gap-3 pt-1 border-t border-line tabular-nums">
                    <div className="pt-2">
                      <div className="text-[11px] font-medium text-muted">
                        Latest Epley e1RM
                      </div>
                      <div className="text-[17px] font-semibold text-ink mt-0.5">
                        {formatMass(latestStrength.e1rmKg)}
                      </div>
                    </div>
                    <div className="pt-2">
                      <div className="text-[11px] font-medium text-muted">
                        Top Working Set
                      </div>
                      <div className="text-[17px] font-semibold text-ink mt-0.5">
                        {formatMass(latestStrength.topWeightKg)} × {latestStrength.bestRepsAtTop}
                      </div>
                    </div>
                  </div>

                  {strengthSeries.length < 2 ? (
                    <div
                      data-testid="strength-baseline-state"
                      className="rounded-xl bg-control border border-line px-3.5 py-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <span className="font-medium text-ink">
                          Baseline recorded
                        </span>
                        <span className="text-muted tabular-nums">
                          {formatShortDate(latestStrength.dateIso)}
                        </span>
                      </div>
                      <p className="text-[12px] text-muted tabular-nums">
                        {formatMass(latestStrength.topWeightKg)} × {latestStrength.bestRepsAtTop} ·{' '}
                        e1RM {formatMass(latestStrength.e1rmKg)}
                      </p>
                      <p className="text-[12px] text-muted">
                        Log 1 more session to plot trend line
                      </p>
                    </div>
                  ) : strengthSvg ? (
                    <div className="space-y-2 pt-1">
                      <svg
                        viewBox={`0 0 ${strengthSvg.w} ${strengthSvg.h}`}
                        className="w-full h-[168px] overflow-visible"
                        role="img"
                        aria-label="Strength progression chart"
                      >
                        <defs>
                          <linearGradient id="e1rmAreaGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="var(--accent-cyan)" stopOpacity="0.16" />
                            <stop offset="100%" stopColor="var(--accent-cyan)" stopOpacity="0" />
                          </linearGradient>
                        </defs>

                        {strengthSvg.yTicks.map((tick, idx) => (
                          <g key={idx}>
                            <line
                              x1={strengthSvg.padL}
                              x2={strengthSvg.w - strengthSvg.padR}
                              y1={tick.y}
                              y2={tick.y}
                              stroke="var(--border-subtle)"
                              strokeWidth="1"
                              strokeDasharray={idx === 2 ? undefined : '3 3'}
                            />
                            <text
                              x={strengthSvg.padL - 8}
                              y={tick.y + 3.5}
                              textAnchor="end"
                              fontSize="10"
                              fill="var(--text-muted)"
                              style={{ fontVariantNumeric: 'tabular-nums' }}
                            >
                              {formatMassTick(tick.val)}
                              {idx === 0 ? ` ${massUnit}` : ''}
                            </text>
                          </g>
                        ))}

                        <path d={strengthSvg.areaPath} fill="url(#e1rmAreaGrad)" />

                        <path
                          d={strengthSvg.weightPath}
                          fill="none"
                          stroke="var(--tone-slate)"
                          strokeWidth="1.75"
                          strokeDasharray="4 3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />

                        <path
                          d={strengthSvg.e1rmPath}
                          fill="none"
                          stroke="var(--accent-cyan)"
                          strokeWidth="2.25"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />

                        {strengthSvg.points.map((pt) => (
                          <g key={pt.workoutLogId}>
                            <circle
                              cx={pt.x}
                              cy={pt.yWeight}
                              r={2.5}
                              fill="var(--tone-slate)"
                            />
                            {pt.marker === 'load_up' ? (
                              <circle
                                cx={pt.x}
                                cy={pt.yE1rm}
                                r={4.5}
                                fill="var(--accent-cyan)"
                                stroke="var(--bg-surface)"
                                strokeWidth="1.5"
                              />
                            ) : pt.marker === 'plateau' ? (
                              <rect
                                x={pt.x - 3.5}
                                y={pt.yE1rm - 3.5}
                                width={7}
                                height={7}
                                rx={1.5}
                                fill="var(--tone-ochre)"
                                stroke="var(--bg-surface)"
                                strokeWidth="1.25"
                              />
                            ) : (
                              <circle
                                cx={pt.x}
                                cy={pt.yE1rm}
                                r={3}
                                fill="var(--accent-cyan)"
                              />
                            )}
                          </g>
                        ))}

                        <text
                          x={strengthSvg.padL}
                          y={strengthSvg.h - 4}
                          fontSize="10"
                          fill="var(--text-muted)"
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {formatShortDate(strengthSeries[0].dateIso)}
                        </text>
                        {strengthSvg.midIdx !== null && (
                          <text
                            x={strengthSvg.points[strengthSvg.midIdx].x}
                            y={strengthSvg.h - 4}
                            textAnchor="middle"
                            fontSize="10"
                            fill="var(--text-muted)"
                            style={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            {formatShortDate(strengthSeries[strengthSvg.midIdx].dateIso)}
                          </text>
                        )}
                        <text
                          x={strengthSvg.w - strengthSvg.padR}
                          y={strengthSvg.h - 4}
                          textAnchor="end"
                          fontSize="10"
                          fill="var(--text-muted)"
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {formatShortDate(
                            strengthSeries[strengthSeries.length - 1].dateIso
                          )}
                        </text>
                      </svg>

                      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-muted pt-1 border-t border-line">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-0.5 bg-accent inline-block rounded" />
                          e1RM
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-0.5 bg-[var(--tone-slate)] inline-block rounded" />
                          Top weight
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-accent inline-block" />
                          Load jump
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-[2px] bg-[var(--tone-ochre)] inline-block" />
                          Plateau
                        </span>
                      </div>
                    </div>
                  ) : null}
                </>
              ) : (
                <p className="text-[12px] text-muted py-3">
                  Log working sets for this exercise to see e1RM and load trends.
                </p>
              )}
            </div>
          )}
        </section>
      );
    }

    if (chartId === 'correlation') {
      const latestCorr = weeklyCorrelation[weeklyCorrelation.length - 1] ?? null;

      return (
        <section
          key="correlation"
          className="rounded-2xl bg-surface border border-line overflow-hidden"
        >
          <button
            type="button"
            aria-expanded={isExpanded}
            onClick={() => toggleChart('correlation')}
            className="w-full h-12 px-4 flex items-center justify-between gap-2 text-left hover:bg-control/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <Flame className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
              <span className="text-[14px] font-semibold text-ink truncate">
                Nutrition vs Strength
              </span>
            </span>
            <span className="inline-flex items-center gap-2 text-[12px] text-muted shrink-0 tabular-nums">
              {latestCorr?.strengthIndex !== null && latestCorr?.strengthIndex !== undefined && (
                <span>Idx {latestCorr.strengthIndex}</span>
              )}
              {isExpanded ? (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              )}
            </span>
          </button>

          {isExpanded && (
            <div className="px-4 pb-4 pt-3 border-t border-line space-y-3">
              <div className="flex items-center justify-end">
                <div
                  role="group"
                  aria-label="Correlation metric"
                  className="inline-flex h-8 items-center gap-0.5 p-0.5 rounded-lg bg-control border border-line"
                >
                  {(['energy', 'protein'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={correlationMetric === m}
                      onClick={() => setCorrelationMetric(m)}
                      className={`h-full px-2.5 rounded-md text-[11px] transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                        correlationMetric === m
                          ? 'bg-surface border border-accent/40 text-accent font-semibold'
                          : 'border border-transparent text-muted font-medium hover:text-ink'
                      }`}
                    >
                      {m === 'energy' ? energyUnit : 'Protein'}
                    </button>
                  ))}
                </div>
              </div>

              {weeklyCorrelation.length === 0 ? (
                <p className="text-[12px] text-muted py-3">
                  Log workouts and daily nutrition to compare intake against strength trends.
                </p>
              ) : weeklyCorrelation.length < 2 ? (
                (() => {
                  const onlyWeek = weeklyCorrelation[0];
                  return (
                    <div
                      data-testid="correlation-baseline-state"
                      className="rounded-xl bg-control border border-line px-3.5 py-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <span className="font-medium text-ink">
                          Baseline week
                        </span>
                        <span className="text-muted tabular-nums">
                          Wk {onlyWeek.label}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 tabular-nums">
                        <div>
                          <div className="text-[11px] text-muted">
                            Avg {correlationMetric === 'energy' ? energyUnit : 'protein'}/day
                          </div>
                          <div className="text-[14px] font-semibold text-ink mt-0.5">
                            {correlationMetric === 'energy'
                              ? onlyWeek.avgKcal > 0
                                ? `${displayEnergyFromKcal(onlyWeek.avgKcal, energyUnit)} ${energyUnit}`
                                : 'No fuel logs'
                              : onlyWeek.avgProteinG > 0
                                ? `${onlyWeek.avgProteinG}g`
                                : 'No fuel logs'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-muted">
                            Strength index
                          </div>
                          <div className="text-[14px] font-semibold text-ink mt-0.5">
                            {onlyWeek.strengthIndex !== null ? onlyWeek.strengthIndex : '—'}
                            {onlyWeek.workoutSessions > 0 && (
                              <span className="text-[11px] font-normal text-muted ml-1.5">
                                ({onlyWeek.workoutSessions}{' '}
                                {onlyWeek.workoutSessions === 1 ? 'session' : 'sessions'})
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <p className="text-[12px] text-muted">
                        Log 1 more session to plot trend line
                      </p>
                    </div>
                  );
                })()
              ) : correlationSvg ? (
                <div className="space-y-2">
                  <svg
                    viewBox={`0 0 ${correlationSvg.w} ${correlationSvg.h}`}
                    className="w-full h-[168px] overflow-visible"
                    role="img"
                    aria-label="Weekly nutrition and strength correlation chart"
                  >
                    {correlationSvg.leftTicks.map((tick, idx) => (
                      <g key={idx}>
                        <line
                          x1={correlationSvg.padL}
                          x2={correlationSvg.w - correlationSvg.padR}
                          y1={tick.y}
                          y2={tick.y}
                          stroke="var(--border-subtle)"
                          strokeWidth="1"
                          strokeDasharray={idx === 2 ? undefined : '3 3'}
                        />
                        <text
                          x={correlationSvg.padL - 8}
                          y={tick.y + 3.5}
                          textAnchor="end"
                          fontSize="10"
                          fill="var(--text-muted)"
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {tick.val === 0
                            ? '0'
                            : formatCompactMetric(tick.val, correlationMetric)}
                        </text>
                      </g>
                    ))}

                    {correlationSvg.rightTicks.map((tick, idx) => (
                      <text
                        key={`r-${idx}`}
                        x={correlationSvg.w - correlationSvg.padR + 6}
                        y={tick.y + 3.5}
                        textAnchor="start"
                        fontSize="10"
                        fill="var(--text-muted)"
                        style={{ fontVariantNumeric: 'tabular-nums' }}
                      >
                        {tick.val}
                      </text>
                    ))}

                    {correlationSvg.items.map((it) => (
                      <g key={it.weekStartIso}>
                        {it.barH > 0 && (
                          <rect
                            x={it.barX}
                            y={it.barY}
                            width={it.barW}
                            height={it.barH}
                            rx={3}
                            fill={
                              correlationMetric === 'energy'
                                ? 'var(--tone-sage)'
                                : 'var(--tone-slate)'
                            }
                            opacity={0.42}
                          />
                        )}
                      </g>
                    ))}

                    {correlationSvg.strengthPath && (
                      <path
                        d={correlationSvg.strengthPath}
                        fill="none"
                        stroke="var(--accent-cyan)"
                        strokeWidth="2.25"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}

                    {correlationSvg.items.map((it) =>
                      it.yStr !== null ? (
                        <circle
                          key={`pt-${it.weekStartIso}`}
                          cx={it.cx}
                          cy={it.yStr}
                          r={3.25}
                          fill="var(--accent-cyan)"
                          stroke="var(--bg-surface)"
                          strokeWidth="1.25"
                        />
                      ) : null
                    )}

                    <text
                      x={correlationSvg.padL}
                      y={correlationSvg.h - 4}
                      fontSize="10"
                      fill="var(--text-muted)"
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      Wk {weeklyCorrelation[0].label}
                    </text>
                    {correlationSvg.midIdx !== null && (
                      <text
                        x={correlationSvg.items[correlationSvg.midIdx].cx}
                        y={correlationSvg.h - 4}
                        textAnchor="middle"
                        fontSize="10"
                        fill="var(--text-muted)"
                        style={{ fontVariantNumeric: 'tabular-nums' }}
                      >
                        Wk {weeklyCorrelation[correlationSvg.midIdx].label}
                      </text>
                    )}
                    <text
                      x={correlationSvg.w - correlationSvg.padR}
                      y={correlationSvg.h - 4}
                      textAnchor="end"
                      fontSize="10"
                      fill="var(--text-muted)"
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      Wk {weeklyCorrelation[weeklyCorrelation.length - 1].label}
                    </text>
                  </svg>

                  {latestCorr && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line text-[11px] text-muted tabular-nums">
                      <span>
                        Latest wk:{' '}
                        <strong className="text-ink font-semibold">
                          {latestCorr.avgKcal > 0
                            ? `${displayEnergyFromKcal(latestCorr.avgKcal, energyUnit)} ${energyUnit}/d`
                            : 'No fuel logs'}
                        </strong>
                        {latestCorr.avgProteinG > 0 ? ` · ${latestCorr.avgProteinG}g P` : ''}
                      </span>
                      <span>
                        Strength index:{' '}
                        <strong className="text-ink font-semibold">
                          {latestCorr.strengthIndex !== null ? latestCorr.strengthIndex : '—'}
                        </strong>
                      </span>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          )}
        </section>
      );
    }

    if (chartId === 'volume') {
      return (
        <section
          key="volume"
          className="rounded-2xl bg-surface border border-line overflow-hidden"
        >
          <button
            type="button"
            aria-expanded={isExpanded}
            onClick={() => toggleChart('volume')}
            className="w-full h-12 px-4 flex items-center justify-between gap-2 text-left hover:bg-control/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <BarChart3 className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
              <span className="text-[14px] font-semibold text-ink truncate">
                Weekly Hard Sets
              </span>
            </span>
            <span className="inline-flex items-center gap-2 text-[12px] text-muted shrink-0 tabular-nums">
              <span>{totalWeeklySets} sets</span>
              {isExpanded ? (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              )}
            </span>
          </button>

          {isExpanded && (
            <div className="px-4 pb-4 pt-3 border-t border-line space-y-2.5">
              {weeklyMuscleSets.length > 0 ? (
                weeklyMuscleSets.map((item) => {
                  const pct = Math.max(8, Math.round((item.sets / maxMuscleSets) * 100));
                  return (
                    <div key={item.muscle} className="space-y-1">
                      <div className="flex items-center justify-between text-[12px] tabular-nums">
                        <span className="font-medium text-ink">{item.muscle}</span>
                        <span className="text-muted font-semibold">{item.sets}</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-control overflow-hidden">
                        <div
                          className="h-full rounded-full bg-accent transition-[width] duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="text-[12px] text-muted py-2">
                  No working sets logged yet this week.
                </p>
              )}
            </div>
          )}
        </section>
      );
    }

    // Cardio Trends
    return (
      <section
        key="cardio"
        className="rounded-2xl bg-surface border border-line overflow-hidden"
      >
        <button
          type="button"
          aria-expanded={isExpanded}
          onClick={() => toggleChart('cardio')}
          className="w-full h-12 px-4 flex items-center justify-between text-left hover:bg-control/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
        >
          <span className="inline-flex items-center gap-2">
            <Activity className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
            <span className="text-[14px] font-semibold text-ink">
              Cardio Trends
            </span>
          </span>
          <span className="inline-flex items-center gap-2 text-[12px] text-muted tabular-nums">
            <span>{cardioTrends.totalMinutes} min</span>
            {isExpanded ? (
              <ChevronUp className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            )}
          </span>
        </button>

        {isExpanded && (
          <div className="px-4 pb-4 pt-3 border-t border-line space-y-3">
            <div className="grid grid-cols-2 gap-3 tabular-nums">
              <div>
                <div className="text-[11px] font-medium text-muted">
                  Total Duration ({timeframe})
                </div>
                <div className="text-[16px] font-semibold text-ink mt-0.5">
                  {cardioTrends.totalMinutes} min
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-muted">
                  Active Energy
                </div>
                <div className="text-[16px] font-semibold text-ink mt-0.5">
                  {displayEnergyFromKcal(cardioTrends.totalKcal, energyUnit)} {energyUnit}
                </div>
              </div>
            </div>

            {cardioTrends.weekly.length === 0 ? (
              <p className="text-[12px] text-muted py-1">
                No cardio sessions logged in this timeframe.
              </p>
            ) : cardioTrends.weekly.length < 2 ? (
              <div className="rounded-xl bg-control border border-line px-3.5 py-2.5 space-y-1">
                <div className="flex items-center justify-between text-[12px] tabular-nums">
                  <span className="font-medium text-ink">
                    Wk {cardioTrends.weekly[0].label}
                  </span>
                  <span className="font-semibold text-ink">
                    {cardioTrends.weekly[0].minutes} min
                  </span>
                </div>
                <p className="text-[12px] text-muted">
                  Log 1 more session to plot trend line
                </p>
              </div>
            ) : (
              <div className="space-y-1.5 pt-2 border-t border-line">
                <div className="flex items-center justify-between text-[11px] font-medium text-muted tabular-nums">
                  <span>Weekly minutes</span>
                  <span>
                    Peak {Math.max(...cardioTrends.weekly.map((w) => w.minutes))} min
                  </span>
                </div>
                <div className="flex items-end gap-1.5 h-24 pt-2">
                  {(() => {
                    const maxMin = Math.max(
                      1,
                      ...cardioTrends.weekly.map((w) => w.minutes)
                    );
                    return cardioTrends.weekly.slice(-10).map((wk) => {
                      const hPct = Math.max(
                        12,
                        Math.round((wk.minutes / maxMin) * 100)
                      );
                      return (
                        <div
                          key={wk.weekStartIso}
                          className="flex-1 flex flex-col items-center gap-1 h-full justify-end"
                        >
                          <div
                            className="w-full max-w-[22px] rounded-t-md bg-accent/80"
                            style={{ height: `${hPct}%` }}
                            title={`Wk ${wk.label}: ${wk.minutes} min`}
                          />
                          <span className="text-[10px] text-muted tabular-nums">
                            {wk.label}
                          </span>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            )}

            {cardioTrends.treadmillPoints.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-line">
                <div className="text-[11px] font-medium text-muted">
                  Recent treadmill incline & speed
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 tabular-nums">
                  {cardioTrends.treadmillPoints.slice(-6).map((pt, idx) => (
                    <div
                      key={`${pt.dateIso}-${idx}`}
                      className="rounded-lg bg-control border border-line px-2.5 py-1.5 text-[11px]"
                    >
                      <div className="text-muted">{formatShortDate(pt.dateIso)}</div>
                      <div className="font-semibold text-ink">
                        {pt.inclinePercent}% ·{' '}
                        {useImperial
                          ? `${kmhToMph(pt.speedKmh)} mph`
                          : `${pt.speedKmh} km/h`}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    );
  };

  return (
    <AppShell
      title="Progress"
      rightSlot={
        <Link
          href="/settings?section=progress"
          aria-label="Progress Chart Settings"
          className="w-9 h-9 min-w-9 min-h-9 rounded-xl bg-control border border-line flex items-center justify-center text-muted hover:text-ink hover:border-line-strong transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Settings className="w-4 h-4" aria-hidden="true" />
        </Link>
      }
    >
      <div className="space-y-3">
        {/* Pinned Top View: 4-Week Consistency Grid */}
        <section className="rounded-2xl bg-surface border border-line overflow-hidden">
          <button
            type="button"
            aria-expanded={layout.consistencyExpanded}
            onClick={toggleConsistency}
            className="w-full h-12 px-4 flex items-center justify-between text-left hover:bg-control/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
          >
            <span className="inline-flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
              <span className="text-[14px] font-semibold text-ink">
                4-Week Consistency
              </span>
            </span>
            <span className="inline-flex items-center gap-2 text-[12px] text-muted tabular-nums">
              <span>{activeConsistencyDays}/28 active</span>
              {layout.consistencyExpanded ? (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              )}
            </span>
          </button>

          {layout.consistencyExpanded && (
            <div className="px-4 pb-4 pt-3 border-t border-line space-y-3">
              <div className="grid grid-cols-7 gap-1.5">
                {consistencyDays.map((day) => {
                  const score =
                    (day.hasWorkout ? 1 : 0) +
                    (day.hasCardio ? 1 : 0) +
                    (day.hitMacros ? 1 : 0);
                  return (
                    <div
                      key={day.dateIso}
                      title={`${day.dateIso}: ${[
                        day.hasWorkout ? 'Workout' : null,
                        day.hasCardio ? 'Cardio' : null,
                        day.hitMacros ? 'Macros' : null,
                      ]
                        .filter(Boolean)
                        .join(', ') || 'Rest'}`}
                      className={`aspect-square rounded-lg border flex flex-col items-center justify-center gap-0.5 ${
                        score === 0
                          ? 'bg-control border-line'
                          : 'bg-surface border-line-strong'
                      }`}
                    >
                      <div className="flex items-center gap-0.5">
                        {day.hasWorkout && (
                          <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                        )}
                        {day.hasCardio && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--tone-slate)]" />
                        )}
                        {day.hitMacros && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--tone-ochre)]" />
                        )}
                        {score === 0 && (
                          <span className="w-1 h-1 rounded-full bg-line-strong" />
                        )}
                      </div>
                      <span className="text-[10px] text-muted tabular-nums">
                        {day.dateIso.slice(8)}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-accent inline-block" />
                  Workout
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[var(--tone-slate)] inline-block" />
                  Cardio
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[var(--tone-ochre)] inline-block" />
                  Macros met
                </span>
              </div>
            </div>
          )}
        </section>

        {/* Global Timeframe Selector */}
        <div
          role="tablist"
          aria-label="Progress timeframe"
          className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-control border border-line"
        >
          {TIMEFRAMES.map((tf) => {
            const active = timeframe === tf;
            return (
              <button
                key={tf}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTimeframe(tf)}
                className={`h-10 rounded-[10px] text-[12px] tabular-nums transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  active
                    ? 'bg-surface border border-accent/40 text-accent font-semibold'
                    : 'border border-transparent text-muted font-medium hover:text-ink'
                }`}
              >
                {tf}
              </button>
            );
          })}
        </div>

        {/* User-Ordered, Minimised-by-Default Progression Charts */}
        {layout.order.map((chartId) => renderChartSection(chartId))}
      </div>

      <ExerciseLibraryModal
        isOpen={exerciseSearchOpen}
        onClose={() => setExerciseSearchOpen(false)}
        exercises={sortedExercisesForPicker}
        title="Select Exercise"
        subtitle="Tap an exercise to view its strength progression"
        badgeByExerciseId={sessionBadgeByExerciseId}
        selectedExerciseId={effectiveExerciseId}
        onSelectExercise={(ex) => {
          setSelectedExerciseId(ex.id);
          setExerciseSearchOpen(false);
        }}
      />
    </AppShell>
  );
}
