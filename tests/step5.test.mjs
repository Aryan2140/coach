import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeUsername,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  usernameToInternalEmail,
  validatePassword,
  validateUsername,
} from '../src/lib/auth-helpers.ts';
import {
  checkRateLimit,
  getClientIp,
  resetRateLimitStore,
} from '../src/lib/rateLimitCore.ts';
import {
  clampFiniteNumber,
  isValidIsoDate,
  sanitizeText,
  sanitizeTime24h,
  sanitizeWeekdays,
} from '../src/lib/importValidation.ts';
import {
  MAX_EXERCISES_PER_SPLIT,
  MAX_SPLIT_IMPORT_BYTES,
  MAX_SPLITS_PER_IMPORT,
  parseAndValidateSplitImport,
  parseAndValidateSplitImportMany,
} from '../src/lib/splitShare.ts';
import {
  MAX_INGREDIENTS_PER_IMPORT,
  MAX_MEALS_PER_IMPORT,
  MAX_NUTRITION_IMPORT_BYTES,
  parseAndValidateNutritionImport,
} from '../src/lib/nutritionShare.ts';
import {
  clearWorkoutStorageForUser,
  enqueueWorkoutOp,
  flushWorkoutQueue,
  getQueueStorageKey,
  getSessionStorageKey,
  MAX_QUEUE_OPS,
  purgeAllOfflineWorkoutStorage,
  readWorkoutQueue,
  writeWorkoutQueue,
} from '../src/lib/offlineWorkoutQueue.ts';
import { getExerciseGoalAccent } from '../src/lib/workoutHelpers.ts';
import {
  buildCoachAdviceSentence,
  calculateNextSessionTarget,
  generateDailyPriorityGoal,
} from '../src/lib/progressionEngine.ts';
import { getLocalDayOfWeek, isSplitScheduledOnDate } from '../src/lib/schedule.ts';
import { normalizeThemeId } from '../src/lib/themes.ts';
import { isMigrationSchemaError, normalizeUserPreferencesRow } from '../src/lib/appSessionLoader.ts';
import { computeMacroPercent } from '../src/lib/macroHelpers.ts';
import {
  computeTodayLogAdjustmentsForFoodEdit,
  computeTodayLogAdjustmentsForMealEdit,
} from '../src/lib/nutrition.ts';

test('auth-helpers validates and normalizes usernames strictly', () => {
  assert.equal(USERNAME_MIN_LENGTH, 3);
  assert.equal(USERNAME_MAX_LENGTH, 32);
  assert.equal(normalizeUsername('  Coach_User01  '), 'coach_user01');
  assert.equal(
    usernameToInternalEmail('coach_user01'),
    'coach_user01@users.kinetic-gym.com'
  );

  const ok = validateUsername('  Strong_Lifter99 ');
  assert.equal(ok.valid, true);
  assert.equal(ok.normalized, 'strong_lifter99');

  for (const bad of [
    '',
    'ab',
    'a'.repeat(33),
    'bad-dash',
    'bad.dot',
    'bad space',
    'admin@evil.com',
    null,
    123,
  ]) {
    const res = validateUsername(bad);
    assert.equal(res.valid, false, `Expected invalid username for ${String(bad)}`);
  }
});

test('auth-helpers enforces password length and registration strength rules', () => {
  assert.equal(PASSWORD_MIN_LENGTH, 8);
  assert.equal(PASSWORD_MAX_LENGTH, 128);

  assert.equal(validatePassword('short7').valid, false);
  assert.equal(validatePassword('a'.repeat(129)).valid, false);
  assert.equal(validatePassword(null).valid, false);

  assert.equal(
    validatePassword('onlyletters', { requireStrength: true }).valid,
    false
  );
  assert.equal(
    validatePassword('12345678', { requireStrength: true }).valid,
    false
  );
  assert.equal(
    validatePassword('coach2026', { requireStrength: true }).valid,
    true
  );
  assert.equal(
    validatePassword('onlyletters', { requireStrength: false }).valid,
    true
  );
});

test('rateLimitCore enforces sliding window limits and parses client IPs safely', () => {
  resetRateLimitStore();

  const req = new Request('https://example.com/api/auth/login', {
    headers: { 'x-forwarded-for': '203.0.113.10, 10.0.0.1' },
  });
  assert.equal(getClientIp(req), '203.0.113.10');

  const t0 = 1_700_000_000_000;
  const r1 = checkRateLimit('login:ip:1', 2, 60_000, t0);
  const r2 = checkRateLimit('login:ip:1', 2, 60_000, t0 + 100);
  const r3 = checkRateLimit('login:ip:1', 2, 60_000, t0 + 200);

  assert.equal(r1.allowed, true);
  assert.equal(r1.remaining, 1);
  assert.equal(r2.allowed, true);
  assert.equal(r2.remaining, 0);
  assert.equal(r3.allowed, false);
  assert.ok(r3.retryAfterSeconds >= 59);

  const afterReset = checkRateLimit('login:ip:1', 2, 60_000, t0 + 60_001);
  assert.equal(afterReset.allowed, true);
});

test('importValidation primitives reject malformed dates, invalid times, and control chars', () => {
  assert.equal(sanitizeText('Push\u0000\nDay\u0007', 40), 'Push Day');
  assert.deepEqual(sanitizeWeekdays([5, 1, 1, -1, 9, '3']), [1, 3, 5]);
  assert.equal(clampFiniteNumber('999', 1, 100, 10), 100);
  assert.equal(clampFiniteNumber('NaN', 1, 100, 10), 10);

  assert.equal(isValidIsoDate('2026-02-28'), true);
  assert.equal(isValidIsoDate('2026-02-30'), false);
  assert.equal(isValidIsoDate('2026-13-01'), false);

  assert.equal(sanitizeTime24h('07:30'), '07:30');
  assert.equal(sanitizeTime24h('23:59:10'), '23:59');
  assert.equal(sanitizeTime24h('24:00'), null);
  assert.equal(sanitizeTime24h('12:99'), null);
});

test('splitShare validates payload size, array bounds, schema, and clamps fields', () => {
  const oversized = ' '.repeat(MAX_SPLIT_IMPORT_BYTES + 1024);
  const bigRes = parseAndValidateSplitImport(oversized);
  assert.equal(bigRes.ok, false);

  const manySplits = Array.from({ length: MAX_SPLITS_PER_IMPORT + 1 }, (_, i) => ({
    name: `Split ${i}`,
    exercises: [{ exercise_name: 'Barbell Squat', target_sets: 3, rep_min: 6, rep_max: 10 }],
  }));
  const tooManySplitsRes = parseAndValidateSplitImportMany(
    JSON.stringify({ schema: 'kinetic.split.v2', splits: manySplits })
  );
  assert.equal(tooManySplitsRes.ok, false);

  const tooManyExercises = Array.from(
    { length: MAX_EXERCISES_PER_SPLIT + 1 },
    (_, i) => ({
      exercise_name: `Exercise ${i}`,
      target_sets: 3,
      rep_min: 8,
      rep_max: 12,
    })
  );
  const tooManyExRes = parseAndValidateSplitImport(
    JSON.stringify({
      schema: 'kinetic.split.v2',
      name: 'Giant Split',
      exercises: tooManyExercises,
    })
  );
  assert.equal(tooManyExRes.ok, false);

  const wrongSchemaRes = parseAndValidateSplitImport(
    JSON.stringify({
      schema: 'wrong.schema.v1',
      name: 'Test Split',
      exercises: [{ exercise_name: 'Barbell Squat' }],
    })
  );
  assert.equal(wrongSchemaRes.ok, false);

  const clampedRes = parseAndValidateSplitImport(
    JSON.stringify({
      schema: 'kinetic.split.v2',
      name: 'Upper\u0000A',
      recurrence_type: 'weekdays',
      weekdays: [1, 4, 99],
      exercises: [
        {
          exercise_name: 'Barbell Squat',
          target_sets: 99,
          rep_min: 1,
          rep_max: 500,
          weight_step_kg: -5,
        },
      ],
    })
  );
  assert.equal(clampedRes.ok, true);
  if (!clampedRes.ok) return;

  assert.equal(clampedRes.payload.name, 'Upper A');
  assert.deepEqual(clampedRes.payload.weekdays, [1, 4]);
  assert.equal(clampedRes.payload.exercises[0].target_sets <= 20, true);
  assert.equal(clampedRes.payload.exercises[0].rep_max <= 100, true);
  assert.equal(clampedRes.payload.exercises[0].weight_step_kg >= 0.25, true);
});

test('nutritionShare sanitizes prototype pollution keys, enforces bounds, and validates times', () => {
  const oversized = ' '.repeat(MAX_NUTRITION_IMPORT_BYTES + 1024);
  assert.equal(parseAndValidateNutritionImport(oversized).ok, false);

  const tooManyIngs = Array.from(
    { length: MAX_INGREDIENTS_PER_IMPORT + 1 },
    (_, i) => ({ name: `Ing ${i}`, energy_kcal: 100 })
  );
  assert.equal(
    parseAndValidateNutritionImport(
      JSON.stringify({ schema: 'coach.nutrition.v1', ingredients: tooManyIngs })
    ).ok,
    false
  );

  const tooManyMeals = Array.from(
    { length: MAX_MEALS_PER_IMPORT + 1 },
    (_, i) => ({
      name: `Meal ${i}`,
      meal_slot: 'meal',
      ingredients: [{ ingredient_name: 'Oats', quantity: 1 }],
    })
  );
  assert.equal(
    parseAndValidateNutritionImport(
      JSON.stringify({ schema: 'coach.nutrition.v1', meals: tooManyMeals })
    ).ok,
    false
  );

  const badTimeRaw = JSON.stringify({
    schema: 'coach.nutrition.v1',
    meals: [
      {
        name: 'Bad Time Meal',
        meal_slot: 'breakfast',
        schedule: { scheduled_time: '29:00' },
        ingredients: [{ ingredient_name: 'Oats', quantity: 1 }],
      },
    ],
  });
  assert.equal(parseAndValidateNutritionImport(badTimeRaw).ok, false);

  const badDateRaw = JSON.stringify({
    schema: 'coach.nutrition.v1',
    meals: [
      {
        name: 'Bad Date Meal',
        meal_slot: 'breakfast',
        schedule: { anchor_date: '2026-02-30' },
        ingredients: [{ ingredient_name: 'Oats', quantity: 1 }],
      },
    ],
  });
  assert.equal(parseAndValidateNutritionImport(badDateRaw).ok, false);

  const raw = `{
    "schema": "coach.nutrition.v1",
    "ingredients": [
      {
        "name": "Oats",
        "serving_size": 100,
        "serving_unit": "g",
        "energy_kcal": 389,
        "protein_g": 16.9,
        "carbs_g": 66.3,
        "fat_g": 6.9,
        "micros": { "__proto__": 999, "constructor": 500, "prototype": 123, "fiber": 10.6 }
      }
    ],
    "meals": [
      {
        "name": "Breakfast\\u0000",
        "meal_slot": "breakfast",
        "schedule": { "recurrence_type": "weekdays", "weekdays": [1, 3, 9], "scheduled_time": "08:30:00" },
        "ingredients": [{ "ingredient_name": "Oats", "quantity": 1 }]
      }
    ]
  }`;

  const parsed = parseAndValidateNutritionImport(raw);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  const oats = parsed.payload.ingredients[0];
  assert.equal(Object.prototype.hasOwnProperty.call(oats.micros, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(oats.micros, 'constructor'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(oats.micros, 'prototype'), false);
  assert.equal(oats.micros.fiber, 10.6);

  const meal = parsed.payload.meals[0];
  assert.equal(meal.name, 'Breakfast');
  assert.equal(meal.schedule.scheduled_time, '08:30');
  assert.deepEqual(meal.schedule.weekdays, [1, 3]);
});

test('offlineWorkoutQueue isolates users, enforces bounds, and purges cleanly on logout', async () => {
  const backing = new Map();
  globalThis.window = globalThis;
  globalThis.localStorage = {
    get length() {
      return backing.size;
    },
    key(index) {
      return [...backing.keys()][index] ?? null;
    },
    getItem(k) {
      return backing.has(k) ? backing.get(k) : null;
    },
    setItem(k, v) {
      backing.set(k, String(v));
    },
    removeItem(k) {
      backing.delete(k);
    },
  };

  const makeUpsert = (id, userId, setNumber = 1) => ({
    id: `op-${id}`,
    op: 'upsert_set',
    payload: {
      id,
      user_id: userId,
      workout_log_id: `wl-${userId}`,
      exercise_id: 'ex-1',
      split_exercise_id: null,
      set_number: setNumber,
      weight_kg: 100,
      reps: 8,
      is_estimated: false,
      is_warmup: false,
      logged_at: '2026-12-07T00:00:00Z',
    },
  });

  writeWorkoutQueue('user-a', enqueueWorkoutOp([], makeUpsert('set-a1', 'user-a')));
  writeWorkoutQueue('user-b', enqueueWorkoutOp([], makeUpsert('set-b1', 'user-b')));

  assert.equal(readWorkoutQueue('user-a').length, 1);
  assert.equal(readWorkoutQueue('user-b').length, 1);

  // Tamper cross-user op inside user-a storage; readWorkoutQueue filters it out
  backing.set(
    getQueueStorageKey('user-a'),
    JSON.stringify([
      ...readWorkoutQueue('user-a'),
      {
        id: 'op-tamper',
        op: 'delete_set',
        payload: { id: 'set-b1', user_id: 'user-b' },
      },
    ])
  );
  assert.equal(readWorkoutQueue('user-a').length, 1);
  assert.equal(readWorkoutQueue('user-a')[0].payload.user_id, 'user-a');

  // Verify MAX_QUEUE_OPS bounding
  const excess = Array.from({ length: MAX_QUEUE_OPS + 25 }, (_, i) =>
    makeUpsert(`bulk-${i}`, 'user-bulk', i + 1)
  );
  writeWorkoutQueue('user-bulk', excess);
  assert.equal(readWorkoutQueue('user-bulk').length, MAX_QUEUE_OPS);
  clearWorkoutStorageForUser('user-bulk');

  // Flush user-a only sends user-a ops
  const upserts = [];
  const fakeSupabase = {
    from() {
      return {
        upsert(payload) {
          upserts.push(payload);
          return Promise.resolve({ error: null });
        },
        delete() {
          throw new Error('Cross-user delete op should not execute');
        },
      };
    },
  };

  await flushWorkoutQueue(fakeSupabase, 'user-a');
  assert.equal(upserts.length, 1);
  assert.equal(upserts[0].user_id, 'user-a');
  assert.equal(readWorkoutQueue('user-a').length, 0);
  assert.equal(readWorkoutQueue('user-b').length, 1);

  clearWorkoutStorageForUser('user-b');
  assert.equal(readWorkoutQueue('user-b').length, 0);

  backing.set(getSessionStorageKey('user-a'), '{"loggedSlots":{}}');
  backing.set(getQueueStorageKey('stale-user'), '[{"id":"x"}]');
  purgeAllOfflineWorkoutStorage('user-a');
  assert.equal(backing.has(getSessionStorageKey('user-a')), false);
  assert.equal(backing.has(getQueueStorageKey('stale-user')), false);
});

test('workoutHelpers: getExerciseGoalAccent deterministically cycles 5 CSS token sets', () => {
  const seen = new Set();
  for (let i = 0; i < 5; i += 1) {
    const tokens = getExerciseGoalAccent(i);
    assert.equal(tokens.bg, `var(--goal-${i}-bg)`);
    assert.equal(tokens.fg, `var(--goal-${i}-fg)`);
    assert.equal(tokens.border, `var(--goal-${i}-border)`);
    seen.add(tokens.fg);
  }
  assert.equal(seen.size, 5);

  for (let i = 5; i < 10; i += 1) {
    assert.deepEqual(getExerciseGoalAccent(i), getExerciseGoalAccent(i % 5));
  }
  assert.deepEqual(getExerciseGoalAccent(-1), getExerciseGoalAccent(4));
});

test('progressionEngine: coach copy and daily priority never emit em dashes', () => {
  const unitPrefs = { show_kg: true, show_lbs: false, primary_mass_unit: 'kg' };
  const baseConfig = {
    exerciseId: 'ex-1',
    exerciseName: 'Hack Squat',
    targetSets: 2,
    repMin: 6,
    repMax: 10,
    weightStepKg: 2.5,
  };

  assert.equal(generateDailyPriorityGoal([], unitPrefs).headline.includes('—'), false);

  const histories = [
    [],
    [
      {
        workoutLogId: 'w-est',
        startedAt: '2026-12-01T10:00:00Z',
        sets: [{ setNumber: 1, weightKg: 100, reps: 8, isEstimated: true }],
      },
    ],
    [
      {
        workoutLogId: 'w-add',
        startedAt: '2026-12-01T10:00:00Z',
        sets: [
          { setNumber: 1, weightKg: 100, reps: 8, isEstimated: false },
          { setNumber: 2, weightKg: 100, reps: 8, isEstimated: false },
        ],
      },
    ],
    [
      {
        workoutLogId: 'w-close',
        startedAt: '2026-12-01T10:00:00Z',
        sets: [
          { setNumber: 1, weightKg: 100, reps: 10, isEstimated: false },
          { setNumber: 2, weightKg: 100, reps: 9, isEstimated: false },
        ],
      },
    ],
    [
      {
        workoutLogId: 'w-jump',
        startedAt: '2026-12-01T10:00:00Z',
        sets: [
          { setNumber: 1, weightKg: 100, reps: 10, isEstimated: false },
          { setNumber: 2, weightKg: 100, reps: 10, isEstimated: false },
        ],
      },
    ],
    [
      {
        workoutLogId: 'w-s2',
        startedAt: '2026-12-02T10:00:00Z',
        sets: [
          { setNumber: 1, weightKg: 100, reps: 7, isEstimated: false },
          { setNumber: 2, weightKg: 100, reps: 7, isEstimated: false },
        ],
      },
      {
        workoutLogId: 'w-s1',
        startedAt: '2026-12-01T10:00:00Z',
        sets: [
          { setNumber: 1, weightKg: 100, reps: 7, isEstimated: false },
          { setNumber: 2, weightKg: 100, reps: 7, isEstimated: false },
        ],
      },
    ],
  ];

  for (const sessions of histories) {
    const goal = generateDailyPriorityGoal([{ config: baseConfig, sessions }], unitPrefs);
    assert.equal(goal.headline.includes('—'), false, `Unexpected em dash in: ${goal.headline}`);

    const target = calculateNextSessionTarget(baseConfig, sessions);
    assert.equal(target.rationale.includes('—'), false, `Unexpected em dash in: ${target.rationale}`);
    const advice = buildCoachAdviceSentence(target, baseConfig, 0, unitPrefs)
      .map((p) => p.text)
      .join('');
    assert.equal(advice.includes('—'), false, `Unexpected em dash in: ${advice}`);
  }
});

test('schedule: Monday Dec 7 matches weekdays [1] via local Date.getDay() regardless of anchor_date or interval_value', () => {
  assert.equal(getLocalDayOfWeek('2026-12-06'), 0);
  assert.equal(getLocalDayOfWeek('2026-12-07'), 1);
  assert.equal(getLocalDayOfWeek('2026-12-12'), 6);

  assert.equal(
    isSplitScheduledOnDate(
      {
        is_active: true,
        recurrence_type: 'weekdays',
        weekdays: [1],
        interval_value: 2,
        anchor_date: '2026-12-04',
      },
      '2026-12-07'
    ),
    true
  );

  // Even when anchor_date is in the future, weekdays matching stays active
  assert.equal(
    isSplitScheduledOnDate(
      {
        is_active: true,
        recurrence_type: 'weekdays',
        weekdays: [1],
        interval_value: 3,
        anchor_date: '2026-12-28',
      },
      '2026-12-07'
    ),
    true
  );

  assert.equal(
    isSplitScheduledOnDate(
      {
        is_active: true,
        recurrence_type: 'weekdays',
        weekdays: [2],
        interval_value: 1,
        anchor_date: '2026-12-04',
      },
      '2026-12-07'
    ),
    false
  );
});

test('themes and session migration fallbacks handle missing color_mode or stone_slate gracefully', () => {
  assert.equal(normalizeThemeId('stone_slate'), 'stone');
  assert.equal(normalizeThemeId('stone'), 'stone');
  assert.equal(normalizeThemeId('bad-theme'), 'stone');

  const preMigrationRow = normalizeUserPreferencesRow(
    {
      user_id: 'u-1',
      theme: 'carbon',
    },
    'u-1'
  );
  assert.equal(preMigrationRow?.color_mode, 'system');
  assert.equal(preMigrationRow?.theme, 'carbon');

  assert.equal(
    isMigrationSchemaError({ code: '42703', message: 'column "color_mode" does not exist' }),
    true
  );
  assert.equal(
    isMigrationSchemaError({
      code: '23514',
      message: 'new row violates check constraint "user_preferences_theme_check"',
    }),
    true
  );
  assert.equal(isMigrationSchemaError({ code: '42501', message: 'permission denied' }), false);

  assert.equal(computeMacroPercent(250, 200), 100);
  assert.equal(computeMacroPercent(250, 200, false), 125);
});

test('nutrition: ingredient and meal edits adjust today logs and preserve exact revert snapshots', () => {
  const prevFood = {
    id: 'food-oats',
    user_id: 'u1',
    name: 'Oats',
    brand: null,
    serving_size: 100,
    serving_unit: 'g',
    energy_kcal: 380,
    protein_g: 13,
    carbs_g: 66,
    fat_g: 7,
    micros: { fibre: 10 },
    is_archived: false,
    created_at: '',
    updated_at: '',
  };
  const nextFood = {
    ...prevFood,
    energy_kcal: 400,
    protein_g: 15,
    carbs_g: 68,
    fat_g: 8,
    micros: { fibre: 12 },
  };
  const mealIngredients = [
    {
      id: 'mi-1',
      user_id: 'u1',
      meal_id: 'meal-breakfast',
      food_item_id: 'food-oats',
      quantity: 1.5,
      sort_order: 0,
      created_at: '',
    },
  ];
  const todayLogs = [
    {
      id: 'log-1',
      user_id: 'u1',
      logged_date: '2026-12-08',
      logged_at: '2026-12-08T08:00:00Z',
      entry_type: 'meal_log',
      meal_id: 'meal-breakfast',
      food_item_id: null,
      label: 'Morning Oats',
      servings: 1,
      energy_kcal: 600,
      protein_g: 30,
      carbs_g: 99,
      fat_g: 12,
      micros: { fibre: 15 },
      is_estimated: false,
      notes: null,
      created_at: '',
    },
  ];

  const foodAdjustments = computeTodayLogAdjustmentsForFoodEdit({
    prevFood,
    nextFood,
    todayLogs,
    mealIngredients,
  });
  assert.equal(foodAdjustments.length, 1);
  assert.equal(foodAdjustments[0].before.energy_kcal, 600);
  assert.equal(foodAdjustments[0].after.energy_kcal, 630);
  assert.equal(foodAdjustments[0].after.protein_g, 33);
  assert.equal(foodAdjustments[0].after.carbs_g, 102);
  assert.equal(foodAdjustments[0].after.fat_g, 13.5);
  assert.equal(foodAdjustments[0].after.micros.fibre, 18);

  const mealAdjustments = computeTodayLogAdjustmentsForMealEdit({
    mealId: 'meal-breakfast',
    nextMealName: 'Morning Oats Bowl',
    prevTotals: { energy_kcal: 600, protein_g: 30, carbs_g: 99, fat_g: 12, micros: { fibre: 15 } },
    nextTotals: { energy_kcal: 550, protein_g: 28, carbs_g: 90, fat_g: 10, micros: { fibre: 13 } },
    todayLogs,
  });
  assert.equal(mealAdjustments.length, 1);
  assert.equal(mealAdjustments[0].before.label, 'Morning Oats');
  assert.equal(mealAdjustments[0].after.label, 'Morning Oats Bowl');
  assert.equal(mealAdjustments[0].after.energy_kcal, 550);
  assert.equal(mealAdjustments[0].after.protein_g, 28);
});


