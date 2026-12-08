'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  BarChart3,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Settings,
  TrendingUp,
} from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { AppShell } from '@/components/shell/AppShell';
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
  const { userId, exercises, historyByExercise, nutritionLogs } = useAppData();
  const { preferences } = usePreferences();
  const todayIso = getTodayIsoDate();

  const massUnit = preferences.primary_mass_unit;
  const energyUnit = preferences.primary_energy_unit;
  const useImperial = massUnit === 'lbs';

  const [timeframe, setTimeframe] = useState<ProgressTimeframe>('12W');
  const [correlationMetric, setCorrelationMetric] = useState<'energy' | 'protein'>('energy');
  const [showCardio, setShowCardio] = useState(false);
  const [showConsistency, setShowConsistency] = useState(false);
  const [cardioLogs, setCardioLogs] = useState<CardioLog[]>([]);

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

  const exercisesWithHistory = useMemo(() => {
    const withData = exercises
      .filter((e) => (historyByExercise[e.id]?.length ?? 0) > 0)
      .sort(
        (a, b) =>
          (historyByExercise[b.id]?.length ?? 0) -
          (historyByExercise[a.id]?.length ?? 0)
      );
    return withData.length > 0 ? withData : exercises;
  }, [exercises, historyByExercise]);

  const [selectedExerciseId, setSelectedExerciseId] = useState<string>('');
  const effectiveExerciseId = useMemo(() => {
    if (
      selectedExerciseId &&
      exercisesWithHistory.some((e) => e.id === selectedExerciseId)
    ) {
      return selectedExerciseId;
    }
    return exercisesWithHistory[0]?.id ?? '';
  }, [exercisesWithHistory, selectedExerciseId]);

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

  /* ---------------------------------------------------------------- */
  /* Chart 1 Geometry: Strength Progression (e1RM + Top Weight)       */
  /* ---------------------------------------------------------------- */
  const strengthSvg = useMemo(() => {
    if (strengthSeries.length === 0) return null;
    const w = 340;
    const h = 148;
    const padL = 8;
    const padR = 8;
    const padT = 14;
    const padB = 22;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const vals = strengthSeries.flatMap((p) => [p.e1rmKg, p.topWeightKg]);
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const span = Math.max(5, rawMax - rawMin);
    const minY = Math.max(0, rawMin - span * 0.12);
    const maxY = rawMax + span * 0.12;

    const xAt = (i: number) =>
      strengthSeries.length === 1
        ? padL + plotW / 2
        : padL + (i / (strengthSeries.length - 1)) * plotW;
    const yAt = (v: number) =>
      padT + plotH - ((v - minY) / Math.max(1, maxY - minY)) * plotH;

    const e1rmPath = strengthSeries
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(p.e1rmKg).toFixed(1)}`)
      .join(' ');
    const weightPath = strengthSeries
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(p.topWeightKg).toFixed(1)}`)
      .join(' ');

    const points = strengthSeries.map((p, i) => ({
      ...p,
      x: xAt(i),
      yE1rm: yAt(p.e1rmKg),
      yWeight: yAt(p.topWeightKg),
    }));

    return { w, h, padB, e1rmPath, weightPath, points };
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
    if (weeklyCorrelation.length === 0) return null;
    const w = 340;
    const h = 148;
    const padL = 8;
    const padR = 8;
    const padT = 14;
    const padB = 22;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const barVals = weeklyCorrelation.map((wk) =>
      correlationMetric === 'energy' ? wk.avgKcal : wk.avgProteinG
    );
    const maxBar = Math.max(1, ...barVals) * 1.15;

    const strengthVals = weeklyCorrelation
      .map((wk) => wk.strengthIndex)
      .filter((v): v is number => v !== null);
    const minStr = strengthVals.length ? Math.min(96, ...strengthVals) - 2 : 95;
    const maxStr = strengthVals.length ? Math.max(104, ...strengthVals) + 2 : 105;

    const slotW = plotW / weeklyCorrelation.length;
    const barW = Math.max(6, Math.min(20, slotW * 0.56));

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
    const strengthPath = strengthPoints
      .map((it, idx) => `${idx === 0 ? 'M' : 'L'} ${it.cx.toFixed(1)} ${it.yStr!.toFixed(1)}`)
      .join(' ');

    return { w, h, padT, padB, plotH, items, strengthPath };
  }, [correlationMetric, weeklyCorrelation]);

  const maxMuscleSets = Math.max(1, ...weeklyMuscleSets.map((m) => m.sets));
  const totalWeeklySets = weeklyMuscleSets.reduce((sum, m) => sum + m.sets, 0);

  return (
    <AppShell
      title="Progress"
      subtitle="Strength, fuel & volume"
      rightSlot={
        <Link
          href="/settings"
          aria-label="Settings"
          className="w-9 h-9 min-w-9 min-h-9 rounded-xl bg-surface border border-line flex items-center justify-center text-muted hover:text-ink hover:border-line-strong transition-colors"
        >
          <Settings className="w-4 h-4" />
        </Link>
      }
    >
      <div className="space-y-4">
        {/* Global Timeframe Selector */}
        <div
          role="tablist"
          aria-label="Progress timeframe"
          className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-surface border border-line"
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
                className={`min-h-10 rounded-xl text-[12px] font-semibold tabular-nums transition-colors ${
                  active
                    ? 'bg-canvas border border-line-strong text-ink'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {tf}
              </button>
            );
          })}
        </div>

        {/* Core View 1: Strength Progression Chart */}
        <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <TrendingUp className="w-4 h-4 text-accent shrink-0" />
              <h2 className="text-[13px] font-semibold text-ink truncate">
                Strength Progression
              </h2>
            </div>
            {e1rmDeltaKg !== null && (
              <span
                className={`text-[11px] font-semibold tabular-nums px-2 py-0.5 rounded-full border ${
                  e1rmDeltaKg >= 0
                    ? 'bg-accent-soft border-accent/30 text-accent'
                    : 'bg-elevated border-line text-muted'
                }`}
              >
                {e1rmDeltaKg >= 0 ? '+' : ''}
                {formatMass(e1rmDeltaKg)} e1RM
              </span>
            )}
          </div>

          <select
            aria-label="Select exercise"
            value={effectiveExerciseId}
            onChange={(e) => setSelectedExerciseId(e.target.value)}
            className="w-full h-11 rounded-xl border border-line bg-elevated px-3 text-[13px] font-medium text-ink focus:outline-none focus:border-accent"
          >
            {exercisesWithHistory.length === 0 ? (
              <option value="">No exercises yet</option>
            ) : (
              exercisesWithHistory.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name} ({ex.primary_muscle})
                </option>
              ))
            )}
          </select>

          {latestStrength ? (
            <>
              <div className="grid grid-cols-2 gap-2 tabular-nums">
                <div className="rounded-xl bg-elevated border border-line px-3 py-2">
                  <div className="text-[10px] uppercase tracking-wider text-muted font-semibold">
                    Latest Epley e1RM
                  </div>
                  <div className="text-[16px] font-semibold text-ink mt-0.5">
                    {formatMass(latestStrength.e1rmKg)}
                  </div>
                </div>
                <div className="rounded-xl bg-elevated border border-line px-3 py-2">
                  <div className="text-[10px] uppercase tracking-wider text-muted font-semibold">
                    Top Working Set
                  </div>
                  <div className="text-[16px] font-semibold text-ink mt-0.5">
                    {formatMass(latestStrength.topWeightKg)} x {latestStrength.bestRepsAtTop}
                  </div>
                </div>
              </div>

              {strengthSvg && (
                <div className="space-y-1.5">
                  <svg
                    viewBox={`0 0 ${strengthSvg.w} ${strengthSvg.h}`}
                    className="w-full h-[148px] overflow-visible"
                    role="img"
                    aria-label="Strength progression chart"
                  >
                    {/* Subtle horizontal guide lines */}
                    {[0.25, 0.5, 0.75].map((pct) => {
                      const y = 14 + (strengthSvg.h - 36) * pct;
                      return (
                        <line
                          key={pct}
                          x1={8}
                          x2={strengthSvg.w - 8}
                          y1={y}
                          y2={y}
                          stroke="var(--border-subtle)"
                          strokeWidth="1"
                          strokeDasharray="3 3"
                        />
                      );
                    })}

                    {/* Top working weight line (muted slate) */}
                    {strengthSvg.points.length > 1 && (
                      <path
                        d={strengthSvg.weightPath}
                        fill="none"
                        stroke="var(--tone-slate)"
                        strokeWidth="1.75"
                        strokeDasharray="4 3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}

                    {/* Epley e1RM line (primary accent) */}
                    {strengthSvg.points.length > 1 && (
                      <path
                        d={strengthSvg.e1rmPath}
                        fill="none"
                        stroke="var(--accent-primary)"
                        strokeWidth="2.25"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}

                    {/* Session dots + Load-up / Plateau markers */}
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
                            fill="var(--accent-primary)"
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
                            fill="var(--accent-primary)"
                          />
                        )}
                      </g>
                    ))}

                    {/* First & last date labels */}
                    <text
                      x={8}
                      y={strengthSvg.h - 4}
                      fontSize="10"
                      fill="var(--text-muted)"
                    >
                      {formatShortDate(strengthSeries[0].dateIso)}
                    </text>
                    {strengthSeries.length > 1 && (
                      <text
                        x={strengthSvg.w - 8}
                        y={strengthSvg.h - 4}
                        textAnchor="end"
                        fontSize="10"
                        fill="var(--text-muted)"
                      >
                        {formatShortDate(
                          strengthSeries[strengthSeries.length - 1].dateIso
                        )}
                      </text>
                    )}
                  </svg>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted">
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
                      Load increase
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-[2px] bg-[var(--tone-ochre)] inline-block" />
                      Plateau
                    </span>
                  </div>
                </div>
              )}
            </>
          ) : (
            <p className="text-[12px] text-muted py-4 text-center">
              Log working sets for this exercise to see e1RM and load trends.
            </p>
          )}
        </section>

        {/* Core View 2: Nutrition vs Strength Correlation */}
        <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-ink">
              Nutrition vs Strength
            </h2>
            <div className="flex items-center gap-1 p-0.5 rounded-xl bg-elevated border border-line">
              {(['energy', 'protein'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setCorrelationMetric(m)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                    correlationMetric === m
                      ? 'bg-surface text-ink border border-line'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {m === 'energy' ? energyUnit : 'Protein'}
                </button>
              ))}
            </div>
          </div>

          {correlationSvg && weeklyCorrelation.length > 0 ? (
            <div className="space-y-2">
              <svg
                viewBox={`0 0 ${correlationSvg.w} ${correlationSvg.h}`}
                className="w-full h-[148px] overflow-visible"
                role="img"
                aria-label="Weekly nutrition and strength correlation chart"
              >
                {/* Bars for weekly average energy or protein */}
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
                        opacity={0.45}
                      />
                    )}
                  </g>
                ))}

                {/* Strength index trend line */}
                {correlationSvg.strengthPath && (
                  <path
                    d={correlationSvg.strengthPath}
                    fill="none"
                    stroke="var(--accent-primary)"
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
                      r={3}
                      fill="var(--accent-primary)"
                    />
                  ) : null
                )}

                <text
                  x={8}
                  y={correlationSvg.h - 4}
                  fontSize="10"
                  fill="var(--text-muted)"
                >
                  Wk {weeklyCorrelation[0].label}
                </text>
                {weeklyCorrelation.length > 1 && (
                  <text
                    x={correlationSvg.w - 8}
                    y={correlationSvg.h - 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="var(--text-muted)"
                  >
                    Wk {weeklyCorrelation[weeklyCorrelation.length - 1].label}
                  </text>
                )}
              </svg>

              {/* Latest week summary row */}
              {(() => {
                const latest = weeklyCorrelation[weeklyCorrelation.length - 1];
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted tabular-nums">
                    <span>
                      Latest wk:{' '}
                      <strong className="text-ink">
                        {latest.avgKcal > 0
                          ? `${displayEnergyFromKcal(latest.avgKcal, energyUnit)} ${energyUnit}/d`
                          : 'No fuel logs'}
                      </strong>
                      {latest.avgProteinG > 0 ? ` · ${latest.avgProteinG}g P` : ''}
                    </span>
                    <span>
                      Strength index:{' '}
                      <strong className="text-ink">
                        {latest.strengthIndex !== null ? latest.strengthIndex : 'n/a'}
                      </strong>
                    </span>
                  </div>
                );
              })()}
            </div>
          ) : (
            <p className="text-[12px] text-muted py-4 text-center">
              Log workouts and daily nutrition to compare intake against strength trends.
            </p>
          )}
        </section>

        {/* Core View 3: Weekly Hard Sets by Muscle Group */}
        <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-accent shrink-0" />
              <h2 className="text-[13px] font-semibold text-ink">
                Weekly Hard Sets
              </h2>
            </div>
            <span className="text-[11px] font-medium text-muted tabular-nums">
              {totalWeeklySets} sets this week
            </span>
          </div>

          {weeklyMuscleSets.length > 0 ? (
            <div className="space-y-2.5">
              {weeklyMuscleSets.map((item) => {
                const pct = Math.max(8, Math.round((item.sets / maxMuscleSets) * 100));
                return (
                  <div key={item.muscle} className="space-y-1">
                    <div className="flex items-center justify-between text-[12px] tabular-nums">
                      <span className="font-medium text-ink">{item.muscle}</span>
                      <span className="text-muted font-semibold">{item.sets}</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-elevated overflow-hidden">
                      <div
                        className="h-full rounded-full bg-accent transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-[12px] text-muted py-3 text-center">
              No working sets logged yet this week.
            </p>
          )}
        </section>

        {/* Optional Collapsible View A: Cardio Trends */}
        <section className="rounded-2xl bg-surface border border-line overflow-hidden">
          <button
            type="button"
            onClick={() => setShowCardio((v) => !v)}
            className="w-full min-h-12 px-4 py-3 flex items-center justify-between text-left hover:bg-elevated/50 transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <Activity className="w-4 h-4 text-accent shrink-0" />
              <span className="text-[13px] font-semibold text-ink">
                Cardio Trends
              </span>
            </span>
            <span className="inline-flex items-center gap-2 text-[11px] text-muted tabular-nums">
              <span>{cardioTrends.totalMinutes} min</span>
              {showCardio ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </span>
          </button>

          {showCardio && (
            <div className="px-4 pb-4 pt-1 border-t border-line space-y-3">
              <div className="grid grid-cols-2 gap-2 tabular-nums">
                <div className="rounded-xl bg-elevated border border-line px-3 py-2">
                  <div className="text-[10px] uppercase tracking-wider text-muted font-semibold">
                    Total Duration ({timeframe})
                  </div>
                  <div className="text-[15px] font-semibold text-ink mt-0.5">
                    {cardioTrends.totalMinutes} min
                  </div>
                </div>
                <div className="rounded-xl bg-elevated border border-line px-3 py-2">
                  <div className="text-[10px] uppercase tracking-wider text-muted font-semibold">
                    Active Energy
                  </div>
                  <div className="text-[15px] font-semibold text-ink mt-0.5">
                    {displayEnergyFromKcal(cardioTrends.totalKcal, energyUnit)} {energyUnit}
                  </div>
                </div>
              </div>

              {cardioTrends.weekly.length > 0 ? (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-muted">
                    Weekly minutes
                  </div>
                  <div className="flex items-end gap-1.5 h-20 pt-2">
                    {(() => {
                      const maxMin = Math.max(
                        1,
                        ...cardioTrends.weekly.map((w) => w.minutes)
                      );
                      return cardioTrends.weekly.slice(-10).map((wk) => {
                        const hPct = Math.max(
                          10,
                          Math.round((wk.minutes / maxMin) * 100)
                        );
                        return (
                          <div
                            key={wk.weekStartIso}
                            className="flex-1 flex flex-col items-center gap-1 h-full justify-end"
                          >
                            <div
                              className="w-full max-w-[20px] rounded-t-md bg-accent/75"
                              style={{ height: `${hPct}%` }}
                              title={`Wk ${wk.label}: ${wk.minutes} min`}
                            />
                            <span className="text-[9px] text-muted tabular-nums">
                              {wk.label}
                            </span>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              ) : (
                <p className="text-[12px] text-muted text-center py-2">
                  No cardio sessions logged in this timeframe.
                </p>
              )}

              {cardioTrends.treadmillPoints.length > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-line">
                  <div className="text-[11px] font-medium text-muted">
                    Recent treadmill incline & speed
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 tabular-nums">
                    {cardioTrends.treadmillPoints.slice(-6).map((pt, idx) => (
                      <div
                        key={`${pt.dateIso}-${idx}`}
                        className="rounded-lg bg-elevated border border-line px-2.5 py-1.5 text-[11px]"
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

        {/* Optional Collapsible View B: 4-Week Consistency Grid */}
        <section className="rounded-2xl bg-surface border border-line overflow-hidden">
          <button
            type="button"
            onClick={() => setShowConsistency((v) => !v)}
            className="w-full min-h-12 px-4 py-3 flex items-center justify-between text-left hover:bg-elevated/50 transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-accent shrink-0" />
              <span className="text-[13px] font-semibold text-ink">
                4-Week Consistency
              </span>
            </span>
            <span className="inline-flex items-center gap-2 text-[11px] text-muted tabular-nums">
              <span>
                {
                  consistencyDays.filter(
                    (d) => d.hasWorkout || d.hasCardio || d.hitMacros
                  ).length
                }
                /28 active
              </span>
              {showConsistency ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </span>
          </button>

          {showConsistency && (
            <div className="px-4 pb-4 pt-2 border-t border-line space-y-3">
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
                          ? 'bg-elevated border-line'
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
                      <span className="text-[9px] text-muted tabular-nums">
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
      </div>
    </AppShell>
  );
}
