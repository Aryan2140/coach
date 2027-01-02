'use client';

import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Flame, Plus } from 'lucide-react';
import { useOptionalPreferences } from '@/components/providers/PreferencesProvider';
import { buildMacroProgressBars, computeMacroPercent } from '@/lib/macroHelpers';
import type { ResolvedMacroTargets } from '@/lib/nutrition';
import {
  DEFAULT_UNIT_PREFERENCES,
  formatNumber,
  getEnergyParts,
} from '@/lib/units';
import type { CustomNutrientDefinition, MacroTotals } from '@/types/database';

const RING_RADIUS = 49;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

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
  const prefersReducedMotion = Boolean(useReducedMotion());
  const ctx = useOptionalPreferences();
  const unitPrefs = ctx?.preferences ?? DEFAULT_UNIT_PREFERENCES;
  const [showRemaining, setShowRemaining] = useState(false);

  const energyPct = computeMacroPercent(
    totals.energy_kcal,
    resolvedTargets.energy_kcal
  );
  const clampedFraction = Math.min(1, Math.max(0, energyPct / 100));
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - clampedFraction);

  const consumedParts = getEnergyParts(totals.energy_kcal, unitPrefs, 0);
  const targetParts = getEnergyParts(resolvedTargets.energy_kcal, unitPrefs, 0);
  const diffKcal = resolvedTargets.energy_kcal - totals.energy_kcal;
  const isOver = diffKcal < 0;
  const remainingParts = getEnergyParts(Math.abs(diffKcal), unitPrefs, 0);

  const primaryConsumed = consumedParts[0];
  const primaryTarget = targetParts[0];
  const primaryRemaining = remainingParts[0];
  const secondaryConsumed = consumedParts[1] ?? null;
  const secondaryTarget = targetParts[1] ?? null;
  const secondaryRemaining = remainingParts[1] ?? null;

  const bars = buildMacroProgressBars(totals, resolvedTargets, customNutrients);

  return (
    <section
      data-testid="widget-macro-progress"
      className="grid grid-cols-[46fr_54fr] gap-2.5 sm:gap-3 items-stretch"
    >
      {/* Left Bento Tile: Daily Macros + Tag + Interactive Calorie Ring + Secondary Energy */}
      <div className="glass-card rounded-[24px] p-3 flex flex-col items-center justify-between gap-1.5 min-w-0">
        <div className="w-full flex flex-wrap items-center gap-x-1.5 gap-y-1 min-w-0">
          <div className="flex items-center gap-1 min-w-0 shrink-0">
            <Flame className="w-3.5 h-3.5 text-muted shrink-0" aria-hidden="true" />
            <span className="text-[11.5px] font-medium text-muted leading-none">
              Daily Macros
            </span>
          </div>
          {resolvedTargets.profileName && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full glass-button text-[10px] font-medium text-ink/85 truncate max-w-full leading-none">
              {resolvedTargets.profileName}
            </span>
          )}
        </div>

        {/* Circular SVG Calorie Ring — recessed glossy dark glass track, tap to toggle consumed / remaining */}
        <motion.button
          type="button"
          onClick={() => setShowRemaining((prev) => !prev)}
          aria-pressed={showRemaining}
          aria-label={
            showRemaining
              ? `Showing remaining energy: ${primaryRemaining.value} ${primaryRemaining.unit} ${isOver ? 'over' : 'left'}. Tap to show consumed.`
              : `Showing consumed energy: ${primaryConsumed.value} of ${primaryTarget.value} ${primaryTarget.unit}. Tap to show remaining.`
          }
          whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 520, damping: 24, mass: 0.7 }}
          className="relative flex items-center justify-center rounded-full shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent touch-manipulation"
        >
          <svg
            viewBox="0 0 120 120"
            className="w-[104px] h-[104px] sm:w-[112px] sm:h-[112px] -rotate-90"
            aria-hidden="true"
          >
            {/* Outer subtle specular rim highlight for recessed glass well */}
            <circle
              cx="60"
              cy="60"
              r={RING_RADIUS + 4.2}
              fill="none"
              stroke="rgba(255, 255, 255, 0.08)"
              strokeWidth="1"
            />
            {/* Recessed glossy dark glass track */}
            <circle
              cx="60"
              cy="60"
              r={RING_RADIUS}
              fill="none"
              stroke="var(--ring-track)"
              strokeWidth="8"
            />
            {/* Inner recessed rim shadow */}
            <circle
              cx="60"
              cy="60"
              r={RING_RADIUS - 4.2}
              fill="none"
              stroke="rgba(255, 255, 255, 0.05)"
              strokeWidth="0.9"
            />
            {/* Render theme-accent progress arc ONLY when progress > 0 (zero fake coloured sliver at 0) */}
            {totals.energy_kcal > 0 && (
              <motion.circle
                cx="60"
                cy="60"
                r={RING_RADIUS}
                fill="none"
                stroke={isOver ? 'var(--accent-coral)' : 'var(--accent-primary)'}
                strokeWidth="7.5"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                style={{
                  filter: isOver
                    ? undefined
                    : 'drop-shadow(0 0 5px color-mix(in oklab, var(--accent-primary) 42%, transparent))',
                }}
                initial={
                  prefersReducedMotion
                    ? { strokeDashoffset }
                    : { strokeDashoffset: RING_CIRCUMFERENCE }
                }
                animate={{ strokeDashoffset }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              />
            )}
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2 pointer-events-none tabular-nums">
            <span
              className={`text-[23px] sm:text-[25px] font-bold leading-none tracking-tight ${
                showRemaining && isOver ? 'text-danger' : 'text-ink'
              }`}
            >
              {showRemaining
                ? `${isOver ? '+' : ''}${primaryRemaining.value}`
                : primaryConsumed.value}
            </span>
            <span className="text-[10px] sm:text-[10.5px] text-muted mt-1 leading-none">
              {showRemaining
                ? `${primaryRemaining.unit} ${isOver ? 'over' : 'left'}`
                : `/ ${primaryTarget.value} ${primaryTarget.unit}`}
            </span>
          </div>
        </motion.button>

        {/* Secondary Energy Readout (e.g. 0 / 9,552 kJ) */}
        <div className="text-[11px] text-muted tabular-nums text-center leading-tight truncate max-w-full">
          {secondaryConsumed && secondaryTarget && secondaryRemaining ? (
            showRemaining ? (
              <span className={isOver ? 'text-danger font-medium' : ''}>
                <span className={isOver ? 'font-semibold' : 'font-semibold text-ink'}>
                  {isOver ? '+' : ''}
                  {secondaryRemaining.value}
                </span>{' '}
                {secondaryRemaining.unit} {isOver ? 'over' : 'left'}
              </span>
            ) : (
              <span>
                <span className="font-semibold text-ink">
                  {secondaryConsumed.value}
                </span>
                {' / '}
                {secondaryTarget.value} {secondaryTarget.unit}
              </span>
            )
          ) : showRemaining ? (
            <span>Tap for consumed</span>
          ) : (
            <span>{formatNumber(energyPct, 0)}% of goal</span>
          )}
        </div>
      </div>

      {/* Right Bento Tile: + Log Button & Evenly Spaced Macro Progress Rows */}
      <div className="glass-card rounded-[24px] p-3 flex flex-col justify-between gap-2 min-w-0">
        {!hideLogButton && (
          <div className="flex justify-end">
            <motion.button
              type="button"
              onClick={onOpenLogMacros}
              aria-label="Quick log macros"
              whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 520, damping: 24, mass: 0.7 }}
              className="h-8 min-h-[34px] -my-0.5 px-3 rounded-full glass-button text-ink text-[12px] font-semibold inline-flex items-center gap-1 hover:border-line-strong touch-manipulation shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Plus className="w-3.5 h-3.5 text-ink" aria-hidden="true" />
              <span>Log</span>
            </motion.button>
          </div>
        )}

        <div className="flex-1 flex flex-col justify-between gap-2.5">
          {bars.map((m) => (
            <div key={m.key} className="min-w-0">
              <div className="flex items-baseline justify-between gap-1.5 text-[11.5px] leading-tight">
                <span className="font-medium text-muted truncate">{m.label}</span>
                <span className="tabular-nums shrink-0 whitespace-nowrap">
                  <span className="font-semibold text-ink">{Math.round(m.val)}</span>
                  <span className="text-muted">
                    {' / '}
                    {Math.round(m.target)}
                    {m.unit}
                  </span>
                </span>
              </div>
              <div className="h-[6px] rounded-full glass-track overflow-hidden mt-1">
                {m.val > 0 && (
                  <div
                    className="h-full rounded-full bg-accent transition-[width] duration-500 ease-out"
                    style={{
                      width: `${Math.min(100, Math.max(3, m.pct))}%`,
                      boxShadow:
                        '0 0 8px color-mix(in oklab, var(--accent-primary) 42%, transparent)',
                    }}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
