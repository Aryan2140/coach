'use client';

import React, { useState } from 'react';
import { MacroProgressWidget } from '@/components/home/MacroProgressWidget';
import { NextMealWidget } from '@/components/home/NextMealWidget';
import type { ResolvedMacroTargets, ScheduledMealItem } from '@/lib/nutrition';
import type { MacroTotals } from '@/types/database';

const DEMO_FOOD_BASE = {
  user_id: 'demo',
  brand: null,
  serving_size: 1,
  serving_unit: 'serving',
  energy_kcal: 0,
  protein_g: 0,
  carbs_g: 0,
  fat_g: 0,
  micros: {},
  is_archived: false,
  created_at: '2026-12-20T00:00:00Z',
  updated_at: '2026-12-20T00:00:00Z',
};

const DEMO_NEXT_MEAL: ScheduledMealItem = {
  meal: {
    id: 'demo-high-protein-lunch',
    user_id: 'demo',
    name: 'High Protein Lunch',
    meal_slot: 'lunch',
    notes: null,
    is_archived: false,
    created_at: '2026-12-20T00:00:00Z',
    updated_at: '2026-12-20T00:00:00Z',
  },
  schedule: {
    id: 'demo-schedule-lunch',
    user_id: 'demo',
    meal_id: 'demo-high-protein-lunch',
    recurrence_type: 'daily',
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    interval_value: 1,
    anchor_date: '2026-12-20',
    scheduled_time: '12:00:00',
    is_active: true,
    created_at: '2026-12-20T00:00:00Z',
    updated_at: '2026-12-20T00:00:00Z',
  },
  ingredients: [
    {
      id: 'demo-ing-chicken',
      quantity: 1,
      foodItem: {
        ...DEMO_FOOD_BASE,
        id: 'demo-food-chicken',
        name: 'Chicken breast',
        energy_kcal: 280,
        protein_g: 52,
      },
    },
    {
      id: 'demo-ing-rice',
      quantity: 1,
      foodItem: {
        ...DEMO_FOOD_BASE,
        id: 'demo-food-rice',
        name: 'Rice',
        energy_kcal: 240,
        carbs_g: 53,
      },
    },
    {
      id: 'demo-ing-eggs',
      quantity: 3,
      foodItem: {
        ...DEMO_FOOD_BASE,
        id: 'demo-food-eggs',
        name: 'Eggs',
        energy_kcal: 70,
        protein_g: 6,
        fat_g: 5,
      },
    },
  ],
  totals: {
    energy_kcal: 730,
    protein_g: 70,
    carbs_g: 53,
    fat_g: 15,
    micros: {},
  },
  completedLog: null,
  isCompleted: false,
};

const BASE_MACRO_TOTALS: MacroTotals = {
  energy_kcal: 920,
  protein_g: 68,
  carbs_g: 105,
  fat_g: 24,
  micros: {},
};

const DEMO_MACRO_TARGETS: ResolvedMacroTargets = {
  profileId: null,
  profileName: null,
  profileColor: null,
  isDateOverride: false,
  energy_kcal: 2400,
  protein_g: 185,
  carbs_g: 250,
  fat_g: 70,
  custom_targets: {},
};

export function SwipeMealDemo() {
  const [logged, setLogged] = useState(false);

  const totals: MacroTotals = logged
    ? {
        energy_kcal: BASE_MACRO_TOTALS.energy_kcal + DEMO_NEXT_MEAL.totals.energy_kcal,
        protein_g: BASE_MACRO_TOTALS.protein_g + DEMO_NEXT_MEAL.totals.protein_g,
        carbs_g: BASE_MACRO_TOTALS.carbs_g + DEMO_NEXT_MEAL.totals.carbs_g,
        fat_g: BASE_MACRO_TOTALS.fat_g + DEMO_NEXT_MEAL.totals.fat_g,
        micros: {},
      }
    : BASE_MACRO_TOTALS;

  return (
    <div className="space-y-3">
      <NextMealWidget
        nextMeal={logged ? null : DEMO_NEXT_MEAL}
        hasScheduledMealsToday
        undoState={
          logged
            ? { logId: 'demo-log', mealName: DEMO_NEXT_MEAL.meal.name }
            : null
        }
        onCompleteMeal={() => setLogged(true)}
        onUndoMeal={() => setLogged(false)}
      />

      <MacroProgressWidget
        totals={totals}
        resolvedTargets={DEMO_MACRO_TARGETS}
        customNutrients={[]}
        onOpenLogMacros={() => setLogged((prev) => !prev)}
      />
    </div>
  );
}
