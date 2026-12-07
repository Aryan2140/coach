'use client';

import React, { useMemo, useState } from 'react';
import { Check, Flame, Utensils } from 'lucide-react';
import { MacroInputsGrid } from '@/components/nutrition/MacroInputsGrid';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { kcalFromDisplayEnergy, sanitizeMicrosRecord } from '@/lib/macroHelpers';
import {
  computeMealTotals,
  MEAL_SLOT_LABELS,
} from '@/lib/nutrition';
import { logCustomNutritionEntry } from '@/lib/nutritionMutations';
import { getTodayIsoDate } from '@/lib/schedule';
import { createClient } from '@/lib/supabase/client';
import type { Meal } from '@/types/database';

type NutritionSheetTab = 'saved' | 'custom' | 'totals';

function QuickNutritionBody({
  defaultTab,
  onClose,
}: {
  defaultTab: NutritionSheetTab;
  onClose: () => void;
}) {
  const { userId, meals, mealIngredients, foodItems, upsertNutritionLog } =
    useAppData();
  const { preferences } = usePreferences();

  const [nutritionTab, setNutritionTab] =
    useState<NutritionSheetTab>(defaultTab);
  const [macroLabel, setMacroLabel] = useState('');
  const [macroEnergy, setMacroEnergy] = useState(500);
  const [macroProtein, setMacroProtein] = useState(40);
  const [macroCarbs, setMacroCarbs] = useState(50);
  const [macroFat, setMacroFat] = useState(15);
  const [macroMicros, setMacroMicros] = useState<Record<string, number>>({});
  const [macroEstimated, setMacroEstimated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const todayIso = getTodayIsoDate();

  const foodById = useMemo(
    () => new Map(foodItems.map((f) => [f.id, f])),
    [foodItems]
  );

  const mealSummaries = useMemo(
    () =>
      meals.map((meal) => {
        const ings = mealIngredients
          .filter((i) => i.meal_id === meal.id)
          .map((i) => ({
            quantity: Number(i.quantity) || 1,
            foodItem: foodById.get(i.food_item_id)!,
          }))
          .filter((i) => Boolean(i.foodItem));
        return {
          meal,
          totals: computeMealTotals(ings),
        };
      }),
    [foodById, mealIngredients, meals]
  );

  const handleQuickSavedMeal = async (
    meal: Meal,
    totals: ReturnType<typeof computeMealTotals>
  ) => {
    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const created = await logCustomNutritionEntry(supabase, userId, {
        logged_date: todayIso,
        entry_type: 'meal_log',
        meal_id: meal.id,
        label: meal.name,
        energy_kcal: totals.energy_kcal,
        protein_g: totals.protein_g,
        carbs_g: totals.carbs_g,
        fat_g: totals.fat_g,
        micros: totals.micros,
        is_estimated: false,
      });
      upsertNutritionLog(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log meal.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickCustomNutrition = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const baseKcal = kcalFromDisplayEnergy(
        macroEnergy,
        preferences.primary_energy_unit
      );
      const micros = sanitizeMicrosRecord(
        macroMicros,
        preferences.custom_nutrients ?? []
      );
      const defaultLabel =
        nutritionTab === 'totals' ? 'Daily Totals Adjustment' : 'Custom Meal';

      const created = await logCustomNutritionEntry(supabase, userId, {
        logged_date: todayIso,
        entry_type: 'macro_log',
        label: macroLabel.trim() || defaultLabel,
        energy_kcal: baseKcal,
        protein_g: Math.max(0, macroProtein || 0),
        carbs_g: Math.max(0, macroCarbs || 0),
        fat_g: Math.max(0, macroFat || 0),
        micros,
        is_estimated: macroEstimated,
      });

      upsertNutritionLog(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log macros.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="grid grid-cols-3 rounded-xl bg-canvas border border-line p-1 gap-1">
        <button
          type="button"
          onClick={() => setNutritionTab('custom')}
          className={`min-h-12 rounded-lg text-[12px] font-medium transition-transform active:scale-95 ${
            nutritionTab === 'custom'
              ? 'bg-danger text-on-danger font-semibold'
              : 'text-muted'
          }`}
        >
          Quick Meal
        </button>
        <button
          type="button"
          onClick={() => setNutritionTab('totals')}
          className={`min-h-12 rounded-lg text-[12px] font-medium transition-transform active:scale-95 ${
            nutritionTab === 'totals'
              ? 'bg-positive text-on-positive font-semibold'
              : 'text-muted'
          }`}
        >
          Add Totals
        </button>
        <button
          type="button"
          onClick={() => setNutritionTab('saved')}
          className={`min-h-12 rounded-lg text-[12px] font-medium transition-transform active:scale-95 ${
            nutritionTab === 'saved'
              ? 'bg-accent text-on-accent font-semibold'
              : 'text-muted'
          }`}
        >
          Saved ({mealSummaries.length})
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-danger/10 border border-danger/35 px-3 py-2 text-[12px] text-danger">
          {error}
        </div>
      )}

      {nutritionTab === 'saved' ? (
        <div className="space-y-2 max-h-[52dvh] overflow-y-auto pr-0.5">
          {mealSummaries.length === 0 ? (
            <div className="rounded-xl bg-canvas border border-dashed border-line-strong p-4 text-center text-[13px] text-muted">
              No saved meals yet. Build one in Nutrition.
            </div>
          ) : (
            mealSummaries.map(({ meal, totals }) => (
              <button
                key={meal.id}
                type="button"
                disabled={saving}
                onClick={() => handleQuickSavedMeal(meal, totals)}
                className="w-full min-h-12 text-left rounded-xl bg-canvas border border-line hover:border-positive/50 p-3 flex items-center justify-between gap-2 transition-colors active:scale-[0.99] disabled:opacity-50"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Utensils className="w-3.5 h-3.5 text-positive shrink-0" />
                    <span className="text-[14px] font-semibold text-ink truncate">
                      {meal.name}
                    </span>
                  </div>
                  <div className="text-[12px] text-muted mt-0.5 tabular-nums">
                    {MEAL_SLOT_LABELS[meal.meal_slot]} · P {Math.round(totals.protein_g)}g · C{' '}
                    {Math.round(totals.carbs_g)}g · F {Math.round(totals.fat_g)}g
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <UnitDisplay
                    type="energy"
                    value={totals.energy_kcal}
                    className="text-[12px]"
                  />
                  <Check className="w-4 h-4 text-positive" />
                </div>
              </button>
            ))
          )}
        </div>
      ) : (
        <form onSubmit={handleQuickCustomNutrition} className="space-y-3">
          {nutritionTab === 'custom' && (
            <div className="rounded-xl bg-canvas border border-line px-3 py-2.5 min-h-12">
              <label
                htmlFor="quick-nutrition-label"
                className="block text-[12px] font-medium text-muted mb-1"
              >
                Label
              </label>
              <input
                id="quick-nutrition-label"
                type="text"
                value={macroLabel}
                onChange={(e) => setMacroLabel(e.target.value)}
                placeholder="Post-workout shake"
                maxLength={80}
                className="w-full bg-transparent text-[14px] text-ink focus:outline-none"
              />
            </div>
          )}

          <MacroInputsGrid
            idPrefix="quick-nut"
            ariaLabelPrefix="Quick nutrition"
            primaryEnergyUnit={preferences.primary_energy_unit}
            energy={macroEnergy}
            onEnergyChange={setMacroEnergy}
            protein={macroProtein}
            onProteinChange={setMacroProtein}
            carbs={macroCarbs}
            onCarbsChange={setMacroCarbs}
            fat={macroFat}
            onFatChange={setMacroFat}
            customNutrients={preferences.custom_nutrients ?? []}
            microValues={macroMicros}
            onMicroChange={(key, val) =>
              setMacroMicros((prev) => ({ ...prev, [key]: val }))
            }
          />

          <label className="min-h-12 flex items-center gap-2.5 rounded-xl bg-canvas border border-line px-3.5 py-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={macroEstimated}
              onChange={(e) => setMacroEstimated(e.target.checked)}
              className="w-4 h-4 rounded accent-[var(--accent-coral)]"
            />
            <span className="text-[13px] text-ink">Estimated values</span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="w-full h-12 rounded-xl bg-positive text-on-positive text-[14px] font-semibold transition-transform active:scale-95 disabled:opacity-50"
          >
            {saving ? 'Logging…' : 'Log Entry'}
          </button>
        </form>
      )}
    </>
  );
}

export function QuickNutritionSheet({
  isOpen,
  openNonce,
  defaultTab,
  onClose,
}: {
  isOpen: boolean;
  openNonce: number;
  defaultTab: NutritionSheetTab;
  onClose: () => void;
}) {
  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Log Macros"
      subtitle={`Today · ${getTodayIsoDate()}`}
      icon={<Flame className="w-4 h-4 text-danger" />}
      bodyClassName="flex-1 overflow-y-auto p-4 space-y-4"
    >
      <QuickNutritionBody
        key={openNonce}
        defaultTab={defaultTab}
        onClose={onClose}
      />
    </ModalSheet>
  );
}
