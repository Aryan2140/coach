'use client';

import React, { useMemo, useState } from 'react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { buildAdherenceSeries, getResolvedMacroTargets } from '@/lib/nutrition';
import { getTodayIsoDate } from '@/lib/schedule';
import type { NutritionLog } from '@/types/database';

type ChartMetric = 'energy' | 'protein' | 'carbs' | 'fat';

export function NutritionAdherenceChart({ logs }: { logs: NutritionLog[] }) {
  const { preferences } = usePreferences();
  const [days, setDays] = useState<7 | 14 | 30>(7);
  const [metric, setMetric] = useState<ChartMetric>('energy');
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const todayStr = getTodayIsoDate();

  const series = useMemo(
    () =>
      buildAdherenceSeries(
        logs,
        days,
        (dateStr) => getResolvedMacroTargets(preferences, dateStr),
        todayStr
      ),
    [days, logs, preferences, todayStr]
  );

  const activeIdx =
    selectedIndex !== null && series[selectedIndex] ? selectedIndex : series.length - 1;
  const activePoint = series[activeIdx];
  const activeDayTargets = getResolvedMacroTargets(
    preferences,
    activePoint?.date ?? todayStr
  );

  const getMetricVal = (pt: (typeof series)[number]) =>
    metric === 'energy'
      ? pt.energy_kcal
      : metric === 'protein'
      ? pt.protein_g
      : metric === 'carbs'
      ? pt.carbs_g
      : pt.fat_g;

  const getMetricPct = (pt: (typeof series)[number]) =>
    metric === 'energy'
      ? pt.energyPct
      : metric === 'protein'
      ? pt.proteinPct
      : metric === 'carbs'
      ? pt.carbsPct
      : pt.fatPct;

  const targetVal =
    metric === 'energy'
      ? activeDayTargets.energy_kcal || 2400
      : metric === 'protein'
      ? activeDayTargets.protein_g || 180
      : metric === 'carbs'
      ? activeDayTargets.carbs_g || 250
      : activeDayTargets.fat_g || 70;

  const metricTone =
    metric === 'energy'
      ? 'var(--tone-sage)'
      : metric === 'protein'
      ? 'var(--tone-slate)'
      : metric === 'carbs'
      ? 'var(--tone-ochre)'
      : 'var(--tone-terracotta)';

  const maxY = Math.max(targetVal * 1.2, ...series.map((p) => getMetricVal(p)), 1);

  const activeDaysWithLogs = series.filter((p) => getMetricVal(p) > 0);
  const avgPct =
    activeDaysWithLogs.length > 0
      ? Math.round(
          activeDaysWithLogs.reduce((acc, p) => acc + Math.min(125, getMetricPct(p)), 0) /
            activeDaysWithLogs.length
        )
      : 0;

  // SVG coordinate system
  const svgW = 360;
  const svgH = 128;
  const chartTop = 10;
  const chartBottom = 104;
  const chartHeight = chartBottom - chartTop;
  const targetY = chartBottom - (targetVal / maxY) * chartHeight;
  const slotW = svgW / series.length;
  const barW = Math.max(4, Math.min(22, slotW * 0.62));

  return (
    <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-[14px] font-semibold text-ink">
            Adherence
          </h2>
          <div className="text-[12px] text-muted mt-0.5 tabular-nums">
            {activeDaysWithLogs.length > 0
              ? `Avg ${avgPct}% on logged days`
              : 'No logged entries in range'}
          </div>
        </div>

        <div
          role="group"
          aria-label="Date range"
          className="inline-flex h-10 rounded-xl bg-control border border-line p-0.5"
        >
          {([7, 14, 30] as const).map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={days === d}
              onClick={() => {
                setDays(d);
                setSelectedIndex(null);
              }}
              className={`h-full min-w-[38px] px-2.5 rounded-[10px] text-[12px] tabular-nums transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                days === d
                  ? 'bg-surface border border-accent/40 text-accent font-semibold'
                  : 'border border-transparent text-muted font-medium hover:text-ink'
              }`}
            >
              {d}d
            </button>
          ))}
        </div>
      </div>

      {/* Metric Selector */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-control border border-line">
        {(
          [
            { id: 'energy', label: 'Energy' },
            { id: 'protein', label: 'Protein' },
            { id: 'carbs', label: 'Carbs' },
            { id: 'fat', label: 'Fat' },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            aria-pressed={metric === m.id}
            onClick={() => setMetric(m.id)}
            className={`h-9 rounded-[10px] text-[12px] transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              metric === m.id
                ? 'bg-surface border border-accent/40 text-accent font-semibold'
                : 'border border-transparent text-muted font-medium hover:text-ink'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Selected Day Readout */}
      {activePoint && (
        <div className="flex items-center justify-between rounded-xl bg-control border border-line px-3 py-2 text-[12px] tabular-nums">
          <span className="text-muted">{activePoint.date}</span>
          <div className="flex items-center gap-2">
            {metric === 'energy' ? (
              <UnitDisplay type="energy" value={activePoint.energy_kcal} className="text-[12px]" />
            ) : (
              <span className="text-ink font-semibold tabular-nums">
                {Math.round(getMetricVal(activePoint))}g
              </span>
            )}
            <span
              className={`text-[11px] font-medium px-2 py-0.5 rounded-md ${
                getMetricPct(activePoint) >= 90 && getMetricPct(activePoint) <= 110
                  ? 'bg-accent-tint text-accent'
                  : getMetricPct(activePoint) > 110
                  ? 'bg-danger/15 text-danger'
                  : 'bg-surface text-muted border border-line'
              }`}
            >
              {getMetricPct(activePoint)}%
            </span>
          </div>
        </div>
      )}

      {/* Responsive SVG Bar Chart */}
      <div className="w-full">
        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-32 overflow-visible">
          <line
            x1={0}
            y1={chartBottom}
            x2={svgW}
            y2={chartBottom}
            stroke="var(--border-subtle)"
            strokeWidth="1"
          />

          <line
            x1={0}
            y1={targetY}
            x2={svgW}
            y2={targetY}
            stroke="var(--border-strong)"
            strokeWidth="1"
            strokeDasharray="4 4"
          />

          {series.map((pt, idx) => {
            const val = getMetricVal(pt);
            const pct = getMetricPct(pt);
            const h = val > 0 ? Math.max(4, (val / maxY) * chartHeight) : 2;
            const x = idx * slotW + (slotW - barW) / 2;
            const y = chartBottom - h;

            const fill =
              val === 0
                ? 'var(--border-subtle)'
                : pct > 110
                ? 'var(--tone-terracotta)'
                : metricTone;

            const showLabel =
              days === 7 || idx % (days === 14 ? 2 : 5) === 0 || idx === series.length - 1;
            const isSelected = idx === activeIdx;

            return (
              <g
                key={pt.date}
                onClick={() => setSelectedIndex(idx)}
                className="cursor-pointer"
              >
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  rx={Math.min(4, barW / 2)}
                  fill={fill}
                  opacity={isSelected ? 1 : 0.72}
                />
                {showLabel && (
                  <text
                    x={idx * slotW + slotW / 2}
                    y={120}
                    textAnchor="middle"
                    fill={isSelected ? 'var(--text-primary)' : 'var(--text-muted)'}
                    fontSize="9"
                    fontFamily="var(--font-body-theme), sans-serif"
                  >
                    {pt.shortLabel}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
