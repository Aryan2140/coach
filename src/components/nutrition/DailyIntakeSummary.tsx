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

  return (
    <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
      {/* Top Row: Title + Active Profile Pill on left, 36px + Log secondary button on right */}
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
            className="inline-flex items-center gap-1.5 h-6 px-2 rounded-md bg-control border border-line hover:border-line-strong text-[11px] font-medium text-muted hover:text-ink transition-colors truncate max-w-[132px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {resolvedTargets.profileName && (
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{
                  backgroundColor: accentColorVar(resolvedTargets.profileColor),
                }}
              />
            )}
            <span className="truncate">
              {resolvedTargets.profileName ?? 'Default'}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenQuickLog}
          aria-label="Quick log macros"
          className="h-9 px-3 rounded-xl bg-control border border-line hover:border-line-strong text-ink text-[12px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Plus className="w-3.5 h-3.5 text-muted" aria-hidden="true" />
          <span>Log</span>
        </button>
      </div>

      {/* Energy Progress */}
      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <UnitDisplay
            type="energy"
            value={totals.energy_kcal}
            primaryClassName="text-[24px] font-semibold leading-none text-ink tabular-nums"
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

        <div className="h-1.5 rounded-full bg-control overflow-hidden">
          <div
            className="h-full rounded-full transition-[width] duration-300"
            style={{ width: `${energyPct}%`, backgroundColor: 'var(--tone-sage)' }}
          />
        </div>
      </div>

      {/* Clean Flat Macro Grid (Protein, Carbs, Fat, Fibre / Custom) */}
      <div
        className={`grid gap-x-4 gap-y-3 pt-3 border-t border-line ${
          bars.length === 3 ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'
        }`}
      >
        {bars.map((m) => (
          <div key={m.key} className="space-y-1.5 min-w-0">
            <div className="flex items-center justify-between gap-1 text-[12px]">
              <span className="inline-flex items-center gap-1.5 text-muted font-medium truncate">
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: m.color }}
                />
                <span className="truncate">{m.label}</span>
              </span>
              <span className="text-ink font-semibold tabular-nums shrink-0">
                {Math.round(m.val)}
                <span className="text-muted font-normal">
                  /{Math.round(m.target)}
                  {m.unit}
                </span>
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-control overflow-hidden">
              <div
                className="h-full rounded-full transition-[width] duration-300"
                style={{ width: `${m.pct}%`, backgroundColor: m.color }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
