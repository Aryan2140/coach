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

test('progressLayout defaults consistency to top & open, progression charts to minimised, and supports reordering', () => {
  const def = createDefaultProgressLayout();
  assert.deepEqual(def.expanded, {
    consistency: true,
    strength: false,
    correlation: false,
    volume: false,
    cardio: false,
  });
  assert.deepEqual(def.order, [
    'consistency',
    'strength',
    'correlation',
    'volume',
    'cardio',
  ]);

  // Moving consistency down
  const movedConsistency = moveProgressChart(def.order, 0, 1);
  assert.deepEqual(movedConsistency, [
    'strength',
    'consistency',
    'correlation',
    'volume',
    'cardio',
  ]);

  // Migrating legacy saved order without consistency puts consistency at top and respects consistencyExpanded
  const normalized = normalizeProgressLayout({
    order: ['cardio', 'cardio', 'strength'],
    expanded: { strength: true, cardio: false, correlation: false, volume: false },
    consistencyExpanded: false,
  });
  assert.deepEqual(normalized.order, [
    'consistency',
    'cardio',
    'strength',
    'correlation',
    'volume',
  ]);
  assert.equal(normalized.expanded.consistency, false);
  assert.equal(normalized.expanded.strength, true);
  assert.equal(normalized.expanded.volume, false);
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


