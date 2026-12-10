'use client';

import React, { useEffect, useState } from 'react';
import { Calculator, Calendar, RotateCcw, SlidersHorizontal, Trash2 } from 'lucide-react';
import { CustomNutrientsSection } from '@/components/nutrition/CustomNutrientsSection';
import { MacroInputsGrid } from '@/components/nutrition/MacroInputsGrid';
import { MacroProfilesSection } from '@/components/nutrition/MacroProfilesSection';
import { TdeeSetupModal } from '@/components/nutrition/TdeeSetupModal';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { CollapsibleSection } from '@/components/ui/CollapsibleSection';
import { hasAnyDefaultNutrition } from '@/lib/defaultProgramMeta';
import { displayEnergyFromKcal, kcalFromDisplayEnergy } from '@/lib/macroHelpers';
import { normalizeMacroSchedule } from '@/lib/nutrition';
import { createClient } from '@/lib/supabase/client';
import type { NutritionMode } from '@/types/database';

export function NutritionSettingsPanel() {
  const { preferences, updatePreferences } = usePreferences();
  const {
    userId,
    foodItems,
    meals,
    addNutritionBatch,
    removeNutritionBatch,
  } = useAppData();
  const schedule = normalizeMacroSchedule(preferences.macro_schedule);
  const customCount = (preferences.custom_nutrients ?? []).length;

  const [confirmDefaultsStep, setConfirmDefaultsStep] = useState(false);
  const [defaultsBusy, setDefaultsBusy] = useState(false);
  const [defaultsError, setDefaultsError] = useState<string | null>(null);
  const [tdeeOpen, setTdeeOpen] = useState(false);

  const hasDefaults = hasAnyDefaultNutrition(foodItems, meals);

  useEffect(() => {
    if (!confirmDefaultsStep) return;
    const id = window.setTimeout(() => setConfirmDefaultsStep(false), 4500);
    return () => window.clearTimeout(id);
  }, [confirmDefaultsStep]);

  const handleToggleDefaults = async () => {
    if (defaultsBusy || !userId) return;
    if (!confirmDefaultsStep) {
      setConfirmDefaultsStep(true);
      return;
    }

    setConfirmDefaultsStep(false);
    setDefaultsBusy(true);
    setDefaultsError(null);
    try {
      const supabase = createClient();
      const { removeDefaultNutritionForUser, seedDefaultNutritionForUser } =
        await import('@/lib/defaultPrograms');
      if (hasDefaults) {
        const { removedMealIds, removedFoodIds } =
          await removeDefaultNutritionForUser(supabase, userId, foodItems, meals);
        removeNutritionBatch(removedMealIds, removedFoodIds);
        await updatePreferences({ default_nutrition_dismissed: true });
      } else {
        const res = await seedDefaultNutritionForUser(
          supabase,
          userId,
          foodItems,
          meals
        );
        addNutritionBatch(res.createdFoodItems, res.importedMeals);
        await updatePreferences({ default_nutrition_dismissed: false });
      }
    } catch (err) {
      setDefaultsError(
        err instanceof Error
          ? err.message
          : 'Failed to update default nutrition.'
      );
    } finally {
      setDefaultsBusy(false);
    }
  };

  const displayEnergyTarget = displayEnergyFromKcal(
    preferences.daily_energy_target_kcal,
    preferences.primary_energy_unit
  );

  return (
    <div className="space-y-3.5">
      {/* 1. Primary Nutrition Mode & Default Daily Targets */}
      <section className="rounded-2xl bg-surface border border-line p-4 space-y-4">
        <h2 className="text-[13px] font-semibold text-muted">
          Nutrition Mode
        </h2>

        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { id: 'meal_plan', label: 'Meal Builder' },
              { id: 'overall_macros', label: 'Macros Only' },
            ] as { id: NutritionMode; label: string }[]
          ).map((opt) => {
            const active = preferences.nutrition_mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => void updatePreferences({ nutrition_mode: opt.id })}
                className={`min-h-12 px-3 rounded-xl border text-[13px] font-medium transition-colors active:scale-95 ${
                  active
                    ? 'bg-accent-tint border-accent/40 text-accent font-semibold'
                    : 'bg-control border-line text-muted hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[12px] font-semibold text-ink block">
                Default Targets
              </span>
              <span className="text-[11px] text-muted">Base daily goal</span>
            </div>
            <button
              type="button"
              onClick={() => setTdeeOpen(true)}
              className="h-9 px-3 rounded-xl bg-control border border-line hover:border-accent/45 text-[12px] font-semibold text-ink inline-flex items-center gap-1.5 transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Calculator className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
              <span>Recalculate from TDEE</span>
            </button>
          </div>

          <MacroInputsGrid
            primaryEnergyUnit={preferences.primary_energy_unit}
            energy={displayEnergyTarget}
            onEnergyChange={(val) =>
              void updatePreferences({
                daily_energy_target_kcal: kcalFromDisplayEnergy(
                  val,
                  preferences.primary_energy_unit
                ),
              })
            }
            protein={Number(preferences.daily_protein_target_g)}
            onProteinChange={(val) =>
              void updatePreferences({ daily_protein_target_g: val })
            }
            carbs={Number(preferences.daily_carbs_target_g)}
            onCarbsChange={(val) =>
              void updatePreferences({ daily_carbs_target_g: val })
            }
            fat={Number(preferences.daily_fat_target_g)}
            onFatChange={(val) => void updatePreferences({ daily_fat_target_g: val })}
            columnsClassName="grid-cols-2 sm:grid-cols-4"
            ariaLabelPrefix="Default"
            idPrefix="default"
            energyMax={200000}
            liveUpdate={false}
          />
        </div>
      </section>

      <TdeeSetupModal isOpen={tdeeOpen} onClose={() => setTdeeOpen(false)} />

      {/* Quick button with double confirmation to remove or re-add default nutrition */}
      <section className="rounded-2xl bg-surface border border-line p-4 space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-ink">
              Default Nutrition Library
            </p>
            <p className="text-[11px] text-muted">
              {hasDefaults
                ? '13 starter ingredients & 6 meals active'
                : 'Re-add the 13 starter ingredients & 6 meals'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {confirmDefaultsStep && (
              <button
                type="button"
                onClick={() => setConfirmDefaultsStep(false)}
                className="min-h-12 px-3 rounded-lg text-[12px] font-medium text-muted hover:text-ink"
              >
                Cancel
              </button>
            )}
            <button
              type="button"
              disabled={defaultsBusy}
              onClick={() => void handleToggleDefaults()}
              className={`min-h-12 px-3.5 rounded-xl border text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 ${
                confirmDefaultsStep
                  ? hasDefaults
                    ? 'border-danger bg-danger text-on-danger'
                    : 'border-accent bg-accent text-on-accent'
                  : hasDefaults
                    ? 'border-line bg-elevated text-muted hover:text-danger hover:border-danger/40'
                    : 'border-accent/40 bg-accent-soft text-accent hover:border-accent'
              }`}
            >
              {hasDefaults ? (
                <Trash2 className="w-3.5 h-3.5" />
              ) : (
                <RotateCcw className="w-3.5 h-3.5" />
              )}
              <span>
                {defaultsBusy
                  ? hasDefaults
                    ? 'Removing…'
                    : 'Adding…'
                  : confirmDefaultsStep
                    ? hasDefaults
                      ? 'Tap Again to Remove'
                      : 'Tap Again to Add'
                    : hasDefaults
                      ? 'Remove Default Nutrition'
                      : 'Add Default Nutrition'}
              </span>
            </button>
          </div>
        </div>
        {defaultsError && (
          <div className="rounded-xl bg-danger/10 border border-danger/35 px-3 py-2 text-[12px] text-danger">
            {defaultsError}
          </div>
        )}
      </section>

      {/* 2. Progressive Disclosure: Day-Specific Macro Profiles */}
      <CollapsibleSection
        title="Day Macro Profiles"
        summary={
          schedule.profiles.length > 0 ? `${schedule.profiles.length} active` : 'None'
        }
        icon={<Calendar className="w-4 h-4 text-positive shrink-0" />}
        defaultOpen={schedule.profiles.length > 0}
      >
        <MacroProfilesSection />
      </CollapsibleSection>

      {/* 3. Progressive Disclosure: Custom Nutrients / Micros */}
      <CollapsibleSection
        title="Custom Nutrients"
        summary={customCount > 0 ? `${customCount} tracked` : 'Off'}
        icon={<SlidersHorizontal className="w-4 h-4 text-accent shrink-0" />}
        defaultOpen={customCount > 0}
      >
        <CustomNutrientsSection />
      </CollapsibleSection>
    </div>
  );
}
