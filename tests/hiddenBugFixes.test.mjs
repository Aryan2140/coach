import test from 'node:test';
import assert from 'node:assert/strict';
import { formatLocalIsoDate, getTodayIsoDate } from '../src/lib/schedule.ts';
import { parseAndValidateSplitImport } from '../src/lib/splitShare.ts';
import {
  parseAndValidateNutritionImport,
  serializeNutritionForExport,
} from '../src/lib/nutritionShare.ts';
import {
  MAX_DEAD_LETTER_OPS,
  clearWorkoutStorageForUser,
  flushWorkoutQueue,
  isAuthError,
  purgeAllOfflineWorkoutStorage,
  readDeadLetterQueue,
  readWorkoutQueue,
  truncateWorkoutQueue,
  writeDeadLetterQueue,
  writeWorkoutQueue,
} from '../src/lib/offlineWorkoutQueue.ts';
import {
  MAX_PUSH_AUTH_LENGTH,
  MAX_PUSH_ENDPOINT_LENGTH,
  MAX_PUSH_P256DH_LENGTH,
  buildNotificationPreferencesPatch,
  validatePushSubscriptionInput,
  validateUnsubscribeInput,
} from '../src/lib/notifications.ts';
import { lookupBarcodeWithFallback } from '../src/lib/barcodeLookup.ts';

function createMemoryStorage() {
  const store = new Map();
  return {
    get length() {
      return store.size;
    },
    key(index) {
      return Array.from(store.keys())[index] ?? null;
    },
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

function withMockWindow(fn) {
  const prevWindow = globalThis.window;
  const prevNavigator = globalThis.navigator;
  const storage = createMemoryStorage();
  globalThis.window = { localStorage: storage };
  Object.defineProperty(globalThis, 'navigator', {
    value: { onLine: true },
    configurable: true,
    writable: true,
  });
  return Promise.resolve()
    .then(() => fn(storage))
    .finally(() => {
      if (prevWindow === undefined) {
        delete globalThis.window;
      } else {
        globalThis.window = prevWindow;
      }
      if (prevNavigator !== undefined) {
        Object.defineProperty(globalThis, 'navigator', {
          value: prevNavigator,
          configurable: true,
          writable: true,
        });
      }
    });
}

function makeStart(id, userId = 'u1') {
  return {
    id: `op-start-${id}`,
    op: 'start_session',
    payload: {
      id,
      user_id: userId,
      split_id: null,
      title: 'Push',
      session_type: 'regular',
      started_at: '2026-12-18T10:00:00.000Z',
    },
  };
}

function makeSet(id, workoutLogId, userId = 'u1', setNum = 1) {
  return {
    id: `op-set-${id}`,
    op: 'upsert_set',
    payload: {
      id,
      user_id: userId,
      workout_log_id: workoutLogId,
      exercise_id: 'ex-1',
      split_exercise_id: null,
      set_number: setNum,
      weight_kg: 60,
      reps: 8,
      is_estimated: false,
      is_warmup: false,
      logged_at: '2026-12-18T10:05:00.000Z',
    },
  };
}

test('formatLocalIsoDate formats local calendar date and share helpers default anchor_date to getTodayIsoDate', () => {
  const localMorning = new Date(2026, 11, 18, 0, 15, 0);
  assert.equal(formatLocalIsoDate(localMorning), '2026-12-18');
  assert.equal(formatLocalIsoDate(new Date(2026, 0, 5, 23, 59, 0)), '2026-01-05');

  const todayLocal = getTodayIsoDate();

  const splitParsed = parseAndValidateSplitImport(
    JSON.stringify({
      name: 'Push',
      exercises: [{ exercise_name: 'Bench Press', target_sets: 3, rep_min: 6, rep_max: 10 }],
    })
  );
  assert.equal(splitParsed.ok, true);
  assert.equal(splitParsed.payload.anchor_date, todayLocal);

  const mealParsed = parseAndValidateNutritionImport(
    JSON.stringify({
      ingredients: [
        { name: 'Oats', serving_size: 100, serving_unit: 'g', energy_kcal: 380, protein_g: 13, carbs_g: 66, fat_g: 7 },
      ],
      meals: [
        {
          name: 'Breakfast',
          meal_slot: 'breakfast',
          ingredients: [{ ingredient_name: 'Oats', quantity: 1 }],
        },
      ],
    })
  );
  assert.equal(mealParsed.ok, true);
  assert.equal(mealParsed.payload.meals[0].schedule.anchor_date, todayLocal);

  const exported = serializeNutritionForExport({
    foodItems: [
      {
        id: 'f1',
        user_id: 'u1',
        name: 'Oats',
        brand: null,
        serving_size: 100,
        serving_unit: 'g',
        energy_kcal: 380,
        protein_g: 13,
        carbs_g: 66,
        fat_g: 7,
        micros: {},
        created_at: '',
        updated_at: '',
      },
    ],
    meals: [
      {
        id: 'm1',
        user_id: 'u1',
        name: 'Breakfast',
        meal_slot: 'breakfast',
        notes: null,
        created_at: '',
        updated_at: '',
      },
    ],
    mealIngredients: [
      { id: 'mi1', user_id: 'u1', meal_id: 'm1', food_item_id: 'f1', quantity: 1, sort_order: 0 },
    ],
    mealSchedules: [],
  });
  assert.equal(exported.payload.meals[0].schedule.anchor_date, todayLocal);
});

test('truncateWorkoutQueue preserves referenced start_session ops and keeps total <= maxOps', () => {
  const prevWarn = console.warn;
  console.warn = () => {};
  try {
    const queue = [
      makeStart('log-old'),
      makeSet('s0', 'log-old', 'u1', 1),
      makeSet('s1', 'log-old', 'u1', 2),
      makeSet('s2', 'log-old', 'u1', 3),
      makeSet('s3', 'log-old', 'u1', 4),
    ];
    const truncated = truncateWorkoutQueue(queue, 3);
    assert.equal(truncated.length, 3);
    assert.equal(truncated[0].op, 'start_session');
    assert.equal(truncated[0].payload.id, 'log-old');
    assert.deepEqual(
      truncated.slice(1).map((o) => o.payload.id),
      ['s2', 's3']
    );
  } finally {
    console.warn = prevWarn;
  }
});

test('flushWorkoutQueue keeps auth/401 errors in queue and moves permanent errors to dead-letter queue', async () => {
  const prevWarn = console.warn;
  console.warn = () => {};
  try {
    await withMockWindow(async () => {
      assert.equal(isAuthError({ status: 401, message: 'Unauthorized' }), true);
      assert.equal(isAuthError({ code: 'PGRST301', message: 'JWT expired' }), true);
      assert.equal(isAuthError({ code: '23503', message: 'violates foreign key constraint' }), false);

      const userId = 'u1';
      writeWorkoutQueue(userId, [makeSet('set-auth', 'log-1', userId, 1)]);

      const authFailSupabase = {
        from() {
          return {
            upsert() {
              return Promise.resolve({ error: { status: 401, code: 'PGRST301', message: 'JWT expired' } });
            },
          };
        },
      };

      const authRes = await flushWorkoutQueue(authFailSupabase, userId);
      assert.equal(authRes.offline, false);
      assert.equal(authRes.remainingCount, 1);
      assert.equal(authRes.deadLetterCount, 0);
      assert.equal(readWorkoutQueue(userId).length, 1);
      assert.equal(readDeadLetterQueue(userId).length, 0);
      assert.match(authRes.lastError ?? '', /Session expired/i);

      // Permanent FK/constraint error moves to dead-letter queue and does not block subsequent ops
      writeWorkoutQueue(userId, [
        makeSet('set-bad', 'log-missing', userId, 1),
        makeSet('set-good', 'log-ok', userId, 2),
      ]);
      const fkSupabase = {
        from() {
          return {
            upsert(payload) {
              if (payload.id === 'set-bad') {
                return Promise.resolve({
                  error: { code: '23503', message: 'violates foreign key constraint' },
                });
              }
              return Promise.resolve({ error: null });
            },
          };
        },
      };

      const fkRes = await flushWorkoutQueue(fkSupabase, userId);
      assert.equal(fkRes.syncedCount, 1);
      assert.equal(fkRes.remainingCount, 0);
      assert.equal(fkRes.deadLetterCount, 1);
      assert.equal(readWorkoutQueue(userId).length, 0);
      const dead = readDeadLetterQueue(userId);
      assert.equal(dead.length, 1);
      assert.equal(dead[0].op.payload.id, 'set-bad');
      assert.match(dead[0].error, /foreign key/i);

      // Dead-letter cap and purge
      const manyDead = Array.from({ length: MAX_DEAD_LETTER_OPS + 10 }, (_, i) => ({
        op: makeSet(`d-${i}`, 'log-x', userId, 1),
        error: 'constraint',
        failedAt: '2026-12-18T10:00:00.000Z',
      }));
      writeDeadLetterQueue(userId, manyDead);
      assert.equal(readDeadLetterQueue(userId).length, MAX_DEAD_LETTER_OPS);

      clearWorkoutStorageForUser(userId);
      assert.equal(readDeadLetterQueue(userId).length, 0);

      writeDeadLetterQueue(userId, [dead[0]]);
      purgeAllOfflineWorkoutStorage();
      assert.equal(readDeadLetterQueue(userId).length, 0);
    });
  } finally {
    console.warn = prevWarn;
  }
});

test('validatePushSubscriptionInput enforces valid HTTPS URL and length bounds', () => {
  const valid = validatePushSubscriptionInput({
    endpoint: 'https://fcm.googleapis.com/fcm/send/abc123',
    p256dh: 'BPk_valid_p256dh_key',
    auth: 'valid_auth_secret',
  });
  assert.equal(valid.ok, true);

  assert.equal(
    validatePushSubscriptionInput({
      endpoint: 'http://insecure.example/push',
      p256dh: 'k',
      auth: 'a',
    }).ok,
    false
  );
  assert.equal(
    validatePushSubscriptionInput({
      endpoint: 'https://',
      p256dh: 'k',
      auth: 'a',
    }).ok,
    false
  );
  assert.equal(
    validatePushSubscriptionInput({
      endpoint: `https://example.com/${'x'.repeat(MAX_PUSH_ENDPOINT_LENGTH)}`,
      p256dh: 'k',
      auth: 'a',
    }).ok,
    false
  );
  assert.equal(
    validatePushSubscriptionInput({
      endpoint: 'https://example.com/push',
      p256dh: 'k'.repeat(MAX_PUSH_P256DH_LENGTH + 1),
      auth: 'a',
    }).ok,
    false
  );
  assert.equal(
    validatePushSubscriptionInput({
      endpoint: 'https://example.com/push',
      p256dh: 'k',
      auth: 'a'.repeat(MAX_PUSH_AUTH_LENGTH + 1),
    }).ok,
    false
  );
});

test('validateUnsubscribeInput requires explicit endpoint or all:true', () => {
  assert.equal(validateUnsubscribeInput(null).ok, false);
  assert.equal(validateUnsubscribeInput({}).ok, false);
  assert.equal(validateUnsubscribeInput({ endpoint: '' }).ok, false);
  assert.equal(validateUnsubscribeInput({ endpoint: 'http://bad.example/push' }).ok, false);
  assert.equal(validateUnsubscribeInput({ all: false }).ok, false);

  const single = validateUnsubscribeInput({
    endpoint: 'https://web.push.apple.com/QABCD',
  });
  assert.deepEqual(single, {
    ok: true,
    mode: 'single',
    endpoint: 'https://web.push.apple.com/QABCD',
  });

  assert.deepEqual(validateUnsubscribeInput({ all: true }), {
    ok: true,
    mode: 'all',
  });
  assert.deepEqual(validateUnsubscribeInput({ id: 'sub-123' }), {
    ok: true,
    mode: 'by_id',
    id: 'sub-123',
  });
  assert.equal(validateUnsubscribeInput({ others: true }).ok, false);
  assert.equal(
    validateUnsubscribeInput({ others: true, keepEndpoint: 'http://bad.example' }).ok,
    false
  );
  assert.deepEqual(
    validateUnsubscribeInput({
      others: true,
      keepEndpoint: 'https://push.example/current',
    }),
    {
      ok: true,
      mode: 'others',
      keepEndpoint: 'https://push.example/current',
    }
  );
});

test('buildNotificationPreferencesPatch returns only explicitly supplied normalized fields', () => {
  const patch = buildNotificationPreferencesPatch(
    {
      split_reminder_enabled: true,
      eod_nudge_min_kcal_percent: 250,
      unknown_column: 'ignored',
      timezone: 'Invalid/Zone',
    },
    'u1',
    'UTC'
  );
  assert.deepEqual(patch, {
    split_reminder_enabled: true,
    eod_nudge_min_kcal_percent: 100,
    timezone: 'UTC',
  });
  assert.equal('hydration_enabled' in patch, false);
  assert.equal('unknown_column' in patch, false);
});

test('lookupBarcodeWithFallback logs warning when writeCache rejects without failing lookup', async () => {
  const warnings = [];
  const prevWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
  try {
    const result = await lookupBarcodeWithFallback('9300601000018', {
      readCache: async () => null,
      writeCache: async () => {
        throw new Error('RLS denied');
      },
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          status: 1,
          product: {
            product_name: 'Greek Yogurt',
            brands: 'TestBrand',
            serving_size: '150g',
            serving_quantity: 150,
            nutriments: {
              'energy-kcal_100g': 90,
              proteins_100g: 10,
              carbohydrates_100g: 4,
              fat_100g: 3.5,
              fiber_100g: 0,
            },
          },
        }),
      }),
    });
    assert.equal(result.found, true);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /Failed to cache Open Food Facts v2 product/i);
    assert.match(warnings[0], /RLS denied/i);
  } finally {
    console.warn = prevWarn;
  }
});
