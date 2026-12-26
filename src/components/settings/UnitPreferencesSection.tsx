'use client';

import React from 'react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { normalizeExerciseWeightModes, normalizeWeightMode } from '@/lib/units';
import type { WeightMode } from '@/types/database';

export function UnitPreferencesSection() {
  const { preferences, updatePreferences } = usePreferences();

  const massMode: 'kg' | 'lbs' | 'both' =
    preferences.show_kg && preferences.show_lbs
      ? 'both'
      : preferences.show_lbs
      ? 'lbs'
      : 'kg';

  const energyMode: 'kcal' | 'kj' | 'both' =
    preferences.show_kcal && preferences.show_kj
      ? 'both'
      : preferences.show_kj
      ? 'kj'
      : 'kcal';

  const weightMode: WeightMode = normalizeWeightMode(preferences.weight_mode);
  const exerciseOverrides = normalizeExerciseWeightModes(preferences.exercise_weight_modes);
  const overrideCount = Object.keys(exerciseOverrides).length;

  const setMassMode = async (mode: 'kg' | 'lbs' | 'both') => {
    if (mode === 'kg') {
      await updatePreferences({ show_kg: true, show_lbs: false, primary_mass_unit: 'kg' });
    } else if (mode === 'lbs') {
      await updatePreferences({ show_kg: false, show_lbs: true, primary_mass_unit: 'lbs' });
    } else {
      await updatePreferences({ show_kg: true, show_lbs: true });
    }
  };

  const setEnergyMode = async (mode: 'kcal' | 'kj' | 'both') => {
    if (mode === 'kcal') {
      await updatePreferences({
        show_kcal: true,
        show_kj: false,
        primary_energy_unit: 'kcal',
      });
    } else if (mode === 'kj') {
      await updatePreferences({ show_kcal: false, show_kj: true, primary_energy_unit: 'kj' });
    } else {
      await updatePreferences({ show_kcal: true, show_kj: true });
    }
  };

  return (
    <div className="space-y-3.5">
      <section className="rounded-2xl bg-surface border border-line p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[13px] font-semibold text-ink">
            Units &amp; Display
          </h2>
          <span className="text-[12px] font-medium text-accent tabular-nums">
            1 kcal = 4.184 kJ
          </span>
        </div>

        {/* Weight Structure: Exact Weight vs Plate Number */}
        <div className="rounded-xl bg-elevated border border-line p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-ink">Weight Structure</span>
            <span className="text-[12px] font-semibold text-accent tabular-nums">
              {weightMode === 'plate' ? 'Plate 1, 2, 3…' : preferences.primary_mass_unit}
            </span>
          </div>

          <div
            role="group"
            aria-label="Default weight structure"
            className="relative grid grid-cols-2 p-1 rounded-xl bg-surface border border-line"
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-lg bg-accent-tint border border-accent/45 transition-transform duration-200 ease-out motion-reduce:transition-none ${
                weightMode === 'plate' ? 'translate-x-full' : 'translate-x-0'
              }`}
            />
            <button
              type="button"
              data-testid="weight-mode-mass-btn"
              aria-pressed={weightMode === 'mass'}
              onClick={() => void updatePreferences({ weight_mode: 'mass' })}
              className={`relative z-10 h-10 rounded-lg text-[12.5px] transition-colors ${
                weightMode === 'mass'
                  ? 'text-accent font-semibold'
                  : 'text-muted font-medium hover:text-ink'
              }`}
            >
              Exact Weight
            </button>
            <button
              type="button"
              data-testid="weight-mode-plate-btn"
              aria-pressed={weightMode === 'plate'}
              onClick={() => void updatePreferences({ weight_mode: 'plate' })}
              className={`relative z-10 h-10 rounded-lg text-[12.5px] transition-colors ${
                weightMode === 'plate'
                  ? 'text-accent font-semibold'
                  : 'text-muted font-medium hover:text-ink'
              }`}
            >
              Plate # (1, 2, 3)
            </button>
          </div>

          <p className="text-[11.5px] text-muted leading-snug">
            Sets your default weight picker. You can switch any exercise individually during a workout and both histories stay saved.
          </p>

          {overrideCount > 0 && (
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-line">
              <span className="text-[11.5px] text-muted tabular-nums">
                {overrideCount} custom {overrideCount === 1 ? 'exercise' : 'exercises'} overridden
              </span>
              <button
                type="button"
                onClick={() => void updatePreferences({ exercise_weight_modes: {} })}
                className="h-7 px-2.5 rounded-lg bg-surface border border-line text-[11.5px] font-medium text-accent hover:border-accent/45 transition-colors"
              >
                Reset
              </button>
            </div>
          )}
        </div>

        {/* Mass Units */}
        <div className="rounded-xl bg-elevated border border-line p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-ink">Mass</span>
            <UnitDisplay type="mass" value={100} className="text-[13px]" />
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'kg', label: 'kg Only' },
                { id: 'lbs', label: 'lbs Only' },
                { id: 'both', label: 'Both' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={massMode === opt.id}
                onClick={() => void setMassMode(opt.id)}
                className={`h-12 rounded-xl border text-[13px] font-medium transition-colors ${
                  massMode === opt.id
                    ? 'bg-accent-tint border-accent/50 text-accent font-semibold'
                    : 'bg-surface border-line text-muted hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {preferences.show_kg && preferences.show_lbs && (
            <div className="flex items-center justify-between pt-0.5">
              <span className="text-[12px] text-muted">Primary Input</span>
              <div className="inline-flex rounded-xl bg-surface border border-line p-0.5">
                {(['kg', 'lbs'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    aria-pressed={preferences.primary_mass_unit === u}
                    onClick={() => void updatePreferences({ primary_mass_unit: u })}
                    className={`min-h-12 min-w-12 px-3 rounded-lg text-[12px] font-medium ${
                      preferences.primary_mass_unit === u
                        ? 'bg-accent text-on-accent font-semibold'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Energy Units */}
        <div className="rounded-xl bg-elevated border border-line p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-ink">Energy</span>
            <UnitDisplay type="energy" value={2400} className="text-[13px]" />
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'kcal', label: 'kcal Only' },
                { id: 'kj', label: 'kJ Only' },
                { id: 'both', label: 'Both' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={energyMode === opt.id}
                onClick={() => void setEnergyMode(opt.id)}
                className={`h-12 rounded-xl border text-[13px] font-medium transition-colors ${
                  energyMode === opt.id
                    ? 'bg-accent-tint border-accent/50 text-accent font-semibold'
                    : 'bg-surface border-line text-muted hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {preferences.show_kcal && preferences.show_kj && (
            <div className="flex items-center justify-between pt-0.5">
              <span className="text-[12px] text-muted">Primary Input</span>
              <div className="inline-flex rounded-xl bg-surface border border-line p-0.5">
                {(['kcal', 'kj'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    aria-pressed={preferences.primary_energy_unit === u}
                    onClick={() => void updatePreferences({ primary_energy_unit: u })}
                    className={`min-h-12 min-w-12 px-3 rounded-lg text-[12px] font-medium ${
                      preferences.primary_energy_unit === u
                        ? 'bg-positive text-on-positive font-semibold'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    {u === 'kj' ? 'kJ' : 'kcal'}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
