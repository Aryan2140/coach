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
  hideLogButton = false,
}: {
  totals: MacroTotals;
  resolvedTargets: ResolvedMacroTargets;
  customNutrients: CustomNutrientDefinition[];
  onOpenLogMacros: () => void;
  hideLogButton?: boolean;
}) {
  const energyPct = computeMacroPercent(
    totals.energy_kcal,
    resolvedTargets.energy_kcal
  );
  const bars = buildMacroProgressBars(totals, resolvedTargets, customNutrients);
  const coreBars = bars.slice(0, 3);
  const customBars = bars.slice(3);

  return (
    <section
      data-testid="widget-macro-progress"
      className="rounded-2xl bg-surface border border-line p-4 space-y-2.5 flex flex-col justify-between"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Flame className="w-3.5 h-3.5 text-muted shrink-0" aria-hidden="true" />
          <span className="text-[12px] font-medium text-muted shrink-0">
            Daily Macros
          </span>
          {resolvedTargets.profileName && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-accent-tint border border-accent/30 text-[11px] font-medium text-accent truncate max-w-[116px]">
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{
                  backgroundColor: accentColorVar(resolvedTargets.profileColor),
                }}
              />
              <span className="truncate">{resolvedTargets.profileName}</span>
            </span>
          )}
        </div>

        {!hideLogButton && (
          <button
            type="button"
            onClick={onOpenLogMacros}
            aria-label="Quick log macros"
            className="h-9 px-3 rounded-xl bg-control border border-line text-ink text-[12px] font-semibold inline-flex items-center gap-1 hover:border-accent/45 transition-colors touch-manipulation shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Plus className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
            <span>Log</span>
          </button>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2 whitespace-nowrap">
          <UnitDisplay
            type="energy"
            value={totals.energy_kcal}
            className="whitespace-nowrap !flex-nowrap"
            primaryClassName="text-[16px] font-semibold text-ink tabular-nums"
            secondaryClassName="text-[12px] text-muted tabular-nums"
          />
          <span className="text-[11px] text-muted tabular-nums shrink-0 flex items-baseline gap-1">
            <span>/</span>
            <UnitDisplay
              type="energy"
              value={resolvedTargets.energy_kcal}
              className="whitespace-nowrap !flex-nowrap"
              primaryClassName="text-[11px] font-medium text-muted tabular-nums"
              secondaryClassName="text-[10px] text-muted/80 tabular-nums"
            />
          </span>
        </div>

        <div className="h-1.5 rounded-full bg-control overflow-hidden">
          <div
            className="h-full rounded-full transition-[width] duration-300"
            style={{ width: `${energyPct}%`, backgroundColor: 'var(--tone-sage)' }}
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5 pt-0.5">
        {coreBars.map((m) => (
          <div key={m.key} className="space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-1 text-[11px] tabular-nums">
              <span className="text-muted truncate">{m.label}</span>
              <span className="text-ink font-semibold shrink-0">
                {Math.round(m.val)}
                <span className="text-muted font-normal">/{Math.round(m.target)}</span>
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

      {customBars.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 border-t border-line text-[11px] tabular-nums">
          {customBars.map((m) => (
            <span key={m.key} className="text-muted">
              {m.label}{' '}
              <strong className="text-ink font-semibold">
                {Math.round(m.val)}
              </strong>
              /{Math.round(m.target)}
              {m.unit}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
