'use client';

import React from 'react';
import { Flame, Plus } from 'lucide-react';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { accentColorVar } from '@/lib/accentColors';
import { buildMacroProgressBars, computeMacroPercent } from '@/lib/macroHelpers';
import type { ResolvedMacroTargets } from '@/lib/nutrition';
import type { CustomNutrientDefinition, MacroTotals } from '@/types/database';

export function MacroProgressWidget({
  totals,
  resolvedTargets,
  customNutrients,
  onOpenLogMacros,
}: {
  totals: MacroTotals;
  resolvedTargets: ResolvedMacroTargets;
  customNutrients: CustomNutrientDefinition[];
  onOpenLogMacros: () => void;
}) {
  const energyPct = computeMacroPercent(
    totals.energy_kcal,
    resolvedTargets.energy_kcal
  );
  const bars = buildMacroProgressBars(totals, resolvedTargets, customNutrients);

  return (
    <section
      data-testid="widget-macro-progress"
      className="rounded-2xl bg-surface border border-line p-3.5 space-y-2 flex flex-col justify-between"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 min-w-0">
          <Flame className="w-3.5 h-3.5 text-tone-terracotta shrink-0" />
          <span className="text-[12px] font-medium text-muted">
            Daily Macros
          </span>
          {resolvedTargets.profileName && (
            <span
              className="px-2 py-0.5 rounded-md text-[11px] font-medium border border-line-strong truncate max-w-[110px]"
              style={{ color: accentColorVar(resolvedTargets.profileColor) }}
            >
              {resolvedTargets.profileName}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="text-[12px] text-muted flex items-baseline gap-1 tabular-nums">
            <UnitDisplay
              type="energy"
              value={totals.energy_kcal}
              primaryClassName="text-[12px] font-semibold text-ink tabular-nums"
              secondaryClassName="text-[11px] text-muted tabular-nums"
            />
            <span>/</span>
            <UnitDisplay
              type="energy"
              value={resolvedTargets.energy_kcal}
              primaryClassName="text-[11px] text-muted tabular-nums"
              secondaryClassName="text-[10px] text-muted/80 tabular-nums"
            />
          </div>
          <button
            type="button"
            onClick={onOpenLogMacros}
            aria-label="Quick log macros"
            className="min-h-12 -my-2 px-3 rounded-xl bg-elevated border border-line-strong text-ink text-[12px] font-semibold inline-flex items-center gap-1 hover:border-accent"
          >
            <Plus className="w-3.5 h-3.5 text-accent" />
            <span>Log</span>
          </button>
        </div>
      </div>

      <div className="h-1.5 rounded-full bg-elevated overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${energyPct}%`, backgroundColor: 'var(--tone-sage)' }}
        />
      </div>

      <div className="space-y-1.5 pt-0.5">
        {bars.map((m) => (
          <div key={m.key} className="space-y-0.5">
            <div className="flex items-center justify-between text-[12px] tabular-nums">
              <span className="text-muted truncate">{m.label}</span>
              <span className="text-ink shrink-0 font-medium">
                {Math.round(m.val)}
                <span className="text-muted font-normal">
                  /{Math.round(m.target)}
                  {m.unit}
                </span>
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-elevated overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${m.pct}%`, backgroundColor: m.color }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
