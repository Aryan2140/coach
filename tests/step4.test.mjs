import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POSTURE_FRAMES_BY_PATTERN,
  getPostureTemplate,
  inferPosturePattern,
} from '../src/lib/posturePatterns.ts';
import {
  DEFAULT_COLOR_MODE,
  DEFAULT_THEME,
  THEME_DEFINITIONS,
  getThemeMetaColor,
  isValidColorMode,
  isValidThemeId,
  resolveColorMode,
} from '../src/lib/themes.ts';
import {
  buildCoachAdviceSentence,
  calculateNextSessionTarget,
} from '../src/lib/progressionEngine.ts';
import {
  enqueueWorkoutOp,
  flushWorkoutQueue,
  getQueueStorageKey,
  readWorkoutQueue,
  writeWorkoutQueue,
} from '../src/lib/offlineWorkoutQueue.ts';
import {
  NUTRITION_AI_PROMPT,
  NUTRITION_EXAMPLE_JSON,
  parseAndValidateNutritionImport,
  serializeNutritionForExport,
} from '../src/lib/nutritionShare.ts';
import {
  WORKOUT_AI_PROMPT,
  WORKOUT_EXAMPLE_JSON,
  parseAndValidateSplitImportMany,
} from '../src/lib/splitShare.ts';

test('posturePatterns: custom and core exercises infer accurate biomechanical patterns', () => {
  const cases = [
    [{ name: 'Hack Squat', primary_muscle: 'Quadriceps' }, 'hack_squat'],
    [{ name: 'Hack Squat Machine', primary_muscle: 'Quads' }, 'hack_squat'],
    [{ name: 'Pendulum Squat', primary_muscle: 'Quads' }, 'hack_squat'],
    [{ name: 'Hack Squat Calf Raise', primary_muscle: 'Calves' }, 'calf_raise'],
    [{ name: '45° Leg Press', primary_muscle: 'Quads' }, 'leg_press'],
    [{ name: 'Stiff-Leg Deadlift (SLDL)', primary_muscle: 'Hamstrings' }, 'hip_hinge'],
    [{ name: 'Sumo Barbell Deadlift', primary_muscle: 'Glutes' }, 'hip_hinge'],
    [{ name: 'Trap Bar Deadlift', primary_muscle: 'Full Body' }, 'hip_hinge'],
    [{ name: 'Ab Crunch', primary_muscle: 'Core' }, 'core_crunch'],
    [{ name: 'Barbell Bench Press', primary_muscle: 'Chest' }, 'bench_press'],
    [{ name: 'Bodyweight Pull-Up', primary_muscle: 'Back' }, 'pull_up'],
    [{ name: 'Hamstring Curl', primary_muscle: 'Hamstrings' }, 'leg_curl'],
    [{ name: 'Hip Adduction Machine', primary_muscle: 'Adductors' }, 'hip_adduction'],
    [{ name: 'Seated Hip Abduction Machine', primary_muscle: 'Glutes' }, 'hip_adduction'],
    [{ name: 'Incline Chest Press', primary_muscle: 'Chest' }, 'incline_press'],
    [{ name: 'Kelso Shrug', primary_muscle: 'Traps' }, 'shrug'],
    [{ name: 'Barbell Shrug', primary_muscle: 'Shoulders' }, 'shrug'],
    [{ name: 'Lat Pulldown', primary_muscle: 'Back' }, 'lat_pulldown'],
    [{ name: 'Leg Extension', primary_muscle: 'Quadriceps' }, 'leg_extension'],
    [{ name: 'Machine Cable Row (Flared Elbows)', primary_muscle: 'Back' }, 'seated_row'],
    [{ name: 'Machine Chest Fly', primary_muscle: 'Chest' }, 'chest_fly'],
    [{ name: 'Rear Delt Fly', primary_muscle: 'Shoulders' }, 'rear_delt_fly'],
    [{ name: 'Deficit Push-Up', primary_muscle: 'Chest' }, 'push_up'],
    [{ name: 'Seated Calf Raise', primary_muscle: 'Calves' }, 'calf_raise'],
    [{ name: 'Standing Calf Raise', primary_muscle: 'Calves' }, 'calf_raise'],
    [{ name: 'Single arm tricep extension', primary_muscle: 'Triceps' }, 'tricep_extension'],
    [{ name: 'Behind-the-Back Barbell Wrist Curl', primary_muscle: 'Forearms' }, 'bicep_curl'],
    [{ name: 'Standing Barbell Curl', primary_muscle: 'Biceps' }, 'bicep_curl'],
  ];

  for (const [input, expected] of cases) {
    const pattern = inferPosturePattern(input);
    assert.equal(pattern, expected, `${input.name} should infer ${expected}, got ${pattern}`);
    const tmpl = getPostureTemplate(input);
    assert.ok(tmpl.posture_frames.start?.joints, `${input.name} missing start joints`);
    assert.ok(tmpl.posture_frames.end?.joints, `${input.name} missing end joints`);
  }

  assert.equal(Object.keys(POSTURE_FRAMES_BY_PATTERN).length, 29);
});

test('themes: validates Stone & Slate default, 11 themes, and color mode helpers', () => {
  assert.equal(DEFAULT_THEME, 'stone');
  assert.equal(DEFAULT_COLOR_MODE, 'system');
  assert.equal(THEME_DEFINITIONS.length, 11);
  for (const def of THEME_DEFINITIONS) {
    assert.equal(isValidThemeId(def.id), true);
    assert.ok(def.preview.canvas.startsWith('#'));
    assert.ok(def.preview.surface.startsWith('#'));
    assert.ok(def.preview.accent.startsWith('#'));
  }
  const stone = THEME_DEFINITIONS.find((t) => t.id === 'stone');
  assert.ok(stone?.darkPreview);
  assert.equal(getThemeMetaColor(stone, 'light'), '#F6F5F2');
  assert.equal(getThemeMetaColor(stone, 'dark'), '#111214');

  assert.equal(isValidThemeId('unknown'), false);
  assert.equal(isValidThemeId(null), false);

  assert.equal(isValidColorMode('system'), true);
  assert.equal(isValidColorMode('light'), true);
  assert.equal(isValidColorMode('dark'), true);
  assert.equal(isValidColorMode('auto'), false);
  assert.equal(isValidColorMode(null), false);

  assert.equal(resolveColorMode('system', true), 'dark');
  assert.equal(resolveColorMode('system', false), 'light');
  assert.equal(resolveColorMode('light', true), 'light');
  assert.equal(resolveColorMode('dark', false), 'dark');
});

test('progressionEngine: buildCoachAdviceSentence renders clear bolded aim sentences', () => {
  const unitPrefs = { show_kg: true, show_lbs: false, primary_mass_unit: 'kg' };
  const config = {
    exerciseId: 'hack-1',
    exerciseName: 'Hack Squat',
    targetSets: 2,
    repMin: 6,
    repMax: 10,
    weightStepKg: 2.5,
  };

  const baseline = calculateNextSessionTarget(config, []);
  const baseText = buildCoachAdviceSentence(baseline, config, 0, unitPrefs)
    .map((p) => p.text)
    .join('');
  assert.ok(baseText.includes('6 clean reps'));

  const jump = calculateNextSessionTarget(config, [
    {
      workoutLogId: 'w1',
      startedAt: '2026-12-01T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 100, reps: 10, isEstimated: false },
        { setNumber: 2, weightKg: 100, reps: 10, isEstimated: false },
      ],
    },
  ]);
  const jumpParts = buildCoachAdviceSentence(jump, config, 0, unitPrefs);
  assert.ok(jumpParts.some((p) => p.bold && p.text.includes('102.5 kg')));
  assert.ok(jumpParts.some((p) => p.bold && p.text.includes('6 clean reps')));
});

test('offlineWorkoutQueue: enqueueWorkoutOp compacts redundant ops and cancels unsynced deletes', () => {
  let queue = [];
  queue = enqueueWorkoutOp(queue, {
    id: 'op-1',
    op: 'start_session',
    payload: {
      id: 'wlog-1',
      user_id: 'u1',
      split_id: 's1',
      title: 'Push',
      session_type: 'regular',
      started_at: '2026-12-04T00:00:00Z',
    },
  });
  queue = enqueueWorkoutOp(queue, {
    id: 'op-2',
    op: 'upsert_set',
    payload: {
      id: 'set-local-1',
      user_id: 'u1',
      workout_log_id: 'wlog-1',
      exercise_id: 'ex-1',
      split_exercise_id: 'se-1',
      set_number: 1,
      weight_kg: 80,
      reps: 8,
      is_estimated: false,
      is_warmup: false,
      logged_at: '2026-12-04T00:01:00Z',
    },
  });
  // Update same unsynced set in-place
  queue = enqueueWorkoutOp(queue, {
    id: 'op-3',
    op: 'upsert_set',
    payload: {
      id: 'set-local-1',
      user_id: 'u1',
      workout_log_id: 'wlog-1',
      exercise_id: 'ex-1',
      split_exercise_id: 'se-1',
      set_number: 1,
      weight_kg: 85,
      reps: 9,
      is_estimated: true,
      is_warmup: false,
      logged_at: '2026-12-04T00:01:30Z',
    },
  });
  assert.equal(queue.length, 2);
  assert.equal(queue[1].payload.weight_kg, 85);

  // Deleting an unsynced set cancels its pending upsert without enqueueing delete_set
  queue = enqueueWorkoutOp(queue, {
    id: 'op-4',
    op: 'delete_set',
    payload: { id: 'set-local-1', user_id: 'u1' },
  });
  assert.equal(queue.length, 1);

  // Deleting an already-synced set appends delete_set cleanly
  queue = enqueueWorkoutOp(queue, {
    id: 'op-5',
    op: 'delete_set',
    payload: { id: 'set-remote-99', user_id: 'u1' },
  });
  assert.equal(queue.length, 2);
  assert.equal(queue[1].op, 'delete_set');
});

test('nutritionShare: parses fenced example JSON, supports exports, and includes AI prompt', () => {
  const fenced = '```json\n' + NUTRITION_EXAMPLE_JSON + '\n```';
  const parsed = parseAndValidateNutritionImport(fenced);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.payload.ingredients.length, 3);
    assert.equal(parsed.payload.meals.length, 1);
    assert.equal(parsed.payload.meals[0].name, 'High-Protein Oats');
    assert.equal(parsed.payload.ingredients[0].micros.fibre, 10.6);
  }

  const serialized = serializeNutritionForExport({
    foodItems: [
      {
        id: 'f1',
        user_id: 'u1',
        name: 'Egg Whites',
        brand: null,
        serving_size: 100,
        serving_unit: 'ml',
        energy_kcal: 52,
        protein_g: 11,
        carbs_g: 0.7,
        fat_g: 0.2,
        micros: {},
        is_archived: false,
        created_at: '',
        updated_at: '',
      },
    ],
    meals: [
      {
        id: 'm1',
        user_id: 'u1',
        name: 'Quick Omelette',
        meal_slot: 'breakfast',
        notes: null,
        is_archived: false,
        created_at: '',
        updated_at: '',
      },
    ],
    mealIngredients: [
      {
        id: 'mi1',
        user_id: 'u1',
        meal_id: 'm1',
        food_item_id: 'f1',
        quantity: 2,
        sort_order: 0,
        created_at: '',
      },
    ],
    mealSchedules: [],
  });
  const roundTrip = parseAndValidateNutritionImport(serialized.json);
  assert.equal(roundTrip.ok, true);
  if (roundTrip.ok) {
    assert.equal(roundTrip.payload.meals[0].ingredients[0].ingredient_name, 'Egg Whites');
    assert.equal(roundTrip.payload.meals[0].ingredients[0].quantity, 2);
  }

  assert.ok(NUTRITION_AI_PROMPT.includes('coach.nutrition.v1'));
  assert.ok(NUTRITION_AI_PROMPT.includes('kJ / 4.184'));
});

test('splitShare: parses fenced single & multi-split payloads and exposes AI prompt', () => {
  const single = parseAndValidateSplitImportMany('```json\n' + WORKOUT_EXAMPLE_JSON + '\n```');
  assert.equal(single.ok, true);
  if (single.ok) {
    assert.equal(single.payloads.length, 1);
    assert.equal(single.payloads[0].name, 'Push Day');
  }

  const parsedExample = JSON.parse(WORKOUT_EXAMPLE_JSON);
  const multi = parseAndValidateSplitImportMany(
    JSON.stringify({
      splits: [parsedExample, { ...parsedExample, name: 'Pull Day' }],
    })
  );
  assert.equal(multi.ok, true);
  if (multi.ok) {
    assert.equal(multi.payloads.length, 2);
    assert.equal(multi.payloads[1].name, 'Pull Day');
  }

  assert.ok(WORKOUT_AI_PROMPT.includes('kinetic.split.v2'));
});

test('offlineWorkoutQueue: flushWorkoutQueue drains FIFO, retries after network failure, syncs deletes, and clears storage', async () => {
  const store = new Map();
  const prevWindow = globalThis.window;
  globalThis.window = {
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
  };

  try {
    const userId = 'qa-offline-user';
    const queueKey = getQueueStorageKey(userId);
    const ops = [
      {
        id: 'q1',
        op: 'start_session',
        payload: {
          id: 'wlog-9',
          user_id: userId,
          split_id: 'split-9',
          title: 'Hack Squat Day',
          session_type: 'regular',
          started_at: '2026-12-04T00:00:00Z',
        },
      },
      {
        id: 'q2',
        op: 'upsert_set',
        payload: {
          id: 'set-9a',
          user_id: userId,
          workout_log_id: 'wlog-9',
          exercise_id: 'ex-1',
          split_exercise_id: 'se-1',
          set_number: 1,
          weight_kg: 100,
          reps: 8,
          is_estimated: false,
          is_warmup: false,
          logged_at: '2026-12-04T00:01:00Z',
        },
      },
      {
        id: 'q3',
        op: 'delete_set',
        payload: { id: 'set-old-remote', user_id: userId },
      },
      {
        id: 'q4',
        op: 'complete_session',
        payload: {
          id: 'wlog-9',
          user_id: userId,
          completed_at: '2026-12-04T00:10:00Z',
        },
      },
    ];

    writeWorkoutQueue(userId, ops);
    assert.equal(readWorkoutQueue(userId).length, 4);

    // 1. Simulate offline transient failure on 2nd op (upsert_set) -> preserves remaining 3 ops
    let callCount = 0;
    const offlineMockSupabase = {
      from(table) {
        return {
          upsert: async () => {
            callCount += 1;
            if (table === 'set_logs' && callCount === 2) {
              throw new Error('Failed to fetch');
            }
            return { error: null };
          },
          delete: () => ({ eq: () => ({ eq: async () => ({ error: null }) }) }),
          update: () => ({ eq: () => ({ eq: async () => ({ error: null }) }) }),
        };
      },
    };

    const firstPass = await flushWorkoutQueue(offlineMockSupabase, userId);
    assert.equal(firstPass.offline, true);
    assert.equal(firstPass.syncedCount, 1);
    assert.equal(firstPass.remainingCount, 3);
    assert.equal(store.has(queueKey), true);

    // 2. Simulate reconnect -> drains remaining upsert_set, delete_set, complete_session and clears localStorage key
    const executed = [];
    const onlineMockSupabase = {
      from(table) {
        return {
          upsert: async (payload, opts) => {
            executed.push({ table, action: 'upsert', id: payload.id, opts });
            return { error: null };
          },
          delete: () => ({
            eq: (_col1, id) => ({
              eq: async (_col2, uid) => {
                executed.push({ table, action: 'delete', id, uid });
                return { error: null };
              },
            }),
          }),
          update: (patch) => ({
            eq: (_col1, id) => ({
              eq: async (_col2, uid) => {
                executed.push({ table, action: 'update', id, uid, patch });
                return { error: null };
              },
            }),
          }),
        };
      },
    };

    const secondPass = await flushWorkoutQueue(onlineMockSupabase, userId);
    assert.equal(secondPass.offline, false);
    assert.equal(secondPass.syncedCount, 3);
    assert.equal(secondPass.remainingCount, 0);
    assert.equal(readWorkoutQueue(userId).length, 0);
    assert.equal(store.has(queueKey), false);
    assert.deepEqual(
      executed.map((e) => `${e.table}:${e.action}:${e.id}`),
      [
        'set_logs:upsert:set-9a',
        'set_logs:delete:set-old-remote',
        'workout_logs:update:wlog-9',
      ]
    );
  } finally {
    if (prevWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = prevWindow;
    }
  }
});

