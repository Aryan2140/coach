'use client';

import React from 'react';
import { Edit3, Plus, Share2, Trash2, Utensils } from 'lucide-react';
import { OverflowMenu } from '@/components/ui/OverflowMenu';
import { SmartEmptyState } from '@/components/ui/SmartEmptyState';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { accentColorVar } from '@/lib/accentColors';
import { formatTimeShort, MEAL_SLOT_LABELS } from '@/lib/nutrition';
import type {
  MacroProfile,
  MacroTotals,
  Meal,
  MealSchedule,
} from '@/types/database';

export interface MealMetaItem {
  meal: Meal;
  schedule: MealSchedule | null;
  totals: MacroTotals;
}

export function SavedMealsTab({
  mealsWithMeta,
  macroProfiles,
  onNewMeal,
  onEditMeal,
  onDeleteMeal,
  onExportMeal,
  onOpenImport,
}: {
  mealsWithMeta: MealMetaItem[];
  macroProfiles: MacroProfile[];
  onNewMeal: () => void;
  onEditMeal: (meal: Meal) => void;
  onDeleteMeal: (mealId: string) => void;
  onExportMeal: (mealId: string) => void;
  onOpenImport: () => void;
}) {
  const profileById = new Map(macroProfiles.map((p) => [p.id, p]));

  return (
    <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-muted">
          Saved Meals ({mealsWithMeta.length})
        </span>
        <div className="flex items-center gap-2">
          <OverflowMenu
            ariaLabel="Meal import and export options"
            items={[
              {
                id: 'import-export',
                label: 'Import / Export JSON',
                icon: <Share2 className="w-3.5 h-3.5 text-positive" />,
                onSelect: onOpenImport,
              },
            ]}
          />
          <button
            type="button"
            onClick={onNewMeal}
            className="min-h-12 px-3.5 rounded-xl bg-positive text-on-positive text-[13px] font-semibold inline-flex items-center gap-1.5 transition-transform active:scale-95"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Meal</span>
          </button>
        </div>
      </div>

      {mealsWithMeta.length === 0 ? (
        <SmartEmptyState
          compact
          icon={<Utensils className="w-4 h-4" />}
          title="No meals yet"
          actions={[
            {
              label: 'New Meal',
              variant: 'secondary',
              icon: <Plus className="w-3.5 h-3.5" />,
              onClick: onNewMeal,
            },
            {
              label: 'Import JSON',
              variant: 'outline',
              icon: <Share2 className="w-3.5 h-3.5 text-positive" />,
              onClick: onOpenImport,
            },
          ]}
        />
      ) : (
        <div className="space-y-2.5">
          {mealsWithMeta.map(({ meal, schedule, totals }) => {
            const prof = meal.macro_profile_id
              ? profileById.get(meal.macro_profile_id)
              : undefined;

            return (
              <div
                key={meal.id}
                className="rounded-xl bg-canvas border border-line p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[14px] font-semibold text-ink truncate">
                      {meal.name}
                    </span>
                    {prof && (
                      <span
                        className="px-2 py-0.5 rounded-md border border-line-strong text-[11px] font-medium shrink-0"
                        style={{ color: accentColorVar(prof.color) }}
                      >
                        {prof.name}
                      </span>
                    )}
                  </div>
                  <div className="text-[12px] text-muted mt-0.5 tabular-nums">
                    {MEAL_SLOT_LABELS[meal.meal_slot]}
                    {schedule?.scheduled_time
                      ? ` · ${formatTimeShort(schedule.scheduled_time)}`
                      : ''}{' '}
                    · P {Math.round(totals.protein_g)}g C {Math.round(totals.carbs_g)}g F{' '}
                    {Math.round(totals.fat_g)}g
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <UnitDisplay
                    type="energy"
                    value={totals.energy_kcal}
                    className="text-[12px]"
                  />
                  <OverflowMenu
                    ariaLabel={`Actions for ${meal.name}`}
                    items={[
                      {
                        id: 'edit',
                        label: 'Edit Meal',
                        icon: <Edit3 className="w-3.5 h-3.5" />,
                        onSelect: () => onEditMeal(meal),
                      },
                      {
                        id: 'export',
                        label: 'Export JSON',
                        icon: <Share2 className="w-3.5 h-3.5 text-positive" />,
                        onSelect: () => onExportMeal(meal.id),
                      },
                      {
                        id: 'delete',
                        label: 'Delete Meal',
                        icon: <Trash2 className="w-3.5 h-3.5" />,
                        tone: 'danger',
                        onSelect: () => onDeleteMeal(meal.id),
                      },
                    ]}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
