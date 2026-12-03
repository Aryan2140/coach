import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAdherenceSeries,
  computeMealTotals,
  computeRemainingMacros,
  getResolvedMacroTargets,
  getScheduledMealsForDate,
  isMealScheduledOnDate,
} from '../src/lib/nutrition.ts';

const weetbix = {
  id: 'food-wb',
  user_id: 'u1',
  name: 'Weet-Bix',
  brand: 'Sanitarium',
  serving_size: 2,
  serving_unit: 'biscuit',
  energy_kcal: 107,
  protein_g: 3.7,
  carbs_g: 20.1,
  fat_g: 0.4,
  micros: { fiber_g: 3.3 },
  is_archived: false,
  created_at: '',
  updated_at: '',
};

const liteMilk = {
  id: 'food-milk',
  user_id: 'u1',
  name: 'Lite Milk',
  brand: null,
  serving_size: 250,
  serving_unit: 'ml',
  energy_kcal: 120,
  protein_g: 9.5,
  carbs_g: 13.0,
  fat_g: 3.3,
  micros: { fiber_g: 0 },
  is_archived: false,
  created_at: '',
  updated_at: '',
};

test('nutrition: computeMealTotals sums scaled ingredients and micros', () => {
  const totals = computeMealTotals([
    { quantity: 2, foodItem: weetbix },
    { quantity: 1, foodItem: liteMilk },
  ]);
  assert.equal(totals.energy_kcal, 334);
  assert.equal(totals.protein_g, 16.9);
  assert.equal(totals.carbs_g, 53.2);
  assert.equal(totals.fat_g, 4.1);
  assert.equal(totals.micros.fiber_g, 6.6);
});

test('nutrition: isMealScheduledOnDate handles daily, weekdays, interval_days', () => {
  assert.equal(
    isMealScheduledOnDate(
      {
        recurrence_type: 'daily',
        weekdays: [],
        interval_value: 1,
        anchor_date: '2026-12-01',
        is_active: true,
      },
      '2026-12-03'
    ),
    true
  );

  // 2026-12-03 is Thursday (4)
  assert.equal(
    isMealScheduledOnDate(
      {
        recurrence_type: 'weekdays',
        weekdays: [1, 4],
        interval_value: 1,
        anchor_date: '2026-12-01',
        is_active: true,
      },
      '2026-12-03'
    ),
    true
  );

  assert.equal(
    isMealScheduledOnDate(
      {
        recurrence_type: 'interval_days',
        weekdays: [],
        interval_value: 2,
        anchor_date: '2026-12-01',
        is_active: true,
      },
      '2026-12-03'
    ),
    true
  );

  assert.equal(
    isMealScheduledOnDate(
      {
        recurrence_type: 'interval_days',
        weekdays: [],
        interval_value: 2,
        anchor_date: '2026-12-01',
        is_active: true,
      },
      '2026-12-04'
    ),
    false
  );
});

test('nutrition: getScheduledMealsForDate sorts chronologically and marks completed logs', () => {
  const meals = [
    {
      id: 'm-dinner',
      user_id: 'u1',
      name: 'Steak Bowl',
      meal_slot: 'dinner',
      notes: null,
      is_archived: false,
      created_at: '',
      updated_at: '',
    },
    {
      id: 'm-morning',
      user_id: 'u1',
      name: 'Morning Fuel',
      meal_slot: 'breakfast',
      notes: null,
      is_archived: false,
      created_at: '',
      updated_at: '',
    },
  ];

  const mealIngredients = [
    { id: 'mi1', user_id: 'u1', meal_id: 'm-morning', food_item_id: 'food-wb', quantity: 2, sort_order: 0, created_at: '' },
    { id: 'mi2', user_id: 'u1', meal_id: 'm-morning', food_item_id: 'food-milk', quantity: 1, sort_order: 1, created_at: '' },
    { id: 'mi3', user_id: 'u1', meal_id: 'm-dinner', food_item_id: 'food-milk', quantity: 2, sort_order: 0, created_at: '' },
  ];

  const schedules = [
    {
      id: 's1',
      user_id: 'u1',
      meal_id: 'm-dinner',
      recurrence_type: 'daily',
      weekdays: [],
      interval_value: 1,
      anchor_date: '2026-12-01',
      scheduled_time: '19:30:00',
      is_active: true,
      created_at: '',
      updated_at: '',
    },
    {
      id: 's2',
      user_id: 'u1',
      meal_id: 'm-morning',
      recurrence_type: 'daily',
      weekdays: [],
      interval_value: 1,
      anchor_date: '2026-12-01',
      scheduled_time: '07:30:00',
      is_active: true,
      created_at: '',
      updated_at: '',
    },
  ];

  const logs = [
    {
      id: 'log-1',
      user_id: 'u1',
      logged_date: '2026-12-03',
      logged_at: '2026-12-03T07:45:00Z',
      entry_type: 'meal_log',
      meal_id: 'm-morning',
      food_item_id: null,
      label: 'Morning Fuel',
      servings: 1,
      energy_kcal: 334,
      protein_g: 16.9,
      carbs_g: 53.2,
      fat_g: 4.1,
      micros: { fiber_g: 6.6 },
      is_estimated: false,
      notes: null,
      created_at: '',
    },
  ];

  const result = getScheduledMealsForDate(
    meals,
    mealIngredients,
    new Map([
      [weetbix.id, weetbix],
      [liteMilk.id, liteMilk],
    ]),
    schedules,
    logs,
    '2026-12-03'
  );

  assert.equal(result.length, 2);
  assert.equal(result[0].meal.name, 'Morning Fuel');
  assert.equal(result[0].isCompleted, true);
  assert.equal(result[1].meal.name, 'Steak Bowl');
  assert.equal(result[1].isCompleted, false);
});

test('nutrition: computeRemainingMacros and buildAdherenceSeries', () => {
  const rem = computeRemainingMacros(
    { energy_kcal: 1800, protein_g: 140, carbs_g: 180, fat_g: 50, micros: { fiber_g: 22 } },
    {
      daily_energy_target_kcal: 2400,
      daily_protein_target_g: 180,
      daily_carbs_target_g: 250,
      daily_fat_target_g: 70,
      custom_nutrients: [{ key: 'fiber_g', label: 'Fibre', unit: 'g', target: 35, color: 'lime' }],
    }
  );
  assert.equal(rem.energy_kcal, 600);
  assert.equal(rem.protein_g, 40);
  assert.equal(rem.custom[0].remaining, 13);

  const series = buildAdherenceSeries(
    [
      {
        id: 'l1',
        user_id: 'u1',
        logged_date: '2026-12-03',
        logged_at: '2026-12-03T12:00:00Z',
        entry_type: 'macro_log',
        meal_id: null,
        food_item_id: null,
        label: 'Test',
        servings: 1,
        energy_kcal: 2400,
        protein_g: 180,
        carbs_g: 250,
        fat_g: 70,
        micros: {},
        is_estimated: false,
        notes: null,
        created_at: '',
      },
    ],
    7,
    { energy_kcal: 2400, protein_g: 180, carbs_g: 250, fat_g: 70 },
    '2026-12-03'
  );

  assert.equal(series.length, 7);
  assert.equal(series[6].date, '2026-12-03');
  assert.equal(series[6].energyPct, 100);
});

test('nutrition: getResolvedMacroTargets resolves default, weekday profile, and date override', () => {
  const prefs = {
    daily_energy_target_kcal: 2400,
    daily_protein_target_g: 180,
    daily_carbs_target_g: 250,
    daily_fat_target_g: 70,
    custom_nutrients: [{ key: 'fiber', label: 'Fibre', unit: 'g', target: 35, color: 'lime' }],
    macro_schedule: {
      profiles: [
        {
          id: 'carb-load',
          name: 'Carb Load',
          color: 'lime',
          energy_kcal: 3000,
          protein_g: 170,
          carbs_g: 420,
          fat_g: 60,
          custom_targets: { fiber: 42 },
        },
      ],
      // 2026-12-05 is Saturday (UTCDay === 6)
      weekday_profile_ids: { '6': 'carb-load' },
      // Override Thursday 2026-12-03 to Carb Load
      date_profile_ids: { '2026-12-03': 'carb-load' },
    },
  };

  // Unscheduled Friday -> Default
  const fri = getResolvedMacroTargets(prefs, '2026-12-04');
  assert.equal(fri.profileName, null);
  assert.equal(fri.carbs_g, 250);
  assert.equal(fri.custom_targets.fiber, 35);

  // Scheduled Saturday -> Carb Load
  const sat = getResolvedMacroTargets(prefs, '2026-12-05');
  assert.equal(sat.profileName, 'Carb Load');
  assert.equal(sat.isDateOverride, false);
  assert.equal(sat.carbs_g, 420);
  assert.equal(sat.custom_targets.fiber, 42);

  // Overridden Thursday -> Carb Load
  const thu = getResolvedMacroTargets(prefs, '2026-12-03');
  assert.equal(thu.profileName, 'Carb Load');
  assert.equal(thu.isDateOverride, true);
  assert.equal(thu.energy_kcal, 3000);
});
