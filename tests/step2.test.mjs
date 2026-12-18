import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateNextSessionTarget,
  generateDailyPriorityGoal,
} from '../src/lib/progressionEngine.ts';
import { isSplitScheduledOnDate } from '../src/lib/schedule.ts';
import { parseAndValidateSplitImport, serializeSplitForExport } from '../src/lib/splitShare.ts';

const baseConfig = {
  exerciseId: 'ex-incline-db',
  exerciseName: 'Incline Dumbbell Press',
  targetSets: 3,
  repMin: 8,
  repMax: 10,
  weightStepKg: 2.5,
};

test('progressionEngine: baseline when no sessions exist', () => {
  const res = calculateNextSessionTarget(baseConfig, []);
  assert.equal(res.action, 'baseline');
  assert.equal(res.targetWeightKg, null);
  assert.deepEqual(res.targetRepsPerSet, [8, 8, 8]);
});

test('progressionEngine: weight jump + rep reset when all working sets hit repMax', () => {
  const res = calculateNextSessionTarget(baseConfig, [
    {
      workoutLogId: 'w1',
      startedAt: '2026-12-01T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 15, reps: 10, isEstimated: false, isWarmup: true },
        { setNumber: 2, weightKg: 30, reps: 10, isEstimated: false },
        { setNumber: 3, weightKg: 30, reps: 10, isEstimated: false },
        { setNumber: 4, weightKg: 30, reps: 10, isEstimated: false },
      ],
    },
  ]);
  assert.equal(res.action, 'increase_weight');
  assert.equal(res.targetWeightKg, 32.5);
  assert.deepEqual(res.targetRepsPerSet, [8, 8, 8]);
  assert.equal(res.isCloseToJump, false);
});

test('progressionEngine: +1 rep on lagging sets and close-to-jump detection', () => {
  const res = calculateNextSessionTarget(baseConfig, [
    {
      workoutLogId: 'w1',
      startedAt: '2026-12-01T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 30, reps: 10, isEstimated: false },
        { setNumber: 2, weightKg: 30, reps: 10, isEstimated: false },
        { setNumber: 3, weightKg: 30, reps: 9, isEstimated: false },
      ],
    },
  ]);
  assert.equal(res.action, 'add_reps');
  assert.equal(res.targetWeightKg, 30);
  assert.deepEqual(res.targetRepsPerSet, [10, 10, 10]);
  assert.equal(res.isCloseToJump, true);
  assert.equal(res.repsRemainingToJump, 1);
});

test('progressionEngine: estimated previous session holds last clean weight and reps', () => {
  const res = calculateNextSessionTarget(baseConfig, [
    {
      workoutLogId: 'w2',
      startedAt: '2026-12-03T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 32.5, reps: 10, isEstimated: true },
        { setNumber: 2, weightKg: 32.5, reps: 10, isEstimated: true },
        { setNumber: 3, weightKg: 32.5, reps: 10, isEstimated: true },
      ],
    },
    {
      workoutLogId: 'w1',
      startedAt: '2026-11-30T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 30, reps: 10, isEstimated: false },
        { setNumber: 2, weightKg: 30, reps: 9, isEstimated: false },
        { setNumber: 3, weightKg: 30, reps: 8, isEstimated: false },
      ],
    },
  ]);
  assert.equal(res.action, 'confirm_estimated');
  assert.equal(res.targetWeightKg, 30);
  assert.deepEqual(res.targetRepsPerSet, [10, 9, 8]);
});

test('progressionEngine: detects 2+ session stall and generates daily priority goal', () => {
  const stalledSessions = [
    {
      workoutLogId: 'w2',
      startedAt: '2026-12-02T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 100, reps: 8, isEstimated: false },
        { setNumber: 2, weightKg: 100, reps: 8, isEstimated: false },
        { setNumber: 3, weightKg: 100, reps: 7, isEstimated: false },
      ],
    },
    {
      workoutLogId: 'w1',
      startedAt: '2026-11-29T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 100, reps: 8, isEstimated: false },
        { setNumber: 2, weightKg: 100, reps: 8, isEstimated: false },
        { setNumber: 3, weightKg: 100, reps: 7, isEstimated: false },
      ],
    },
  ];

  const squatConfig = {
    exerciseId: 'ex-squat',
    exerciseName: 'Barbell Back Squat',
    targetSets: 3,
    repMin: 8,
    repMax: 10,
    weightStepKg: 2.5,
  };

  const target = calculateNextSessionTarget(squatConfig, stalledSessions);
  assert.equal(target.isStalled, true);
  assert.equal(target.stalledSessionsCount, 2);

  const goalStalled = generateDailyPriorityGoal(
    [{ config: squatConfig, sessions: stalledSessions }],
    { show_kg: true, show_lbs: false, primary_mass_unit: 'kg' }
  );
  assert.equal(goalStalled.category, 'stalled');
  assert.match(goalStalled.headline, /Barbell Back Squat/);
  assert.match(goalStalled.headline, /100 kg/);

  // Close to jump overrides stall when present
  const goalClose = generateDailyPriorityGoal(
    [
      { config: squatConfig, sessions: stalledSessions },
      {
        config: baseConfig,
        sessions: [
          {
            workoutLogId: 'w3',
            startedAt: '2026-12-02T10:00:00Z',
            sets: [
              { setNumber: 1, weightKg: 30, reps: 10, isEstimated: false },
              { setNumber: 2, weightKg: 30, reps: 10, isEstimated: false },
              { setNumber: 3, weightKg: 30, reps: 9, isEstimated: false },
            ],
          },
        ],
      },
    ],
    { show_kg: true, show_lbs: false, primary_mass_unit: 'kg' }
  );
  assert.equal(goalClose.category, 'close_to_jump');
  assert.match(goalClose.headline, /Incline Dumbbell Press/);
  assert.match(goalClose.headline, /32\.5 kg/);
});

test('schedule: evaluates daily, weekdays, interval_days, interval_weeks, fortnightly', () => {
  assert.equal(
    isSplitScheduledOnDate(
      {
        is_active: true,
        recurrence_type: 'weekdays',
        weekdays: [1, 3, 5],
        interval_value: 1,
        anchor_date: '2026-12-01',
      },
      '2026-12-02' // Wednesday (3)
    ),
    true
  );
  assert.equal(
    isSplitScheduledOnDate(
      {
        is_active: true,
        recurrence_type: 'weekdays',
        weekdays: [1, 3, 5],
        interval_value: 1,
        anchor_date: '2026-12-01',
      },
      '2026-12-03' // Thursday (4)
    ),
    false
  );
  assert.equal(
    isSplitScheduledOnDate(
      {
        is_active: true,
        recurrence_type: 'interval_days',
        weekdays: [],
        interval_value: 3,
        anchor_date: '2026-12-01',
      },
      '2026-12-04'
    ),
    true
  );
  assert.equal(
    isSplitScheduledOnDate(
      {
        is_active: true,
        recurrence_type: 'fortnightly',
        weekdays: [],
        interval_value: 1,
        anchor_date: '2026-12-01',
      },
      '2026-12-15'
    ),
    true
  );
});

test('splitShare: serializes and validates portable split JSON', () => {
  const split = {
    id: 'sp-1',
    user_id: 'u-1',
    name: 'Upper A',
    accent_color: 'cyan',
    recurrence_type: 'weekdays',
    weekdays: [1, 4],
    interval_value: 1,
    anchor_date: '2026-12-01',
    short_enabled: true,
    is_active: true,
    sort_order: 0,
    created_at: '',
    updated_at: '',
  };
  const exercisesById = new Map([
    [
      'ex-1',
      {
        id: 'ex-1',
        slug: 'barbell-flat-bench-press',
        name: 'Barbell Flat Bench Press',
        primary_muscle: 'Chest',
        secondary_muscles: ['Triceps'],
        equipment: 'Barbell',
        movement_pattern: 'Horizontal Push',
        form_cue: 'Retract scapulae.',
        posture_pattern: 'bench_press',
        posture_frames: { start: { joints: { head: [0, 0], shoulder: [0, 0], hip: [0, 0], knee: [0, 0], ankle: [0, 0], elbow: [0, 0], wrist: [0, 0] } }, end: { joints: { head: [0, 0], shoulder: [0, 0], hip: [0, 0], knee: [0, 0], ankle: [0, 0], elbow: [0, 0], wrist: [0, 0] } } },
        is_custom: false,
        user_id: null,
        created_at: '',
      },
    ],
  ]);

  const { json, filename } = serializeSplitForExport(
    split,
    [
      {
        id: 'se-1',
        user_id: 'u-1',
        split_id: 'sp-1',
        exercise_id: 'ex-1',
        sort_order: 0,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 6,
        rep_max: 8,
        weight_step_kg: 2.5,
        rest_seconds: 150,
        is_active: true,
        notes: null,
        created_at: '',
        updated_at: '',
      },
    ],
    exercisesById
  );

  assert.equal(filename, 'upper-a.kinetic-split.json');
  const parsed = parseAndValidateSplitImport(json);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.payload.name, 'Upper A');
    assert.equal(parsed.payload.exercises[0].short_target_sets, 2);
  }
});

test('progressionEngine: partial rep_max sets (8, 7, 6) focus +1 rep on Set 2 only, shifting to Set 3 only if Set 2 misses', () => {
  const strengthConfig = {
    exerciseId: 'ex-bench',
    exerciseName: 'Barbell Bench Press',
    targetSets: 3,
    repMin: 5,
    repMax: 8,
    weightStepKg: 2.5,
  };
  const history = [
    {
      workoutLogId: 'w1',
      startedAt: '2026-12-01T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 80, reps: 8, isEstimated: false },
        { setNumber: 2, weightKg: 80, reps: 7, isEstimated: false },
        { setNumber: 3, weightKg: 80, reps: 6, isEstimated: false },
      ],
    },
  ];
  const res = calculateNextSessionTarget(strengthConfig, history);
  assert.equal(res.action, 'add_reps');
  assert.equal(res.targetWeightKg, 80);
  // Only Set 2 (index 1) is pushed from 7 -> 8; Set 1 holds at 8 and Set 3 holds at 6
  assert.deepEqual(res.targetRepsPerSet, [8, 8, 6]);
  assert.deepEqual(res.targetedSetIndices, [1]);

  // If Set 2 misses today (stays at 7), progression shifts dynamically to Set 3 (6 -> 7)
  const afterMiss = calculateNextSessionTarget(strengthConfig, history, {
    todayLoggedSets: [
      { setNumber: 1, weightKg: 80, reps: 8, isEstimated: false },
      { setNumber: 2, weightKg: 80, reps: 7, isEstimated: false },
    ],
  });
  assert.deepEqual(afterMiss.targetRepsPerSet, [8, 7, 7]);
  assert.deepEqual(afterMiss.targetedSetIndices, [2]);
});

test('progressionEngine: full working-set mastery (8, 8, 8) triggers +weight_step_kg and resets to rep_min', () => {
  const strengthConfig = {
    exerciseId: 'ex-bench',
    exerciseName: 'Barbell Bench Press',
    targetSets: 3,
    repMin: 5,
    repMax: 8,
    weightStepKg: 2.5,
  };
  const res = calculateNextSessionTarget(strengthConfig, [
    {
      workoutLogId: 'w1',
      startedAt: '2026-12-01T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 80, reps: 8, isEstimated: false },
        { setNumber: 2, weightKg: 80, reps: 8, isEstimated: false },
        { setNumber: 3, weightKg: 80, reps: 8, isEstimated: false },
      ],
    },
  ]);
  assert.equal(res.action, 'increase_weight');
  assert.equal(res.targetWeightKg, 82.5);
  assert.deepEqual(res.targetRepsPerSet, [5, 5, 5]);
});

test('progressionEngine: is_estimated sets never trigger premature load increases', () => {
  const strengthConfig = {
    exerciseId: 'ex-bench',
    exerciseName: 'Barbell Bench Press',
    targetSets: 3,
    repMin: 5,
    repMax: 8,
    weightStepKg: 2.5,
  };
  const res = calculateNextSessionTarget(strengthConfig, [
    {
      workoutLogId: 'w2',
      startedAt: '2026-12-03T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 80, reps: 8, isEstimated: true },
        { setNumber: 2, weightKg: 80, reps: 8, isEstimated: false },
        { setNumber: 3, weightKg: 80, reps: 8, isEstimated: false },
      ],
    },
  ]);
  assert.equal(res.action, 'confirm_estimated');
  assert.equal(res.targetWeightKg, 80);
});

test('progressionEngine: 3-session plateau triggers 10% deload', () => {
  const strengthConfig = {
    exerciseId: 'ex-bench',
    exerciseName: 'Barbell Bench Press',
    targetSets: 3,
    repMin: 5,
    repMax: 8,
    weightStepKg: 2.5,
  };
  const sessions = [
    {
      workoutLogId: 'w3',
      startedAt: '2026-12-05T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 80, reps: 7, isEstimated: false },
        { setNumber: 2, weightKg: 80, reps: 6, isEstimated: false },
        { setNumber: 3, weightKg: 80, reps: 6, isEstimated: false },
      ],
    },
    {
      workoutLogId: 'w2',
      startedAt: '2026-12-03T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 80, reps: 7, isEstimated: false },
        { setNumber: 2, weightKg: 80, reps: 6, isEstimated: false },
        { setNumber: 3, weightKg: 80, reps: 6, isEstimated: false },
      ],
    },
    {
      workoutLogId: 'w1',
      startedAt: '2026-12-01T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 80, reps: 7, isEstimated: false },
        { setNumber: 2, weightKg: 80, reps: 6, isEstimated: false },
        { setNumber: 3, weightKg: 80, reps: 6, isEstimated: false },
      ],
    },
  ];
  const res = calculateNextSessionTarget(strengthConfig, sessions);
  assert.equal(res.action, 'deload');
  assert.equal(res.isStalled, true);
  assert.equal(res.stalledSessionsCount, 3);
  assert.equal(res.targetWeightKg, 72.5);
  assert.deepEqual(res.targetRepsPerSet, [5, 5, 5]);
});

test('progressionEngine: smart rep-range rescaling via Epley e1RM avoids false weight jump', () => {
  const strengthConfig = {
    exerciseId: 'ex-bench',
    exerciseName: 'Barbell Bench Press',
    targetSets: 3,
    repMin: 5,
    repMax: 8,
    weightStepKg: 2.5,
  };
  const res = calculateNextSessionTarget(strengthConfig, [
    {
      workoutLogId: 'w1',
      startedAt: '2026-12-01T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 60, reps: 12, isEstimated: false },
        { setNumber: 2, weightKg: 60, reps: 12, isEstimated: false },
        { setNumber: 3, weightKg: 60, reps: 12, isEstimated: false },
      ],
    },
  ]);
  assert.equal(res.action, 'rescale');
  // 60 * (1 + 12/30) = 84 kg e1RM; 84 / (1 + 5/30) = 72 -> nearest 2.5 = 72.5 kg
  assert.equal(res.targetWeightKg, 72.5);
  assert.deepEqual(res.targetRepsPerSet, [5, 5, 5]);
});

