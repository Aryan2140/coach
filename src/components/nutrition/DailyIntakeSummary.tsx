'use client';

import React from 'react';
import { Flame, Plus } from 'lucide-react';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { accentColorVar } from '@/lib/accentColors';
import { buildMacroProgressBars, computeMacroPercent } from '@/lib/macroHelpers';
import type { ResolvedMacroTargets } from '@/lib/nutrition';
import type { CustomNutrientDefinition, MacroTotals } from '@/types/database';

export function DailyIntakeSummary({
  totals,
  resolvedTargets,
  customNutrients,
  onOpenSettings,
  onOpenQuickLog,
}: {
  totals: MacroTotals;
  resolvedTargets: ResolvedMacroTargets;
  customNutrients: CustomNutrientDefinition[];
  onOpenSettings: () => void;
  onOpenQuickLog: () => void;
}) {
  const energyPct = computeMacroPercent(totals.energy_kcal, resolvedTargets.energy_kcal);
  const bars = buildMacroProgressBars(totals, resolvedTargets, customNutrients);
  const coreBars = bars.slice(0, 3);
  const customBars = bars.slice(3);

  return (
    <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Flame className="w-4 h-4 text-danger shrink-0" />
          <span className="text-[13px] font-semibold text-muted">
            Today&apos;s Intake
          </span>
        </div>
        <span className="text-[12px] font-medium text-positive shrink-0 tabular-nums">
          Target{' '}
          <UnitDisplay
            type="energy"
            value={resolvedTargets.energy_kcal}
            className="text-[12px]"
          />
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          onClick={onOpenSettings}
          className="min-h-12 px-3.5 rounded-xl bg-canvas border border-line text-[12px] font-medium hover:border-line-strong transition-transform active:scale-95"
          style={{
            color: resolvedTargets.profileName
              ? accentColorVar(resolvedTargets.profileColor)
              : 'var(--text-muted)',
          }}
        >
          {resolvedTargets.profileName ?? 'Default Targets'} · Edit
        </button>

        <button
          type="button"
          onClick={onOpenQuickLog}
          className="min-h-12 px-3.5 rounded-xl bg-danger/15 border border-danger/40 text-danger text-[13px] font-medium inline-flex items-center gap-1.5 transition-transform active:scale-95"
        >
          <Plus className="w-4 h-4" />
          <span>Log</span>
        </button>
      </div>

      <div className="flex items-baseline justify-between">
        <UnitDisplay
          type="energy"
          value={totals.energy_kcal}
          primaryClassName="text-2xl font-semibold text-ink tabular-nums"
          secondaryClassName="text-sm text-muted tabular-nums"
        />
        <span className="text-[13px] font-medium text-muted tabular-nums">{energyPct}%</span>
      </div>

      <div className="h-1.5 rounded-full bg-canvas overflow-hidden border border-line">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${energyPct}%`, backgroundColor: 'var(--tone-sage)' }}
        />
      </div>

      <div className="grid grid-cols-3 gap-2">
        {coreBars.map((m) => (
          <div
            key={m.key}
            className="rounded-xl bg-canvas border border-line p-2.5 space-y-1.5"
          >
            <div className="flex items-center justify-between text-[11px] font-medium">
              <span style={{ color: m.color }}>{m.label}</span>
              <span className="text-muted tabular-nums">{m.pct}%</span>
            </div>
            <div className="text-[13px] font-semibold text-ink tabular-nums">
              {Math.round(m.val)}/{Math.round(m.target)}g
            </div>
            <div className="h-1 rounded-full bg-surface overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${m.pct}%`, backgroundColor: m.color }}
              />
            </div>
          </div>
        ))}
      </div>

      {customBars.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-0.5">
          {customBars.map((def) => (
            <div
              key={def.key}
              className="rounded-xl bg-canvas border border-line px-2.5 py-2 space-y-1"
            >
              <div className="flex items-center justify-between text-[11px] font-medium">
                <span className="text-muted truncate">{def.label}</span>
                <span className="text-ink tabular-nums">
                  {Math.round(def.val)}/{Math.round(def.target)}
                  {def.unit}
                </span>
              </div>
              <div className="h-1 rounded-full bg-surface overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${def.pct}%`, backgroundColor: def.color }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
