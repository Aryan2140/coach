import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearServerMacroEstimateCache,
  normalizeMealDescription,
  readServerMacroEstimateCache,
  writeServerMacroEstimateCache,
} from '../src/lib/macroEstimateCache.ts';
import {
  DEFAULT_FOOD_NAME_LIST,
  DEFAULT_MEAL_NAME_LIST,
  DEFAULT_SPLIT_NAME_LIST,
} from '../src/lib/defaultProgramMeta.ts';
import {
  DEFAULT_FOOD_NAMES,
  DEFAULT_MEAL_NAMES,
  DEFAULT_SPLIT_NAMES,
} from '../src/lib/defaultPrograms.ts';
import {
  buildStrengthSeries,
  clearProgressAnalyticsCache,
} from '../src/lib/progressAnalytics.ts';

test('macroEstimateCache normalizes meal strings and preserves exact JSON schema', () => {
  clearServerMacroEstimateCache();
  assert.equal(
    normalizeMealDescription('  200g   Chicken  Breast, 150g Rice  '),
    '200g chicken breast, 150g rice'
  );

  const sample = {
    meal_name: 'Chicken & Rice',
    kcal: 540,
    protein_g: 52.5,
    carbs_g: 55.0,
    fat_g: 9.2,
    fibre_g: 2.1,
    breakdown: [
      {
        item: 'Chicken breast',
        portion: '200g',
        kcal: 330,
        protein_g: 48,
        carbs_g: 0,
        fat_g: 7.2,
      },
    ],
  };

  writeServerMacroEstimateCache('200g Chicken Breast, 150g Rice', sample, 1_000);
  const hit = readServerMacroEstimateCache('  200g   chicken breast, 150g rice ', 2_000);
  assert.deepEqual(hit, sample);

  // Expires after 24h TTL
  const expired = readServerMacroEstimateCache(
    '200g chicken breast, 150g rice',
    1_000 + 25 * 60 * 60 * 1000
  );
  assert.equal(expired, null);
});

test('defaultProgramMeta stays in sync with defaultPrograms.ts', () => {
  assert.deepEqual(new Set(DEFAULT_SPLIT_NAME_LIST), DEFAULT_SPLIT_NAMES);
  assert.deepEqual(new Set(DEFAULT_FOOD_NAME_LIST), DEFAULT_FOOD_NAMES);
  assert.deepEqual(new Set(DEFAULT_MEAL_NAME_LIST), DEFAULT_MEAL_NAMES);
});

test('progressAnalytics memoizes identical historical windows and recomputes on change', () => {
  clearProgressAnalyticsCache();
  const sessions = [
    {
      workoutLogId: 'w1',
      startedAt: '2026-12-01T10:00:00Z',
      sets: [
        {
          setLogId: 's1',
          setNumber: 1,
          weightKg: 100,
          reps: 8,
          isEstimated: false,
          isWarmup: false,
        },
      ],
    },
    {
      workoutLogId: 'w2',
      startedAt: '2026-12-08T10:00:00Z',
      sets: [
        {
          setLogId: 's2',
          setNumber: 1,
          weightKg: 102.5,
          reps: 8,
          isEstimated: false,
          isWarmup: false,
        },
      ],
    },
  ];

  const first = buildStrengthSeries(sessions, '12W', '2026-12-09');
  const second = buildStrengthSeries(sessions, '12W', '2026-12-09');
  assert.equal(first, second, 'expected identical memoized array reference');
  assert.equal(first.length, 2);

  const differentTimeframe = buildStrengthSeries(sessions, '4W', '2026-12-09');
  assert.notEqual(first, differentTimeframe);
});
