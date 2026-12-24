'use client';

import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Flame,
  Plus,
  Weight,
  Trash2,
} from 'lucide-react';
import {
  buildBodyweightTrend,
  computeAdaptiveTdee,
} from '@/lib/bodyweightAnalytics';
import { displayEnergyFromKcal } from '@/lib/macroHelpers';
import type { ProgressTimeframe } from '@/lib/progressAnalytics';
import { createClient } from '@/lib/supabase/client';
import { kgToLbs, lbsToKg } from '@/lib/units';
import type { BodyweightLog, NutritionLog } from '@/types/database';

function formatShortDate(iso: string): string {
  const [, m, d] = iso.split('-').map((n) => Number.parseInt(n, 10));
  if (!Number.isFinite(m) || !Number.isFinite(d)) return iso;
  return `${m}/${d}`;
}

export function BodyweightTdeeCard({
  userId,
  bodyweightLogs,
  nutritionLogs,
  currentTargetKcal,
  massUnit,
  energyUnit,
  timeframe,
  todayIso,
  isExpanded,
  onToggleExpand,
  onLogsChange,
  onApplyMaintenanceKcal,
}: {
  userId: string;
  bodyweightLogs: BodyweightLog[];
  nutritionLogs: NutritionLog[];
  currentTargetKcal: number;
  massUnit: 'kg' | 'lbs';
  energyUnit: 'kcal' | 'kj';
  timeframe: ProgressTimeframe;
  todayIso: string;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onLogsChange: (next: BodyweightLog[]) => void;
  onApplyMaintenanceKcal: (kcal: number) => Promise<void>;
}) {
  const [logDate, setLogDate] = useState(todayIso);
  const [weightInput, setWeightInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [applyingTdee, setApplyingTdee] = useState(false);
  const [appliedTdee, setAppliedTdee] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const trend = useMemo(
    () => buildBodyweightTrend(bodyweightLogs, timeframe, todayIso),
    [bodyweightLogs, timeframe, todayIso]
  );

  const tdee = useMemo(
    () =>
      computeAdaptiveTdee({
        bodyweightLogs,
        nutritionLogs,
        currentTargetKcal,
        todayIso,
      }),
    [bodyweightLogs, nutritionLogs, currentTargetKcal, todayIso]
  );

  const toDisplayMass = (kg: number) => {
    const val = massUnit === 'lbs' ? kgToLbs(kg) : kg;
    return Math.round(val * 10) / 10;
  };

  const formatMass = (kg: number) => `${toDisplayMass(kg).toFixed(1)} ${massUnit}`;

  const formatEnergy = (kcal: number) => {
    const val = Math.round(displayEnergyFromKcal(kcal, energyUnit));
    return `${val.toLocaleString()} ${energyUnit}`;
  };

  const handleSaveWeighIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const parsed = Number.parseFloat(weightInput.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setErrorMsg(`Enter a valid weight in ${massUnit}.`);
      return;
    }

    const weightKg =
      massUnit === 'lbs'
        ? Math.round(lbsToKg(parsed) * 100) / 100
        : Math.round(parsed * 100) / 100;

    if (weightKg < 20 || weightKg > 400) {
      setErrorMsg('Weight must be between 20 kg (44 lbs) and 400 kg (880 lbs).');
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('bodyweight_logs')
        .upsert(
          {
            user_id: userId,
            logged_date: logDate,
            weight_kg: weightKg,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,logged_date' }
        )
        .select('*')
        .single();

      if (error || !data) {
        setErrorMsg(error?.message || 'Could not save weigh-in.');
        return;
      }

      const saved = data as BodyweightLog;
      const filtered = bodyweightLogs.filter(
        (row) => row.id !== saved.id && row.logged_date !== saved.logged_date
      );
      const next = [saved, ...filtered].sort((a, b) =>
        b.logged_date.localeCompare(a.logged_date)
      );
      onLogsChange(next);
      setWeightInput('');
    } catch {
      setErrorMsg('Could not save weigh-in. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteWeighIn = async (id: string) => {
    setDeletingId(id);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('bodyweight_logs')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      onLogsChange(bodyweightLogs.filter((row) => row.id !== id));
    } catch {
      setErrorMsg('Could not delete weigh-in.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleApplyTdee = async () => {
    if (!tdee.estimatedTdeeKcal) return;
    setApplyingTdee(true);
    setErrorMsg(null);
    try {
      await onApplyMaintenanceKcal(tdee.estimatedTdeeKcal);
      setAppliedTdee(true);
      setTimeout(() => setAppliedTdee(false), 2500);
    } catch {
      setErrorMsg('Could not update daily energy target.');
    } finally {
      setApplyingTdee(false);
    }
  };

  const chartSvg = useMemo(() => {
    if (trend.points.length < 2) return null;
    const w = 340;
    const h = 152;
    const padL = 42;
    const padR = 12;
    const padT = 14;
    const padB = 24;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const allVals = trend.points.flatMap((p) => [p.rawKg, p.avg7Kg]);
    const rawMin = Math.min(...allVals);
    const rawMax = Math.max(...allVals);
    const span = Math.max(1.5, rawMax - rawMin);
    const minY = Math.max(0, rawMin - span * 0.16);
    const maxY = rawMax + span * 0.16;
    const midY = (minY + maxY) / 2;

    const xAt = (i: number) =>
      padL + (i / (trend.points.length - 1)) * plotW;
    const yAt = (v: number) =>
      padT + plotH - ((v - minY) / Math.max(0.1, maxY - minY)) * plotH;

    const avgPath = trend.points
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(p.avg7Kg).toFixed(1)}`)
      .join(' ');

    return {
      w,
      h,
      padL,
      padR,
      padT,
      padB,
      minY,
      midY,
      maxY,
      avgPath,
      dots: trend.points.map((p, i) => ({
        x: xAt(i),
        yRaw: yAt(p.rawKg),
        yAvg: yAt(p.avg7Kg),
        date: p.date,
      })),
    };
  }, [trend.points]);

  const confidenceBadge =
    tdee.confidence === 'high'
      ? { label: 'High confidence', cls: 'bg-accent-tint border-accent/35 text-accent' }
      : tdee.confidence === 'medium'
      ? { label: 'Medium confidence', cls: 'bg-control border-line text-ink' }
      : tdee.confidence === 'low'
      ? { label: 'Early estimate', cls: 'bg-control border-line text-muted' }
      : { label: 'Building data', cls: 'bg-control border-line text-muted' };

  const recentEntries = useMemo(() => bodyweightLogs.slice(0, 5), [bodyweightLogs]);

  return (
    <section
      key="bodyweight_tdee"
      data-testid="card-bodyweight-tdee"
      className="rounded-2xl bg-surface border border-line overflow-hidden"
    >
      <button
        type="button"
        onClick={onToggleExpand}
        aria-expanded={isExpanded}
        className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-control/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Weight className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
          <h2 className="text-[14px] font-semibold text-ink truncate">
            Bodyweight &amp; Adaptive TDEE
          </h2>
        </div>
        <div className="flex items-center gap-2 shrink-0 tabular-nums">
          {trend.latestAvg7Kg != null ? (
            <span className="text-[12px] font-semibold text-ink">
              {formatMass(trend.latestAvg7Kg)}
            </span>
          ) : (
            <span className="text-[12px] text-muted">Log weigh-in</span>
          )}
          {isExpanded ? (
            <ChevronUp className="w-4 h-4 text-muted" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 text-muted" aria-hidden="true" />
          )}
        </div>
      </button>

      {isExpanded && (
        <div className="px-4 pb-4 pt-3 border-t border-line space-y-3.5">
          {/* Quick Weigh-in Form */}
          <form onSubmit={handleSaveWeighIn} className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Weigh-in date"
              value={logDate}
              max={todayIso}
              onChange={(e) => setLogDate(e.target.value)}
              className="h-10 min-w-0 w-[132px] shrink-0 rounded-xl bg-control border border-line px-2.5 text-[12px] text-ink tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            />
            <div className="relative flex-1 min-w-0">
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                min="20"
                max="880"
                aria-label={`Bodyweight in ${massUnit}`}
                placeholder={
                  trend.latestRawKg != null
                    ? `${toDisplayMass(trend.latestRawKg)}`
                    : massUnit === 'lbs'
                    ? '175.0'
                    : '80.0'
                }
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                className="w-full h-10 rounded-xl bg-control border border-line pl-3 pr-10 text-[13px] font-medium text-ink tabular-nums placeholder:text-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-medium text-muted">
                {massUnit}
              </span>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-3.5 rounded-xl bg-accent text-on-accent text-[12px] font-semibold inline-flex items-center gap-1 shrink-0 hover:brightness-105 disabled:opacity-50 touch-manipulation"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{saving ? 'Saving' : 'Log'}</span>
            </button>
          </form>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-danger/10 border border-danger/30 px-3 py-2 text-[11.5px] text-danger"
            >
              {errorMsg}
            </div>
          )}

          {/* 3-Column Metrics Summary */}
          <div className="grid grid-cols-3 gap-2 tabular-nums">
            <div className="rounded-xl bg-elevated border border-line p-2.5 space-y-0.5">
              <div className="text-[10.5px] font-medium text-muted">7-Day Trend</div>
              <div className="text-[14px] font-semibold text-ink">
                {trend.latestAvg7Kg != null ? formatMass(trend.latestAvg7Kg) : '—'}
              </div>
              <div className="text-[10px] text-muted truncate">
                {trend.latestRawKg != null ? `Scale: ${formatMass(trend.latestRawKg)}` : 'No entries'}
              </div>
            </div>

            <div className="rounded-xl bg-elevated border border-line p-2.5 space-y-0.5">
              <div className="text-[10.5px] font-medium text-muted">Weekly Rate</div>
              <div className="text-[14px] font-semibold text-ink">
                {trend.weeklyChangeKg != null
                  ? `${trend.weeklyChangeKg > 0 ? '+' : ''}${toDisplayMass(trend.weeklyChangeKg).toFixed(1)} ${massUnit}`
                  : '—'}
              </div>
              <div className="text-[10px] text-muted truncate">
                {trend.weeklyChangePct != null
                  ? `${trend.weeklyChangePct > 0 ? '+' : ''}${trend.weeklyChangePct.toFixed(2)}% / wk`
                  : 'Need 7d+ span'}
              </div>
            </div>

            <div className="rounded-xl bg-elevated border border-line p-2.5 space-y-0.5">
              <div className="text-[10.5px] font-medium text-muted">Adaptive TDEE</div>
              <div className="text-[14px] font-semibold text-accent">
                {tdee.estimatedTdeeKcal != null ? formatEnergy(tdee.estimatedTdeeKcal) : '—'}
              </div>
              <div className="text-[10px] text-muted truncate">
                {tdee.deltaVsTargetKcal != null
                  ? `${tdee.deltaVsTargetKcal >= 0 ? '+' : ''}${Math.round(
                      displayEnergyFromKcal(tdee.deltaVsTargetKcal, energyUnit)
                    )} vs target`
                  : confidenceBadge.label}
              </div>
            </div>
          </div>

          {/* 7-Day Smoothed Weight Trend Chart */}
          {chartSvg ? (
            <div className="rounded-xl bg-elevated border border-line p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[10.5px] text-muted px-1">
                <span>7-day moving average vs scale weight</span>
                <span>{trend.points.length} weigh-ins</span>
              </div>
              <svg
                viewBox={`0 0 ${chartSvg.w} ${chartSvg.h}`}
                className="w-full h-auto overflow-visible"
                role="img"
                aria-label="Bodyweight trend chart"
              >
                {[chartSvg.maxY, chartSvg.midY, chartSvg.minY].map((val, idx) => {
                  const y =
                    chartSvg.padT +
                    (idx / 2) * (chartSvg.h - chartSvg.padT - chartSvg.padB);
                  return (
                    <g key={idx}>
                      <line
                        x1={chartSvg.padL}
                        x2={chartSvg.w - chartSvg.padR}
                        y1={y}
                        y2={y}
                        stroke="var(--border-subtle)"
                        strokeDasharray="3 3"
                      />
                      <text
                        x={chartSvg.padL - 6}
                        y={y + 3}
                        textAnchor="end"
                        className="fill-muted text-[9px] tabular-nums"
                      >
                        {toDisplayMass(val).toFixed(1)}
                      </text>
                    </g>
                  );
                })}

                {chartSvg.dots.map((d) => (
                  <circle
                    key={`raw-${d.date}`}
                    cx={d.x}
                    cy={d.yRaw}
                    r={2.4}
                    fill="var(--text-muted)"
                    opacity={0.45}
                  />
                ))}

                <path
                  d={chartSvg.avgPath}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth={2.25}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {chartSvg.dots.length > 0 && (
                  <>
                    <text
                      x={chartSvg.padL}
                      y={chartSvg.h - 4}
                      textAnchor="start"
                      className="fill-muted text-[9px] tabular-nums"
                    >
                      {formatShortDate(chartSvg.dots[0].date)}
                    </text>
                    <text
                      x={chartSvg.w - chartSvg.padR}
                      y={chartSvg.h - 4}
                      textAnchor="end"
                      className="fill-muted text-[9px] tabular-nums"
                    >
                      {formatShortDate(chartSvg.dots[chartSvg.dots.length - 1].date)}
                    </text>
                  </>
                )}
              </svg>
            </div>
          ) : (
            <p className="text-[12px] text-muted">
              Log at least 2 weigh-ins to plot your 7-day smoothed bodyweight trend.
            </p>
          )}

          {/* Adaptive TDEE Insight & One-Tap Apply */}
          <div className="rounded-xl bg-accent-tint/75 border border-accent/25 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-accent">
                <Flame className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Adaptive TDEE Engine</span>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${confidenceBadge.cls}`}
              >
                {confidenceBadge.label}
              </span>
            </div>
            <p className="text-[12px] text-ink leading-snug">{tdee.explanation}</p>
            {tdee.estimatedTdeeKcal != null && (
              <button
                type="button"
                disabled={applyingTdee}
                onClick={handleApplyTdee}
                className="w-full h-9 px-3 rounded-xl bg-surface border border-accent/40 text-ink text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 hover:border-accent transition-colors disabled:opacity-50"
              >
                {appliedTdee ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                    <span>Updated daily target to {formatEnergy(tdee.estimatedTdeeKcal)}</span>
                  </>
                ) : (
                  <span>
                    Apply {formatEnergy(tdee.estimatedTdeeKcal)} as Maintenance Target
                  </span>
                )}
              </button>
            )}
          </div>

          {/* Recent Weigh-ins */}
          {recentEntries.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-muted">Recent weigh-ins</div>
              <div className="divide-y divide-line rounded-xl bg-elevated border border-line overflow-hidden">
                {recentEntries.map((row) => (
                  <div
                    key={row.id}
                    className="px-3 py-2 flex items-center justify-between gap-2 text-[12px] tabular-nums"
                  >
                    <span className="text-muted">{row.logged_date}</span>
                    <div className="flex items-center gap-2.5">
                      <span className="font-semibold text-ink">
                        {formatMass(Number(row.weight_kg))}
                      </span>
                      <button
                        type="button"
                        disabled={deletingId === row.id}
                        onClick={() => handleDeleteWeighIn(row.id)}
                        aria-label={`Delete weigh-in for ${row.logged_date}`}
                        className="w-7 h-7 rounded-lg bg-surface border border-line flex items-center justify-center text-muted hover:text-danger hover:border-danger/40 transition-colors disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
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
}
