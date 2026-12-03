'use client';

import React, { useMemo, useState } from 'react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { buildAdherenceSeries } from '@/lib/nutrition';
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
        {
          energy_kcal: Number(preferences.daily_energy_target_kcal) || 2400,
          protein_g: Number(preferences.daily_protein_target_g) || 180,
          carbs_g: Number(preferences.daily_carbs_target_g) || 250,
          fat_g: Number(preferences.daily_fat_target_g) || 70,
        },
        todayStr
      ),
    [
      days,
      logs,
      preferences.daily_carbs_target_g,
      preferences.daily_energy_target_kcal,
      preferences.daily_fat_target_g,
      preferences.daily_protein_target_g,
      todayStr,
    ]
  );

  const activeIdx = selectedIndex !== null && series[selectedIndex] ? selectedIndex : series.length - 1;
  const activePoint = series[activeIdx];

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
      ? Number(preferences.daily_energy_target_kcal) || 2400
      : metric === 'protein'
      ? Number(preferences.daily_protein_target_g) || 180
      : metric === 'carbs'
      ? Number(preferences.daily_carbs_target_g) || 250
      : Number(preferences.daily_fat_target_g) || 70;

  const maxY = Math.max(
    targetVal * 1.2,
    ...series.map((p) => getMetricVal(p)),
    1
  );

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
    <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-[12px] font-mono uppercase tracking-wider text-[#8E8E98]">
            Adherence Analytics
          </h2>
          <div className="text-[11px] font-mono text-[#F5F5F7] mt-0.5">
            {activeDaysWithLogs.length > 0
              ? `Avg ${avgPct}% on logged days`
              : 'No logged entries in range'}
          </div>
        </div>

        <div className="inline-flex rounded-lg bg-[#0A0A0C] border border-white/[0.08] p-0.5">
          {([7, 14, 30] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => {
                setDays(d);
                setSelectedIndex(null);
              }}
              className={`px-2 py-1 rounded-md text-[10px] font-mono ${
                days === d ? 'bg-[#00E5FF] text-[#0A0A0C] font-semibold' : 'text-[#8E8E98]'
              }`}
            >
              {d}D
            </button>
          ))}
        </div>
      </div>

      {/* Metric Selector */}
      <div className="grid grid-cols-4 gap-1.5">
        {(
          [
            { id: 'energy', label: 'Energy', accent: '#B8FF3B' },
            { id: 'protein', label: 'Protein', accent: '#00E5FF' },
            { id: 'carbs', label: 'Carbs', accent: '#B8FF3B' },
            { id: 'fat', label: 'Fat', accent: '#FF5A5F' },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setMetric(m.id)}
            className={`h-7 rounded-lg border text-[11px] font-mono transition-colors ${
              metric === m.id
                ? 'bg-[#0A0A0C] border-white/30 text-[#F5F5F7]'
                : 'bg-[#0A0A0C]/50 border-white/[0.06] text-[#8E8E98]'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Selected Day Readout */}
      {activePoint && (
        <div className="flex items-center justify-between rounded-xl bg-[#0A0A0C] border border-white/[0.07] px-3 py-2 text-[12px] font-mono">
          <span className="text-[#8E8E98]">{activePoint.date}</span>
          <div className="flex items-center gap-2">
            {metric === 'energy' ? (
              <UnitDisplay type="energy" value={activePoint.energy_kcal} className="text-[12px]" />
            ) : (
              <span className="text-[#F5F5F7] font-semibold tabular-nums">
                {Math.round(getMetricVal(activePoint))}g
              </span>
            )}
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded ${
                getMetricPct(activePoint) >= 90 && getMetricPct(activePoint) <= 110
                  ? 'bg-[#B8FF3B]/15 text-[#B8FF3B]'
                  : getMetricPct(activePoint) > 110
                  ? 'bg-[#FF5A5F]/15 text-[#FF5A5F]'
                  : 'bg-[#00E5FF]/15 text-[#00E5FF]'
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
          {/* Baseline */}
          <line
            x1={0}
            y1={chartBottom}
            x2={svgW}
            y2={chartBottom}
            stroke="rgba(255,255,255,0.10)"
            strokeWidth="1"
          />

          {/* Target Reference Line */}
          <line
            x1={0}
            y1={targetY}
            x2={svgW}
            y2={targetY}
            stroke="rgba(255,255,255,0.32)"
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
                ? 'rgba(255,255,255,0.08)'
                : pct >= 90 && pct <= 110
                ? '#B8FF3B'
                : pct > 110
                ? '#FF5A5F'
                : '#00E5FF';

            const showLabel = days === 7 || idx % (days === 14 ? 2 : 5) === 0 || idx === series.length - 1;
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
                    fill={isSelected ? '#F5F5F7' : '#8E8E98'}
                    fontSize="8.5"
                    fontFamily="monospace"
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
