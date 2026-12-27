'use client';

import React, { useState } from 'react';
import { NextMealWidget } from '@/components/home/NextMealWidget';
import type { ScheduledMealItem } from '@/lib/nutrition';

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

export function SwipeMealDemo() {
  const [logged, setLogged] = useState(false);

  return (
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
  );
}
