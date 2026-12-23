import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildExerciseListItems,
  getResumeSetIndex,
  getSetProgressionHighlight,
  hydrateTodaySplitLoggedSlots,
  toLocalIsoDate,
} from '../src/lib/workoutHelpers.ts';
import {
  createDefaultProgressLayout,
  moveProgressChart,
  normalizeProgressLayout,
} from '../src/lib/progressLayout.ts';
import {
  buildExercisePRBoard,
  buildMuscleBalanceSummary,
  buildMuscleVolumeLandmarks,
  buildRepRangeDistribution,
} from '../src/lib/progressAnalytics.ts';

test('getResumeSetIndex preserves set progress when returning after set 2/3', () => {
  const loggedSlots = {
    'se-1:0': { setLogId: 'log-1' },
    'se-1:1': { setLogId: 'log-2' },
  };
  // Finished Set 1 & Set 2 of 3 -> must return Set 3 (index 2), never Set 1 (index 0)
  assert.equal(getResumeSetIndex('se-1', 3, loggedSlots), 2);

  // Finished all 3/3 -> stays on final set (index 2) unless remembered cursor is valid
  const allDone = { ...loggedSlots, 'se-1:2': { setLogId: 'log-3' } };
  assert.equal(getResumeSetIndex('se-1', 3, allDone), 2);
  assert.equal(getResumeSetIndex('se-1', 3, allDone, 1), 1);

  // Zero logged sets -> returns 0 (or remembered cursor if set)
  assert.equal(getResumeSetIndex('se-2', 3, {}), 0);
  assert.equal(getResumeSetIndex('se-2', 3, {}, 1), 1);
});

test('hydrateTodaySplitLoggedSlots restores today split sets and ignores previous days or unscheduled sets', () => {
  const todayIso = toLocalIsoDate('2026-12-17T10:00:00.000Z');
  const activeQueue = [
    {
      id: 'se-1',
      user_id: 'u1',
      split_id: 'sp-1',
      exercise_id: 'ex-1',
      sort_order: 0,
      target_sets: 3,
      short_target_sets: 2,
      include_in_short: true,
      rep_min: 6,
      rep_max: 8,
      weight_step_kg: 2.5,
      rest_seconds: 120,
      is_active: true,
      notes: null,
      created_at: '',
      updated_at: '',
    },
  ];

  const history = {
    'ex-1': [
      {
        workoutLogId: 'wl-today',
        startedAt: '2026-12-17T10:00:00.000Z',
        sets: [
          {
            setLogId: 's1',
            setNumber: 1,
            weightKg: 80,
            reps: 8,
            isEstimated: false,
            loggedAt: '2026-12-17T10:05:00.000Z',
            splitExerciseId: 'se-1',
          },
          {
            setLogId: 's2',
            setNumber: 2,
            weightKg: 80,
            reps: 7,
            isEstimated: false,
            loggedAt: '2026-12-17T10:09:00.000Z',
            splitExerciseId: 'se-1',
          },
          {
            setLogId: 's-unsched',
            setNumber: 3,
            weightKg: 60,
            reps: 10,
            isEstimated: false,
            loggedAt: '2026-12-17T10:15:00.000Z',
            splitExerciseId: null,
          },
        ],
      },
      {
        workoutLogId: 'wl-old',
        startedAt: '2026-12-10T10:00:00.000Z',
        sets: [
          {
            setLogId: 's-old',
            setNumber: 3,
            weightKg: 75,
            reps: 8,
            isEstimated: false,
            loggedAt: '2026-12-10T10:12:00.000Z',
            splitExerciseId: 'se-1',
          },
        ],
      },
    ],
  };

  const hydrated = hydrateTodaySplitLoggedSlots(activeQueue, history, todayIso, null);
  assert.ok(hydrated['se-1:0']);
  assert.ok(hydrated['se-1:1']);
  assert.equal(hydrated['se-1:2'], undefined);
  assert.equal(getResumeSetIndex('se-1', 3, hydrated), 2);
});

test('buildExerciseListItems greys out all exercises when nothing is logged today', () => {
  const todayIso = toLocalIsoDate('2026-12-17T10:00:00.000Z');
  const activeQueue = [
    {
      id: 'se-1',
      user_id: 'u1',
      split_id: 'sp-1',
      exercise_id: 'ex-1',
      sort_order: 0,
      target_sets: 2,
      short_target_sets: null,
      include_in_short: true,
      rep_min: 5,
      rep_max: 8,
      weight_step_kg: 2.5,
      rest_seconds: 120,
      is_active: true,
      notes: null,
      created_at: '',
      updated_at: '',
    },
    {
      id: 'se-2',
      user_id: 'u1',
      split_id: 'sp-1',
      exercise_id: 'ex-2',
      sort_order: 1,
      target_sets: 3,
      short_target_sets: null,
      include_in_short: true,
      rep_min: 6,
      rep_max: 8,
      weight_step_kg: 2.5,
      rest_seconds: 120,
      is_active: true,
      notes: null,
      created_at: '',
      updated_at: '',
    },
  ];
  const exercisesById = new Map([
    ['ex-1', { id: 'ex-1', name: 'Hack Squat' }],
    ['ex-2', { id: 'ex-2', name: 'Incline Chest Press' }],
  ]);

  const items = buildExerciseListItems({
    activeQueue,
    sessionMode: 'regular',
    exercisesById,
    loggedSlots: {},
    historyByExercise: {},
    todayIso,
    activeWorkoutLogId: null,
  });

  assert.equal(items.length, 2);
  assert.equal(items[0].status, 'idle');
  assert.equal(items[1].status, 'idle');
});

test('buildExerciseListItems marks completed/partial/missed and interleaves unscheduled exercises by timestamp', () => {
  const todayIso = toLocalIsoDate('2026-12-17T10:00:00.000Z');
  const makeSe = (id, exId, order, sets) => ({
    id,
    user_id: 'u1',
    split_id: 'sp-1',
    exercise_id: exId,
    sort_order: order,
    target_sets: sets,
    short_target_sets: null,
    include_in_short: true,
    rep_min: 6,
    rep_max: 8,
    weight_step_kg: 2.5,
    rest_seconds: 120,
    is_active: true,
    notes: null,
    created_at: '',
    updated_at: '',
  });

  const activeQueue = [
    makeSe('se-1', 'ex-1', 0, 2),
    makeSe('se-2', 'ex-2', 1, 3),
    makeSe('se-3', 'ex-3', 2, 2),
  ];

  const exercisesById = new Map([
    ['ex-1', { id: 'ex-1', name: 'Hack Squat' }],
    ['ex-2', { id: 'ex-2', name: 'Incline Chest Press' }],
    ['ex-3', { id: 'ex-3', name: 'Leg Extension' }],
    ['ex-extra', { id: 'ex-extra', name: 'Cable Fly' }],
  ]);

  const historyByExercise = {
    'ex-1': [
      {
        workoutLogId: 'wl-1',
        startedAt: '2026-12-17T10:00:00.000Z',
        sets: [
          {
            setLogId: 's1',
            setNumber: 1,
            weightKg: 100,
            reps: 8,
            isEstimated: false,
            loggedAt: '2026-12-17T10:01:00.000Z',
            splitExerciseId: 'se-1',
          },
          {
            setLogId: 's2',
            setNumber: 2,
            weightKg: 100,
            reps: 8,
            isEstimated: false,
            loggedAt: '2026-12-17T10:04:00.000Z',
            splitExerciseId: 'se-1',
          },
        ],
      },
    ],
    // Unscheduled exercise recorded AFTER Hack Squat (10:01) and BEFORE Incline Chest Press (10:15)
    'ex-extra': [
      {
        workoutLogId: 'wl-1',
        startedAt: '2026-12-17T10:00:00.000Z',
        sets: [
          {
            setLogId: 'su1',
            setNumber: 1,
            weightKg: 25,
            reps: 12,
            isEstimated: false,
            loggedAt: '2026-12-17T10:08:00.000Z',
            splitExerciseId: null,
          },
          {
            setLogId: 'su2',
            setNumber: 2,
            weightKg: 25,
            reps: 11,
            isEstimated: false,
            loggedAt: '2026-12-17T10:11:00.000Z',
            splitExerciseId: null,
          },
        ],
      },
    ],
    // Partially completed (1/3)
    'ex-2': [
      {
        workoutLogId: 'wl-1',
        startedAt: '2026-12-17T10:00:00.000Z',
        sets: [
          {
            setLogId: 's3',
            setNumber: 1,
            weightKg: 70,
            reps: 8,
            isEstimated: false,
            loggedAt: '2026-12-17T10:15:00.000Z',
            splitExerciseId: 'se-2',
          },
        ],
      },
    ],
  };

  const items = buildExerciseListItems({
    activeQueue,
    sessionMode: 'regular',
    exercisesById,
    loggedSlots: {},
    historyByExercise,
    todayIso,
    activeWorkoutLogId: 'wl-1',
  });

  assert.deepEqual(
    items.map((i) => ({
      name: i.exerciseName,
      kind: i.kind,
      completed: i.completedSets,
      target: i.targetSets,
      status: i.status,
    })),
    [
      { name: 'Hack Squat', kind: 'split', completed: 2, target: 2, status: 'completed' },
      { name: 'Cable Fly', kind: 'unscheduled', completed: 2, target: null, status: 'completed' },
      { name: 'Incline Chest Press', kind: 'split', completed: 1, target: 3, status: 'partial' },
      { name: 'Leg Extension', kind: 'split', completed: 0, target: 2, status: 'missed' },
    ]
  );
});

test('progressLayout defaults consistency to top & open, all other charts minimised & visible, and supports reordering/hiding', () => {
  const def = createDefaultProgressLayout();
  assert.deepEqual(def.expanded, {
    consistency: true,
    bodyweight_tdee: false,
    strength: false,
    prs: false,
    overload_velocity: false,
    hypertrophy_volume: false,
    volume: false,
    muscle_balance: false,
    rep_zones: false,
    macro_adherence: false,
    correlation: false,
    cardio: false,
  });
  assert.deepEqual(def.hidden, {
    consistency: false,
    bodyweight_tdee: false,
    strength: false,
    prs: false,
    overload_velocity: false,
    hypertrophy_volume: false,
    volume: false,
    muscle_balance: false,
    rep_zones: false,
    macro_adherence: false,
    correlation: false,
    cardio: false,
  });
  assert.deepEqual(def.order, [
    'consistency',
    'strength',
    'prs',
    'overload_velocity',
    'hypertrophy_volume',
    'volume',
    'muscle_balance',
    'rep_zones',
    'bodyweight_tdee',
    'macro_adherence',
    'correlation',
    'cardio',
  ]);

  // Moving consistency down
  const movedConsistency = moveProgressChart(def.order, 0, 1);
  assert.equal(movedConsistency[0], 'strength');
  assert.equal(movedConsistency[1], 'consistency');

  // Migrating legacy saved order without consistency puts consistency at top and respects consistencyExpanded & hidden
  const normalized = normalizeProgressLayout({
    order: ['cardio', 'cardio', 'strength'],
    expanded: { strength: true, cardio: false, correlation: false, volume: false },
    hidden: { cardio: true },
    consistencyExpanded: false,
  });
  assert.deepEqual(normalized.order, [
    'consistency',
    'cardio',
    'strength',
    'prs',
    'overload_velocity',
    'hypertrophy_volume',
    'volume',
    'muscle_balance',
    'rep_zones',
    'bodyweight_tdee',
    'macro_adherence',
    'correlation',
  ]);
  assert.equal(normalized.expanded.consistency, false);
  assert.equal(normalized.expanded.strength, true);
  assert.equal(normalized.expanded.prs, false);
  assert.equal(normalized.hidden.cardio, true);
  assert.equal(normalized.hidden.prs, false);
});

test('progressAnalytics computes PR board, MEV/MRV landmarks, muscle balance ratios, and rep-range tonnage', () => {
  const todayIso = '2026-12-20';
  const exercises = [
    {
      id: 'ex-bench',
      name: 'Bench Press',
      primary_muscle: 'Chest',
      secondary_muscles: ['Triceps', 'Shoulders'],
      movement_pattern: 'Push',
    },
    {
      id: 'ex-row',
      name: 'Barbell Row',
      primary_muscle: 'Back',
      secondary_muscles: ['Biceps'],
      movement_pattern: 'Pull',
    },
    {
      id: 'ex-squat',
      name: 'Back Squat',
      primary_muscle: 'Quads',
      secondary_muscles: ['Glutes'],
      movement_pattern: 'Squat',
    },
  ];
  const historyByExercise = {
    'ex-bench': [
      {
        workoutLogId: 'w-1',
        startedAt: '2026-12-18T10:00:00Z',
        sets: [
          { setNumber: 1, weightKg: 100, reps: 5, isEstimated: false, isWarmup: false },
          { setNumber: 2, weightKg: 90, reps: 8, isEstimated: false, isWarmup: false },
          { setNumber: 3, weightKg: 60, reps: 10, isEstimated: false, isWarmup: true }, // ignored warmup
        ],
      },
    ],
    'ex-row': [
      {
        workoutLogId: 'w-2',
        startedAt: '2026-12-17T10:00:00Z',
        sets: [
          { setNumber: 1, weightKg: 80, reps: 10, isEstimated: false, isWarmup: false },
          { setNumber: 2, weightKg: 80, reps: 10, isEstimated: false, isWarmup: false },
          { setNumber: 3, weightKg: 80, reps: 10, isEstimated: false, isWarmup: false },
          { setNumber: 4, weightKg: 80, reps: 10, isEstimated: false, isWarmup: false },
        ],
      },
    ],
    'ex-squat': [
      {
        workoutLogId: 'w-3',
        startedAt: '2026-12-15T10:00:00Z',
        sets: [
          { setNumber: 1, weightKg: 120, reps: 15, isEstimated: false, isWarmup: false },
        ],
      },
    ],
  };

  const prs = buildExercisePRBoard({ historyByExercise, exercises, timeframe: '12W', todayIso });
  assert.equal(prs.length, 3);
  const benchPr = prs.find((p) => p.exerciseId === 'ex-bench');
  assert.ok(benchPr);
  assert.equal(benchPr.isRecentPr, true);
  assert.equal(benchPr.heaviestWeightKg, 100);
  assert.equal(benchPr.heaviestReps, 5);
  assert.equal(benchPr.bestE1rmKg, 116.7);

  const landmarks = buildMuscleVolumeLandmarks({ historyByExercise, exercises, todayIso });
  const backLm = landmarks.find((l) => l.muscle === 'Back');
  assert.ok(backLm);
  assert.equal(backLm.directSets, 4);
  assert.equal(backLm.effectiveSets, 4);
  assert.equal(backLm.status, 'below_mev');
  const tricepsLm = landmarks.find((l) => l.muscle === 'Triceps');
  assert.ok(tricepsLm);
  assert.equal(tricepsLm.fractionalSets, 1);

  const balance = buildMuscleBalanceSummary({
    historyByExercise,
    exercises,
    timeframe: '12W',
    todayIso,
  });
  assert.equal(balance.totalWorkingSets, 7);
  const pushPull = balance.pairs.find((p) => p.id === 'push_pull');
  assert.ok(pushPull);
  assert.equal(pushPull.leftSets, 2);
  assert.equal(pushPull.rightSets, 4);

  const repZones = buildRepRangeDistribution({
    historyByExercise,
    timeframe: '12W',
    todayIso,
  });
  assert.equal(repZones.totalSets, 7);
  assert.equal(repZones.buckets[0].sets, 1); // strength (5 reps)
  assert.equal(repZones.buckets[1].sets, 5); // hypertrophy (8, 10x4)
  assert.equal(repZones.buckets[2].sets, 1); // endurance (15 reps)
  assert.equal(repZones.totalTonnageKg, 100 * 5 + 90 * 8 + 80 * 10 * 4 + 120 * 15);
});

test('getSetProgressionHighlight highlights only the bumped metric (reps or weight) when unlogged', () => {
  // 50kg incline bench: reps increased 6 -> 7, weight stayed at 50kg
  assert.deepEqual(
    getSetProgressionHighlight({
      targetWeightKg: 50,
      previousWeightKg: 50,
      targetReps: 7,
      previousReps: 6,
      currentWeightKg: 50,
      currentReps: 7,
      isAlreadyLogged: false,
    }),
    { isWeightUpgraded: false, isRepsUpgraded: true }
  );

  // Weight increased 50kg -> 52.5kg, reps reset to repMin (6 from 8)
  assert.deepEqual(
    getSetProgressionHighlight({
      targetWeightKg: 52.5,
      previousWeightKg: 50,
      targetReps: 6,
      previousReps: 8,
      currentWeightKg: 52.5,
      currentReps: 6,
      isAlreadyLogged: false,
    }),
    { isWeightUpgraded: true, isRepsUpgraded: false }
  );

  // Already logged -> no highlight
  assert.deepEqual(
    getSetProgressionHighlight({
      targetWeightKg: 50,
      previousWeightKg: 50,
      targetReps: 7,
      previousReps: 6,
      currentWeightKg: 50,
      currentReps: 7,
      isAlreadyLogged: true,
    }),
    { isWeightUpgraded: false, isRepsUpgraded: false }
  );
});

test('calculateNextSessionTarget keeps ramping sets independent (50kg x 8 on Set 1 steps to 52.5kg x 6 while Set 2 holds 55kg x 6)', async () => {
  const { calculateNextSessionTarget } = await import('../src/lib/progressionEngine.ts');
  const target = calculateNextSessionTarget(
    {
      exerciseId: 'incline-press',
      exerciseName: 'Incline Chest Press',
      targetSets: 2,
      repMin: 6,
      repMax: 8,
      weightStepKg: 2.5,
    },
    [
      {
        workoutLogId: 'wl-1',
        startedAt: '2026-12-12T10:00:00.000Z',
        sets: [
          { setNumber: 1, weightKg: 50, reps: 8, isEstimated: false },
          { setNumber: 2, weightKg: 55, reps: 6, isEstimated: false },
        ],
      },
    ]
  );

  assert.deepEqual(target.previousWeightsPerSet, [50, 55]);
  assert.deepEqual(target.previousRepsPerSet, [8, 6]);
  assert.deepEqual(target.targetWeightsPerSet, [52.5, 55]);
  assert.deepEqual(target.targetRepsPerSet, [6, 6]);
  assert.deepEqual(target.targetedSetIndices, [0]);
  assert.equal(target.setTargets[0].isTargetedSet, true);
  assert.equal(target.setTargets[1].isTargetedSet, false);
});


