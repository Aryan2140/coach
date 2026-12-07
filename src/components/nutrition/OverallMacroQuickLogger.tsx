'use client';

import React, { useState } from 'react';
import { MacroInputsGrid } from '@/components/nutrition/MacroInputsGrid';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { kcalFromDisplayEnergy, sanitizeMicrosRecord } from '@/lib/macroHelpers';
import { logCustomNutritionEntry } from '@/lib/nutritionMutations';
import { createClient } from '@/lib/supabase/client';
import type { NutritionLog } from '@/types/database';

export function OverallMacroQuickLogger({
  userId,
  todayStr,
  onLogged,
  onError,
}: {
  userId: string;
  todayStr: string;
  onLogged: (created: NutritionLog) => void;
  onError: (message: string | null) => void;
}) {
  const { preferences } = usePreferences();

  const [entryMode, setEntryMode] = useState<'meal' | 'totals'>('meal');
  const [quickLabel, setQuickLabel] = useState('');
  const [quickEnergy, setQuickEnergy] = useState(500);
  const [quickProtein, setQuickProtein] = useState(40);
  const [quickCarbs, setQuickCarbs] = useState(50);
  const [quickFat, setQuickFat] = useState(15);
  const [quickMicros, setQuickMicros] = useState<Record<string, number>>({});
  const [quickEstimated, setQuickEstimated] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    onError(null);
    try {
      const supabase = createClient();
      const baseKcal = kcalFromDisplayEnergy(
        quickEnergy,
        preferences.primary_energy_unit
      );
      const micros = sanitizeMicrosRecord(
        quickMicros,
        preferences.custom_nutrients ?? []
      );

      const created = await logCustomNutritionEntry(supabase, userId, {
        logged_date: todayStr,
        entry_type: 'macro_log',
        label:
          entryMode === 'totals'
            ? 'Daily Macro Adjustment'
            : quickLabel.trim() || 'Quick Meal Entry',
        energy_kcal: baseKcal,
        protein_g: Math.max(0, quickProtein || 0),
        carbs_g: Math.max(0, quickCarbs || 0),
        fat_g: Math.max(0, quickFat || 0),
        micros,
        is_estimated: quickEstimated,
      });

      onLogged(created);
      setQuickLabel('');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to log entry.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-muted">
          Fast Macro Logger
        </span>
        <div className="inline-flex rounded-xl bg-canvas border border-line p-0.5 gap-0.5">
          <button
            type="button"
            onClick={() => setEntryMode('meal')}
            className={`min-h-12 px-3 rounded-lg text-[12px] font-medium transition-transform active:scale-95 ${
              entryMode === 'meal'
                ? 'bg-danger text-on-danger font-semibold'
                : 'text-muted'
            }`}
          >
            Quick Meal
          </button>
          <button
            type="button"
            onClick={() => setEntryMode('totals')}
            className={`min-h-12 px-3 rounded-lg text-[12px] font-medium transition-transform active:scale-95 ${
              entryMode === 'totals'
                ? 'bg-positive text-on-positive font-semibold'
                : 'text-muted'
            }`}
          >
            Add Totals
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-2.5">
        {entryMode === 'meal' && (
          <input
            type="text"
            value={quickLabel}
            onChange={(e) => setQuickLabel(e.target.value)}
            placeholder="Meal name (e.g. Steak & Potatoes)"
            className="w-full h-12 px-3.5 rounded-xl bg-canvas border border-line text-[14px] text-ink placeholder:text-muted/60 focus:outline-none focus:border-danger"
          />
        )}

        <MacroInputsGrid
          primaryEnergyUnit={preferences.primary_energy_unit}
          energy={quickEnergy}
          onEnergyChange={setQuickEnergy}
          protein={quickProtein}
          onProteinChange={setQuickProtein}
          carbs={quickCarbs}
          onCarbsChange={setQuickCarbs}
          fat={quickFat}
          onFatChange={setQuickFat}
          customNutrients={preferences.custom_nutrients ?? []}
          microValues={quickMicros}
          onMicroChange={(k, v) =>
            setQuickMicros((prev) => ({ ...prev, [k]: v }))
          }
          columnsClassName="grid-cols-2 sm:grid-cols-4"
          ariaLabelPrefix="Fast"
        />

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setQuickEstimated((p) => !p)}
            className={`min-h-12 px-4 rounded-xl border text-[12px] font-medium transition-transform active:scale-95 ${
              quickEstimated
                ? 'bg-positive/10 border-positive/45 text-positive'
                : 'bg-canvas border-line text-muted'
            }`}
          >
            {quickEstimated ? 'Estimated' : 'Exact'}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 min-h-12 rounded-xl bg-danger text-on-danger text-[14px] font-semibold transition-transform active:scale-95"
          >
            {saving ? 'Logging…' : 'Log Entry'}
          </button>
        </div>
      </form>
    </section>
  );
}
