'use client';

import React from 'react';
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

const DEMO_LUNCH: ScheduledMealItem = {
  meal: {
    id: 'demo-tuna-and-eggs',
    user_id: 'demo',
    name: 'Tuna & Eggs',
    meal_slot: 'lunch',
    notes: null,
    is_archived: false,
    created_at: '2026-12-20T00:00:00Z',
    updated_at: '2026-12-20T00:00:00Z',
  },
  schedule: {
    id: 'demo-schedule-lunch',
    user_id: 'demo',
    meal_id: 'demo-tuna-and-eggs',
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
      id: 'demo-ing-tuna',
      quantity: 1,
      foodItem: {
        ...DEMO_FOOD_BASE,
        id: 'demo-food-tuna',
        name: 'Tuna',
        energy_kcal: 190,
        protein_g: 42,
        fat_g: 2,
      },
    },
    {
      id: 'demo-ing-rice',
      quantity: 1,
      foodItem: {
        ...DEMO_FOOD_BASE,
        id: 'demo-food-rice',
        name: 'Rice',
        energy_kcal: 260,
        protein_g: 5,
        carbs_g: 56,
        fat_g: 1,
      },
    },
    {
      id: 'demo-ing-eggs',
      quantity: 2,
      foodItem: {
        ...DEMO_FOOD_BASE,
        id: 'demo-food-eggs',
        name: 'Eggs',
        energy_kcal: 75,
        protein_g: 6,
        fat_g: 5,
      },
    },
    {
      id: 'demo-ing-bbq-sauce',
      quantity: 1,
      foodItem: {
        ...DEMO_FOOD_BASE,
        id: 'demo-food-bbq-sauce',
        name: 'Barbecue sauce',
        energy_kcal: 60,
        carbs_g: 14,
      },
    },
  ],
  totals: {
    energy_kcal: 660,
    protein_g: 59,
    carbs_g: 70,
    fat_g: 13,
    micros: {},
  },
  completedLog: null,
  isCompleted: false,
};

const DEMO_DINNER: ScheduledMealItem = {
  meal: {
    id: 'demo-high-protein-dinner',
    user_id: 'demo',
    name: 'High Protein Dinner',
    meal_slot: 'dinner',
    notes: null,
    is_archived: false,
    created_at: '2026-12-20T00:00:00Z',
    updated_at: '2026-12-20T00:00:00Z',
  },
  schedule: {
    id: 'demo-schedule-dinner',
    user_id: 'demo',
    meal_id: 'demo-high-protein-dinner',
    recurrence_type: 'daily',
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    interval_value: 1,
    anchor_date: '2026-12-20',
    scheduled_time: '20:00:00',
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
        name: 'Grilled chicken breast',
        energy_kcal: 340,
        protein_g: 64,
        fat_g: 10,
      },
    },
    {
      id: 'demo-ing-potato',
      quantity: 2,
      foodItem: {
        ...DEMO_FOOD_BASE,
        id: 'demo-food-potato',
        name: 'Boiled potato',
        energy_kcal: 130,
        protein_g: 3,
        carbs_g: 28,
      },
    },
    {
      id: 'demo-ing-broccoli',
      quantity: 1,
      foodItem: {
        ...DEMO_FOOD_BASE,
        id: 'demo-food-broccoli',
        name: 'Broccoli',
        energy_kcal: 55,
        protein_g: 4,
        carbs_g: 10,
      },
    },
    {
      id: 'demo-ing-hot-sauce',
      quantity: 1,
      foodItem: {
        ...DEMO_FOOD_BASE,
        id: 'demo-food-hot-sauce',
        name: 'Hot sauce',
        energy_kcal: 15,
        carbs_g: 3,
      },
    },
  ],
  totals: {
    energy_kcal: 670,
    protein_g: 74,
    carbs_g: 69,
    fat_g: 10,
    micros: {},
  },
  completedLog: null,
  isCompleted: false,
};

export const DEMO_MEALS = [DEMO_LUNCH, DEMO_DINNER] as const;

const BASE_MACRO_TOTALS: MacroTotals = {
  energy_kcal: 1070,
  protein_g: 52,
  carbs_g: 111,
  fat_g: 42,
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
  fat_g: 65,
  custom_targets: {},
};

function computeDemoMacroTotals(loggedCount: number): MacroTotals {
  return DEMO_MEALS.slice(0, loggedCount).reduce<MacroTotals>(
    (acc, item) => ({
      energy_kcal: acc.energy_kcal + item.totals.energy_kcal,
      protein_g: acc.protein_g + item.totals.protein_g,
      carbs_g: acc.carbs_g + item.totals.carbs_g,
      fat_g: acc.fat_g + item.totals.fat_g,
      micros: {},
    }),
    BASE_MACRO_TOTALS
  );
}

interface MealDemoProps {
  loggedCount: number;
  onCompleteMeal: () => void;
  onUndoMeal: () => void;
}

export function MealsTabDemo({
  loggedCount,
  onCompleteMeal,
  onUndoMeal,
}: MealDemoProps) {
  const nextMeal = DEMO_MEALS[loggedCount] ?? null;
  const lastLogged = loggedCount > 0 ? DEMO_MEALS[loggedCount - 1] : null;

  return (
    <NextMealWidget
      nextMeal={nextMeal}
      hasScheduledMealsToday
      showManageWhenDone={false}
      undoState={
        lastLogged
          ? { logId: `demo-${lastLogged.meal.id}`, mealName: lastLogged.meal.name }
          : null
      }
      onCompleteMeal={onCompleteMeal}
      onUndoMeal={onUndoMeal}
    />
  );
}

export function MacrosTabDemo({ loggedCount }: { loggedCount: number }) {
  const totals = computeDemoMacroTotals(loggedCount);

  return (
    <MacroProgressWidget
      totals={totals}
      resolvedTargets={DEMO_MACRO_TARGETS}
      customNutrients={[]}
      hideLogButton
      onOpenLogMacros={() => {}}
    />
  );
}
