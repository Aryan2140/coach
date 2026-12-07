'use client';

import React from 'react';
import { Calendar, SlidersHorizontal } from 'lucide-react';
import { CustomNutrientsSection } from '@/components/nutrition/CustomNutrientsSection';
import { MacroInputsGrid } from '@/components/nutrition/MacroInputsGrid';
import { MacroProfilesSection } from '@/components/nutrition/MacroProfilesSection';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { CollapsibleSection } from '@/components/ui/CollapsibleSection';
import { displayEnergyFromKcal, kcalFromDisplayEnergy } from '@/lib/macroHelpers';
import { normalizeMacroSchedule } from '@/lib/nutrition';
import type { NutritionMode } from '@/types/database';

export function NutritionSettingsPanel() {
  const { preferences, updatePreferences } = usePreferences();
  const schedule = normalizeMacroSchedule(preferences.macro_schedule);
  const customCount = (preferences.custom_nutrients ?? []).length;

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
                className={`min-h-12 px-3 rounded-xl border text-[13px] font-medium transition-all active:scale-95 ${
                  active
                    ? 'bg-secondary/15 border-secondary/50 text-ink'
                    : 'bg-canvas border-line text-muted'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-muted">
              Default Targets
            </span>
            <span className="text-[11px] text-muted">Base daily goal</span>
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
