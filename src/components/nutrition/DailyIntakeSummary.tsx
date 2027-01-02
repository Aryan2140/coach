'use client';

import React from 'react';
import { Flame, Plus } from 'lucide-react';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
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

  return (
    <section className="glass-card rounded-2xl p-4 space-y-3">
      {/* Top Row: Title + Quiet Profile Pill on left, + Log glass button on right */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Flame className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
          <h2 className="text-[14px] font-semibold text-ink shrink-0">
            Today&apos;s Intake
          </h2>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={`Edit macro profile: ${resolvedTargets.profileName ?? 'Default'}`}
            className="inline-flex items-center h-6 px-2.5 rounded-full bg-[var(--surface-recessed)] border border-[var(--border-hairline)] hover:border-line-strong text-[11px] font-medium text-muted hover:text-ink transition-colors truncate max-w-[132px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <span className="truncate">
              {resolvedTargets.profileName ?? 'Default'}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenQuickLog}
          aria-label="Quick log macros"
          className="h-9 px-3.5 rounded-full bg-accent text-on-accent text-[12px] font-semibold inline-flex items-center gap-1 shrink-0 hover:brightness-105 transition-transform active:scale-[0.98] touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Log</span>
        </button>
      </div>

      {/* Energy Progress */}
      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <UnitDisplay
            type="energy"
            value={totals.energy_kcal}
            primaryClassName="text-[24px] font-bold leading-none text-ink tabular-nums"
            secondaryClassName="text-[13px] text-muted tabular-nums"
          />
          <div className="flex items-baseline gap-1.5 text-[12px] text-muted tabular-nums shrink-0">
            <span>/</span>
            <UnitDisplay
              type="energy"
              value={resolvedTargets.energy_kcal}
              primaryClassName="text-[12px] font-medium text-muted tabular-nums"
              secondaryClassName="hidden"
            />
            <span className="text-ink font-semibold">· {energyPct}%</span>
          </div>
        </div>

        <div className="h-[6px] rounded-full bg-[var(--surface-recessed)] overflow-hidden">
          {totals.energy_kcal > 0 && (
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-300"
              style={{ width: `${Math.min(100, Math.max(3, energyPct))}%` }}
            />
          )}
        </div>
      </div>

      {/* Clean Flat Macro Grid (Protein, Carbs, Fat, Fibre / Custom) */}
      <div
        className={`grid gap-x-4 gap-y-3 pt-3 border-t border-[var(--border-hairline)] ${
          bars.length === 3 ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'
        }`}
      >
        {bars.map((m) => (
          <div key={m.key} className="space-y-1.5 min-w-0">
            <div className="flex items-center justify-between gap-1 text-[12px]">
              <span className="text-muted font-medium truncate">{m.label}</span>
              <span className="text-ink font-semibold tabular-nums shrink-0">
                {Math.round(m.val)}
                <span className="text-muted font-normal">
                  {' / '}
                  {Math.round(m.target)}
                  {m.unit}
                </span>
              </span>
            </div>
            <div className="h-[5px] rounded-full bg-[var(--surface-recessed)] overflow-hidden">
              {m.val > 0 && (
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-300"
                  style={{ width: `${Math.min(100, Math.max(3, m.pct))}%` }}
                />
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
