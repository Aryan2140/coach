'use client';

import React, { useMemo, useState } from 'react';
import { Check, Flame, Utensils } from 'lucide-react';
import { MacroInputsGrid } from '@/components/nutrition/MacroInputsGrid';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import {
  readClientMacroEstimateCache,
  writeClientMacroEstimateCache,
} from '@/lib/macroEstimateCache';
import {
  displayEnergyFromKcal,
  kcalFromDisplayEnergy,
  sanitizeMicrosRecord,
} from '@/lib/macroHelpers';
import {
  computeMealTotals,
  MEAL_SLOT_LABELS,
} from '@/lib/nutrition';
import { logCustomNutritionEntry } from '@/lib/nutritionMutations';
import { getTodayIsoDate } from '@/lib/schedule';
import { createClient } from '@/lib/supabase/client';
import type { Meal } from '@/types/database';

type NutritionSheetTab = 'saved' | 'custom' | 'describe' | 'totals';

interface BreakdownItem {
  item: string;
  portion: string;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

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
    useState<NutritionSheetTab>('describe');
  const [macroLabel, setMacroLabel] = useState('');
  const [macroEnergy, setMacroEnergy] = useState(500);
  const [macroProtein, setMacroProtein] = useState(40);
  const [macroCarbs, setMacroCarbs] = useState(50);
  const [macroFat, setMacroFat] = useState(15);
  const [macroMicros, setMacroMicros] = useState<Record<string, number>>({});
  const [macroEstimated, setMacroEstimated] = useState(false);
  const [mealDescription, setMealDescription] = useState('');
  const [estimating, setEstimating] = useState(false);
  const [estimateBreakdown, setEstimateBreakdown] = useState<BreakdownItem[]>([]);
  const [estimateFibre, setEstimateFibre] = useState<number>(0);
  const [hasEstimate, setHasEstimate] = useState(false);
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

  const applyEstimatePayload = (data: {
    meal_name?: string;
    kcal?: number;
    protein_g?: number;
    carbs_g?: number;
    fat_g?: number;
    fibre_g?: number;
    breakdown?: BreakdownItem[];
  }) => {
    setMacroLabel(data.meal_name || 'Estimated Meal');
    setMacroEnergy(
      displayEnergyFromKcal(
        Number(data.kcal) || 0,
        preferences.primary_energy_unit
      )
    );
    setMacroProtein(Number(data.protein_g) || 0);
    setMacroCarbs(Number(data.carbs_g) || 0);
    setMacroFat(Number(data.fat_g) || 0);
    setEstimateFibre(Number(data.fibre_g) || 0);
    setMacroMicros(
      Number(data.fibre_g) > 0 ? { fibre: Number(data.fibre_g) } : {}
    );
    setEstimateBreakdown(Array.isArray(data.breakdown) ? data.breakdown : []);
    setMacroEstimated(true);
    setHasEstimate(true);
  };

  const handleEstimateMacros = async () => {
    const trimmed = mealDescription.trim();
    if (!trimmed) {
      setError('Enter a meal description to estimate macros.');
      return;
    }

    const cached = readClientMacroEstimateCache(trimmed);
    if (cached) {
      setError(null);
      applyEstimatePayload(cached);
      return;
    }

    setEstimating(true);
    setError(null);
    try {
      const res = await fetch('/api/estimate-macros', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: trimmed }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(
          (data && typeof data.error === 'string' && data.error) ||
            'Unable to estimate macros right now. You can still log macros manually.'
        );
        return;
      }

      if (data && typeof data === 'object') {
        writeClientMacroEstimateCache(trimmed, data);
        applyEstimatePayload(data);
      }
    } catch {
      setError('Unable to estimate macros right now. You can still log macros manually.');
    } finally {
      setEstimating(false);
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
        {
          ...macroMicros,
          ...(nutritionTab === 'describe' && estimateFibre > 0
            ? { fibre: estimateFibre }
            : {}),
        },
        preferences.custom_nutrients ?? []
      );
      const defaultLabel =
        nutritionTab === 'totals'
          ? 'Daily Totals Adjustment'
          : nutritionTab === 'describe'
            ? 'Estimated Meal'
            : 'Custom Meal';

      const created = await logCustomNutritionEntry(supabase, userId, {
        logged_date: todayIso,
        entry_type: 'macro_log',
        label: macroLabel.trim() || defaultLabel,
        energy_kcal: baseKcal,
        protein_g: Math.max(0, macroProtein || 0),
        carbs_g: Math.max(0, macroCarbs || 0),
        fat_g: Math.max(0, macroFat || 0),
        micros,
        is_estimated: nutritionTab === 'describe' ? true : macroEstimated,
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
      <div className="grid grid-cols-4 rounded-xl bg-control border border-line p-1 gap-1">
        {(
          [
            { id: 'custom', label: 'Quick' },
            { id: 'describe', label: 'Describe' },
            { id: 'totals', label: 'Totals' },
            { id: 'saved', label: 'Saved' },
          ] as const
        ).map((tab) => {
          const active = nutritionTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setError(null);
                setNutritionTab(tab.id);
              }}
              className={`h-9 rounded-lg text-[12px] transition-colors touch-manipulation ${
                active
                  ? 'bg-surface border border-accent/40 text-accent font-semibold'
                  : 'border border-transparent text-muted font-medium hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-danger/10 border border-danger/35 px-3 py-2 text-[12px] text-danger"
        >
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
                className="w-full min-h-12 text-left rounded-xl bg-canvas border border-line hover:border-accent/45 p-3 flex items-center justify-between gap-2 transition-colors active:scale-[0.99] disabled:opacity-50"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Utensils className="w-3.5 h-3.5 text-accent shrink-0" />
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
                  <Check className="w-4 h-4 text-accent" />
                </div>
              </button>
            ))
          )}
        </div>
      ) : nutritionTab === 'describe' ? (
        <form onSubmit={handleQuickCustomNutrition} className="space-y-3">
          <div className="space-y-2">
            <label
              htmlFor="describe-meal-input"
              className="block text-[12px] font-medium text-muted"
            >
              Describe Meal
            </label>
            <textarea
              id="describe-meal-input"
              rows={2}
              maxLength={499}
              value={mealDescription}
              onChange={(e) => setMealDescription(e.target.value)}
              placeholder="200g chicken breast, 150g cooked basmati rice, 1 tbsp olive oil…"
              className="w-full rounded-xl bg-control border border-line px-3 py-2 text-[13px] text-ink placeholder:text-muted/70 focus:outline-none focus:border-accent resize-none"
            />
            <button
              type="button"
              disabled={estimating || !mealDescription.trim()}
              onClick={() => void handleEstimateMacros()}
              className="w-full h-10 rounded-xl bg-control border border-line hover:border-accent/45 text-ink text-[13px] font-semibold transition-colors disabled:opacity-50"
            >
              {estimating ? 'Estimating…' : 'Estimate Macros'}
            </button>
          </div>

          {hasEstimate && (
            <div className="space-y-3 pt-2 border-t border-line">
              {estimateBreakdown.length > 0 && (
                <div className="rounded-xl bg-control border border-line p-2.5 space-y-1.5 max-h-28 overflow-y-auto">
                  {estimateBreakdown.map((b, idx) => (
                    <div
                      key={`${b.item}-${idx}`}
                      className="flex items-center justify-between gap-2 text-[11px] tabular-nums"
                    >
                      <span className="text-ink truncate">
                        {b.item}{' '}
                        <span className="text-muted">({b.portion})</span>
                      </span>
                      <span className="text-muted shrink-0">
                        {b.kcal} kcal · P{b.protein_g} C{b.carbs_g} F{b.fat_g}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-xl bg-control border border-line px-3 py-2">
                <label
                  htmlFor="describe-meal-label"
                  className="block text-[11px] font-medium text-muted mb-0.5"
                >
                  Meal Name
                </label>
                <input
                  id="describe-meal-label"
                  type="text"
                  value={macroLabel}
                  onChange={(e) => setMacroLabel(e.target.value)}
                  maxLength={80}
                  className="w-full bg-transparent text-[14px] font-medium text-ink focus:outline-none"
                />
              </div>

              <MacroInputsGrid
                idPrefix="describe-nut"
                ariaLabelPrefix="Estimated meal"
                primaryEnergyUnit={preferences.primary_energy_unit}
                energy={macroEnergy}
                onEnergyChange={setMacroEnergy}
                protein={macroProtein}
                onProteinChange={setMacroProtein}
                carbs={macroCarbs}
                onCarbsChange={setMacroCarbs}
                fat={macroFat}
                onFatChange={setMacroFat}
              />

              <div className="flex items-center justify-between gap-3 rounded-xl bg-control border border-line px-3 h-11">
                <label
                  htmlFor="describe-fibre"
                  className="text-[12px] font-medium text-muted"
                >
                  Fibre (g)
                </label>
                <input
                  id="describe-fibre"
                  type="number"
                  inputMode="decimal"
                  step={0.1}
                  min={0}
                  value={estimateFibre}
                  onChange={(e) =>
                    setEstimateFibre(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-20 bg-transparent text-right text-[13px] font-semibold text-ink tabular-nums focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full h-12 rounded-xl bg-accent text-on-accent text-[14px] font-semibold hover:brightness-105 transition-transform active:scale-[0.99] disabled:opacity-60"
              >
                {saving ? 'Logging…' : 'Log Meal'}
              </button>
            </div>
          )}
        </form>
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
