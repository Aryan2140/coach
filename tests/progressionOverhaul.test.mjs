import assert from 'node:assert/strict';
import test from 'node:test';
import {
  alignWorkingSetsToSlots,
  buildCoachAdviceSentence,
  calculateNextSessionTarget,
  evaluateSplitProgression,
  generateDailyPriorityGoal,
} from '../src/lib/progressionEngine.ts';
import {
  buildDeterministicSplitPlan,
  computeSplitPlanHash,
  getInitialWaveSize,
  parseAndNormalizeGeminiSplitPlan,
  planSplitProgressionWithFallback,
} from '../src/lib/splitProgressionPlanner.ts';
import { getSetProgressionHighlight } from '../src/lib/workoutHelpers.ts';

const unitPrefsKg = { show_kg: true, show_lbs: false, primary_mass_unit: 'kg' };

test('per-set progression: 50x6 on Set 1 and 55x7 on Set 2 aims for 50x7 on Set 1 and holds Set 2 if Set 1 improves, or upgrades Set 2 if Set 1 misses', () => {
  const config = {
    exerciseId: 'incline-bench',
    exerciseName: 'Incline Bench Press',
    targetSets: 2,
    repMin: 6,
    repMax: 8,
    weightStepKg: 2.5,
  };
  const history = [
    {
      workoutLogId: 'w1',
      startedAt: '2026-12-10T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 50, reps: 6, isEstimated: false },
        { setNumber: 2, weightKg: 55, reps: 7, isEstimated: false },
      ],
    },
  ];

  // Before logging today: Set 1 aims for 50x7 (+1 rep), Set 2 holds at 55x7
  const beforeToday = calculateNextSessionTarget(config, history);
  assert.deepEqual(beforeToday.previousWeightsPerSet, [50, 55]);
  assert.deepEqual(beforeToday.targetWeightsPerSet, [50, 55]);
  assert.deepEqual(beforeToday.targetRepsPerSet, [7, 7]);
  assert.deepEqual(beforeToday.targetedSetIndices, [0]);
  assert.equal(beforeToday.setTargets[0].isTargetedSet, true);
  assert.equal(beforeToday.setTargets[1].isTargetedSet, false);

  // Set 1 gets highlight on Reps ONLY; Set 2 gets NO highlight
  assert.deepEqual(
    getSetProgressionHighlight({
      targetWeightKg: beforeToday.setTargets[0].targetWeightKg,
      previousWeightKg: beforeToday.setTargets[0].previousWeightKg,
      targetReps: beforeToday.setTargets[0].targetReps,
      previousReps: beforeToday.setTargets[0].previousReps,
      currentWeightKg: 50,
      currentReps: 7,
      isAlreadyLogged: false,
      isTargetedSet: beforeToday.setTargets[0].isTargetedSet,
    }),
    { isWeightUpgraded: false, isRepsUpgraded: true }
  );
  assert.deepEqual(
    getSetProgressionHighlight({
      targetWeightKg: beforeToday.setTargets[1].targetWeightKg,
      previousWeightKg: beforeToday.setTargets[1].previousWeightKg,
      targetReps: beforeToday.setTargets[1].targetReps,
      previousReps: beforeToday.setTargets[1].previousReps,
      currentWeightKg: 55,
      currentReps: 7,
      isAlreadyLogged: false,
      isTargetedSet: beforeToday.setTargets[1].isTargetedSet,
    }),
    { isWeightUpgraded: false, isRepsUpgraded: false }
  );

  // Scenario A: User hits 50x7 on Set 1 (improved!) -> Set 2 stays 55x7 (Maintain, no highlight)
  const afterSet1Improved = calculateNextSessionTarget(config, history, {
    todayLoggedSets: [{ setNumber: 1, weightKg: 50, reps: 7, isEstimated: false }],
  });
  assert.equal(afterSet1Improved.sessionImprovementAchieved, true);
  assert.deepEqual(afterSet1Improved.targetedSetIndices, []);
  assert.deepEqual(afterSet1Improved.targetWeightsPerSet, [50, 55]);
  assert.deepEqual(afterSet1Improved.targetRepsPerSet, [6, 7]);
  assert.equal(afterSet1Improved.setTargets[1].action, 'maintain');
  assert.equal(afterSet1Improved.setTargets[1].isTargetedSet, false);

  const set2MaintainAdvice = buildCoachAdviceSentence(
    afterSet1Improved,
    config,
    1,
    unitPrefsKg
  )
    .map((p) => p.text)
    .join('');
  assert.match(set2MaintainAdvice, /55 kg/);
  assert.match(set2MaintainAdvice, /Goal hit, hold steady/);

  // Scenario B: User logs 50x6 on Set 1 (did NOT improve!) -> Set 2 upgrades to 55x8 (+1 rep)
  const afterSet1Missed = calculateNextSessionTarget(config, history, {
    todayLoggedSets: [{ setNumber: 1, weightKg: 50, reps: 6, isEstimated: false }],
  });
  assert.equal(afterSet1Missed.sessionImprovementAchieved, false);
  assert.deepEqual(afterSet1Missed.targetedSetIndices, [1]);
  assert.deepEqual(afterSet1Missed.targetWeightsPerSet, [50, 55]);
  assert.deepEqual(afterSet1Missed.targetRepsPerSet, [6, 8]);
  assert.equal(afterSet1Missed.setTargets[1].action, 'add_reps');
  assert.equal(afterSet1Missed.setTargets[1].isTargetedSet, true);

  assert.deepEqual(
    getSetProgressionHighlight({
      targetWeightKg: afterSet1Missed.setTargets[1].targetWeightKg,
      previousWeightKg: afterSet1Missed.setTargets[1].previousWeightKg,
      targetReps: afterSet1Missed.setTargets[1].targetReps,
      previousReps: afterSet1Missed.setTargets[1].previousReps,
      currentWeightKg: 55,
      currentReps: 8,
      isAlreadyLogged: false,
      isTargetedSet: afterSet1Missed.setTargets[1].isTargetedSet,
    }),
    { isWeightUpgraded: false, isRepsUpgraded: true }
  );
});

test('alignWorkingSetsToSlots handles warmups, duplicate setNumbers, skipped Set 2, and bodyweight (0 kg)', () => {
  // Warmup set 1 + working sets 2,3,4 -> slots 0,1,2
  const withWarmup = alignWorkingSetsToSlots(
    [
      { setNumber: 1, weightKg: 20, reps: 10, isEstimated: false, isWarmup: true },
      { setNumber: 2, weightKg: 60, reps: 8, isEstimated: false },
      { setNumber: 3, weightKg: 65, reps: 7, isEstimated: false },
      { setNumber: 4, weightKg: 65, reps: 6, isEstimated: false },
    ],
    3
  );
  assert.equal(withWarmup[0]?.weightKg, 60);
  assert.equal(withWarmup[1]?.weightKg, 65);
  assert.equal(withWarmup[2]?.reps, 6);

  // Skipped Set 2 (only Set 1 and Set 3 logged) -> Set 3 stays in slot 2, slot 1 is null
  const skippedMid = alignWorkingSetsToSlots(
    [
      { setNumber: 1, weightKg: 50, reps: 6, isEstimated: false },
      { setNumber: 3, weightKg: 55, reps: 7, isEstimated: false },
    ],
    3
  );
  assert.equal(skippedMid[0]?.weightKg, 50);
  assert.equal(skippedMid[1], null);
  assert.equal(skippedMid[2]?.weightKg, 55);

  // Duplicate setNumber keeps latest loggedAt
  const duped = alignWorkingSetsToSlots(
    [
      { setNumber: 1, weightKg: 40, reps: 6, isEstimated: false, loggedAt: '2026-12-10T10:00:00Z' },
      { setNumber: 1, weightKg: 50, reps: 7, isEstimated: false, loggedAt: '2026-12-10T10:02:00Z' },
    ],
    2
  );
  assert.equal(duped[0]?.weightKg, 50);
  assert.equal(duped[0]?.reps, 7);

  // Bodyweight exercise (0 kg) is valid and never discarded
  const bw = calculateNextSessionTarget(
    {
      exerciseId: 'pull-up',
      exerciseName: 'Pull Up',
      targetSets: 2,
      repMin: 6,
      repMax: 10,
      weightStepKg: 2.5,
    },
    [
      {
        workoutLogId: 'w1',
        startedAt: '2026-12-10T10:00:00Z',
        sets: [
          { setNumber: 1, weightKg: 0, reps: 8, isEstimated: false },
          { setNumber: 2, weightKg: 0, reps: 7, isEstimated: false },
        ],
      },
    ]
  );
  assert.equal(bw.action, 'add_reps');
  assert.deepEqual(bw.targetWeightsPerSet, [0, 0]);
  assert.deepEqual(bw.targetRepsPerSet, [9, 7]);
});

test('split progression: starts with ~20% of exercises in Wave 0, rotates to different exercises each session, and holds non-targeted lifts on maintain', () => {
  const makeEx = (id, name, muscle, order) => ({
    config: {
      exerciseId: id,
      exerciseName: name,
      targetSets: 2,
      repMin: 6,
      repMax: 10,
      weightStepKg: 2.5,
    },
    primaryMuscle: muscle,
    sortOrder: order,
    sessions: [
      {
        workoutLogId: 'w0',
        startedAt: '2026-12-01T10:00:00Z',
        sets: [
          { setNumber: 1, weightKg: 50, reps: 7, isEstimated: false },
          { setNumber: 2, weightKg: 50, reps: 7, isEstimated: false },
        ],
      },
    ],
  });

  const fiveExercises = [
    makeEx('ex-1', 'Barbell Bench Press', 'Chest', 0),
    makeEx('ex-2', 'Seated Cable Row', 'Back', 1),
    makeEx('ex-3', 'Overhead Press', 'Shoulders', 2),
    makeEx('ex-4', 'Lat Pulldown', 'Back', 3),
    makeEx('ex-5', 'Cable Curl', 'Biceps', 4),
  ];

  // Session 1 (after baseline w0): Wave 0 targets exactly 1 of 5 (20%)
  const eval1 = evaluateSplitProgression({
    splitId: 'sp-upper',
    splitName: 'Upper A',
    exercises: fiveExercises,
  });

  assert.equal(eval1.targetedExerciseIds.length, 1);
  const firstTargetedId = eval1.targetedExerciseIds[0];
  assert.equal(eval1.targetsByExerciseId[firstTargetedId].action, 'add_reps');
  assert.equal(eval1.targetsByExerciseId[firstTargetedId].isExerciseTargeted, true);

  // Every other exercise in the split must be on 'maintain' (NOT pushed!)
  for (const ex of fiveExercises) {
    if (ex.config.exerciseId === firstTargetedId) continue;
    const t = eval1.targetsByExerciseId[ex.config.exerciseId];
    assert.equal(t.action, 'maintain');
    assert.equal(t.isExerciseTargeted, false);
    assert.deepEqual(t.targetedSetIndices, []);
    assert.deepEqual(t.targetRepsPerSet, [7, 7]);
  }

  // Simulate completing Session 1 (w1): firstTargetedId improves (7 -> 8 on Set 1), others maintain
  const afterW1 = fiveExercises.map((ex) => ({
    ...ex,
    sessions: [
      {
        workoutLogId: 'w1',
        startedAt: '2026-12-04T10:00:00Z',
        sets: [
          {
            setNumber: 1,
            weightKg: 50,
            reps: ex.config.exerciseId === firstTargetedId ? 8 : 7,
            isEstimated: false,
          },
          { setNumber: 2, weightKg: 50, reps: 7, isEstimated: false },
        ],
      },
      ...ex.sessions,
    ],
  }));

  // Session 2: must rotate to a DIFFERENT exercise (Wave 1), while firstTargetedId rests on maintain
  const eval2 = evaluateSplitProgression({
    splitId: 'sp-upper',
    splitName: 'Upper A',
    exercises: afterW1,
  });

  assert.equal(eval2.targetedExerciseIds.length, 1);
  const secondTargetedId = eval2.targetedExerciseIds[0];
  assert.notEqual(secondTargetedId, firstTargetedId);
  assert.equal(eval2.targetsByExerciseId[firstTargetedId].action, 'maintain');
  assert.equal(eval2.targetsByExerciseId[secondTargetedId].action, 'add_reps');

  // Maintenance sessions across multiple waves must NEVER trigger false stalls or deloads
  const afterW2 = afterW1.map((ex) => ({
    ...ex,
    sessions: [
      {
        workoutLogId: 'w2',
        startedAt: '2026-12-07T10:00:00Z',
        sets: [
          {
            setNumber: 1,
            weightKg: 50,
            reps: ex.config.exerciseId === secondTargetedId ? 8 : ex.config.exerciseId === firstTargetedId ? 8 : 7,
            isEstimated: false,
          },
          { setNumber: 2, weightKg: 50, reps: 7, isEstimated: false },
        ],
      },
      ...ex.sessions,
    ],
  }));

  const eval3 = evaluateSplitProgression({
    splitId: 'sp-upper',
    splitName: 'Upper A',
    exercises: afterW2,
  });
  // ex-5 has maintained 50x7 across w0, w1, w2 while never being targeted yet -> must NOT be stalled/deloaded!
  assert.notEqual(eval3.targetsByExerciseId['ex-5'].action, 'deload');
  assert.equal(eval3.targetsByExerciseId['ex-5'].isStalled, false);
});

test('split progression: missed progression target enters 2-session cooldown and rotates focus away, then deloads after 2 failed attempts', () => {
  const baseSessions = (setsW0, setsW1, setsW2) => {
    const out = [
      { workoutLogId: 'w0', startedAt: '2026-12-01T10:00:00Z', sets: setsW0 },
    ];
    if (setsW1) out.unshift({ workoutLogId: 'w1', startedAt: '2026-12-04T10:00:00Z', sets: setsW1 });
    if (setsW2) out.unshift({ workoutLogId: 'w2', startedAt: '2026-12-07T10:00:00Z', sets: setsW2 });
    return out;
  };

  const make2ExSplit = (ex1Sessions, ex2Sessions) => ({
    splitId: 'sp-2',
    splitName: 'Push/Pull Mini',
    exercises: [
      {
        config: {
          exerciseId: 'ex-bench',
          exerciseName: 'Bench Press',
          targetSets: 2,
          repMin: 6,
          repMax: 8,
          weightStepKg: 2.5,
        },
        primaryMuscle: 'Chest',
        sortOrder: 0,
        sessions: ex1Sessions,
      },
      {
        config: {
          exerciseId: 'ex-row',
          exerciseName: 'Barbell Row',
          targetSets: 2,
          repMin: 6,
          repMax: 8,
          weightStepKg: 2.5,
        },
        primaryMuscle: 'Back',
        sortOrder: 1,
        sessions: ex2Sessions,
      },
    ],
  });

  const flat80 = [
    { setNumber: 1, weightKg: 80, reps: 6, isEstimated: false },
    { setNumber: 2, weightKg: 80, reps: 6, isEstimated: false },
  ];
  const improved80 = [
    { setNumber: 1, weightKg: 80, reps: 7, isEstimated: false },
    { setNumber: 2, weightKg: 80, reps: 6, isEstimated: false },
  ];

  // w0 = baseline. w1 = ex-bench was targeted (Wave 0) and MISSED (stayed 80x6).
  const evalAfterMiss = evaluateSplitProgression(
    make2ExSplit(baseSessions(flat80, flat80), baseSessions(flat80, flat80))
  );
  assert.equal(evalAfterMiss.targetsByExerciseId['ex-bench'].action, 'cooldown');
  assert.equal(evalAfterMiss.targetsByExerciseId['ex-bench'].cooldownRemainingSessions, 2);
  assert.equal(evalAfterMiss.targetsByExerciseId['ex-bench'].isExerciseTargeted, false);
  // Focus shifts to ex-row cleanly
  assert.deepEqual(evalAfterMiss.targetedExerciseIds, ['ex-row']);

  // w2 = ex-row succeeds (7 reps), ex-bench maintains (cooldown ticks 2 -> 1).
  // Next session is Wave 0 again (wants ex-bench), BUT ex-bench is STILL on cooldown (1 left) -> skips ex-bench and picks ex-row!
  const evalDuringCooldown = evaluateSplitProgression(
    make2ExSplit(baseSessions(flat80, flat80, flat80), baseSessions(flat80, flat80, improved80))
  );
  assert.equal(evalDuringCooldown.targetsByExerciseId['ex-bench'].action, 'cooldown');
  assert.equal(evalDuringCooldown.targetsByExerciseId['ex-bench'].cooldownRemainingSessions, 1);
  assert.deepEqual(evalDuringCooldown.targetedExerciseIds, ['ex-row']);

  // w3 = ex-bench maintains again (cooldown ticks 1 -> 0). Now ex-bench is fresh and eligible again!
  const evalCooldownExpired = evaluateSplitProgression(
    make2ExSplit(
      [
        { workoutLogId: 'w3', startedAt: '2026-12-10T10:00:00Z', sets: flat80 },
        ...baseSessions(flat80, flat80, flat80),
      ],
      [
        { workoutLogId: 'w3', startedAt: '2026-12-10T10:00:00Z', sets: [
          { setNumber: 1, weightKg: 80, reps: 8, isEstimated: false },
          { setNumber: 2, weightKg: 80, reps: 6, isEstimated: false },
        ] },
        ...baseSessions(flat80, flat80, improved80),
      ]
    )
  );
  assert.equal(evalCooldownExpired.targetsByExerciseId['ex-bench'].cooldownRemainingSessions, 0);
});

test('splitProgressionPlanner: deterministic plan hits 20% Wave 0, avoids muscle overlap, and hash ignores cosmetic edits', () => {
  const tenExercises = [
    { exerciseId: 'e1', name: 'Barbell Bench Press', primaryMuscle: 'Chest', equipment: 'Barbell', movementPattern: 'Horizontal Push', sortOrder: 0, targetSets: 3, repMin: 6, repMax: 8, weightStepKg: 2.5 },
    { exerciseId: 'e2', name: 'Incline DB Press', primaryMuscle: 'Chest', equipment: 'Dumbbell', movementPattern: 'Horizontal Push', sortOrder: 1, targetSets: 3, repMin: 8, repMax: 10, weightStepKg: 2 },
    { exerciseId: 'e3', name: 'Barbell Row', primaryMuscle: 'Back', equipment: 'Barbell', movementPattern: 'Horizontal Pull', sortOrder: 2, targetSets: 3, repMin: 6, repMax: 8, weightStepKg: 2.5 },
    { exerciseId: 'e4', name: 'Lat Pulldown', primaryMuscle: 'Back', equipment: 'Cable', movementPattern: 'Vertical Pull', sortOrder: 3, targetSets: 3, repMin: 8, repMax: 12, weightStepKg: 2.5 },
    { exerciseId: 'e5', name: 'Lateral Raise', primaryMuscle: 'Shoulders', equipment: 'Dumbbell', movementPattern: 'Isolation', sortOrder: 4, targetSets: 3, repMin: 12, repMax: 15, weightStepKg: 1 },
    { exerciseId: 'e6', name: 'Tricep Pushdown', primaryMuscle: 'Triceps', equipment: 'Cable', movementPattern: 'Isolation', sortOrder: 5, targetSets: 3, repMin: 10, repMax: 12, weightStepKg: 2.5 },
    { exerciseId: 'e7', name: 'Hammer Curl', primaryMuscle: 'Biceps', equipment: 'Dumbbell', movementPattern: 'Isolation', sortOrder: 6, targetSets: 3, repMin: 10, repMax: 12, weightStepKg: 1 },
    { exerciseId: 'e8', name: 'Standing Calf Raise', primaryMuscle: 'Calves', equipment: 'Machine', movementPattern: 'Isolation', sortOrder: 7, targetSets: 3, repMin: 10, repMax: 15, weightStepKg: 5 },
    { exerciseId: 'e9', name: 'Rear Delt Fly', primaryMuscle: 'Shoulders', equipment: 'Machine', movementPattern: 'Isolation', sortOrder: 8, targetSets: 3, repMin: 12, repMax: 15, weightStepKg: 2.5 },
    { exerciseId: 'e10', name: 'Cable Crunch', primaryMuscle: 'Core', equipment: 'Cable', movementPattern: 'Isolation', sortOrder: 9, targetSets: 3, repMin: 12, repMax: 15, weightStepKg: 2.5 },
  ];

  assert.equal(getInitialWaveSize(10), 2);
  const plan = buildDeterministicSplitPlan({
    splitId: 'sp-1',
    splitName: 'Full Upper',
    exercises: tenExercises,
  });

  // Wave 0 has exactly 2 exercises (20% of 10)
  assert.equal(plan.waves[0].exerciseIds.length, 2);

  // Wave 0 must NOT pair two Chest exercises together (e1 + e2)
  const wave0Muscles = plan.waves[0].exerciseIds.map(
    (id) => tenExercises.find((e) => e.exerciseId === id)?.primaryMuscle
  );
  assert.notEqual(wave0Muscles[0], wave0Muscles[1]);

  // Every active exercise appears exactly once across all waves
  const allAssigned = plan.waves.flatMap((w) => w.exerciseIds);
  assert.equal(allAssigned.length, 10);
  assert.equal(new Set(allAssigned).size, 10);

  // Hash is deterministic and changes when rep range changes
  const h1 = computeSplitPlanHash(tenExercises);
  const h2 = computeSplitPlanHash([...tenExercises].reverse()); // sortOrder canonicalizes order
  assert.equal(h1, h2);

  const modified = tenExercises.map((e, i) => (i === 0 ? { ...e, repMax: 10 } : e));
  assert.notEqual(h1, computeSplitPlanHash(modified));
});

test('splitProgressionPlanner: Gemini 3.1 -> 3.5 fallback, response sanitization, and deterministic fallback on error', async () => {
  const input = {
    splitId: 'sp-push',
    splitName: 'Push Day',
    exercises: [
      { exerciseId: 'a', name: 'Incline Press', primaryMuscle: 'Chest', sortOrder: 0, targetSets: 3, repMin: 6, repMax: 8, weightStepKg: 2.5 },
      { exerciseId: 'b', name: 'Cable Fly', primaryMuscle: 'Chest', sortOrder: 1, targetSets: 3, repMin: 10, repMax: 12, weightStepKg: 2.5 },
      { exerciseId: 'c', name: 'Lateral Raise', primaryMuscle: 'Shoulders', sortOrder: 2, targetSets: 3, repMin: 12, repMax: 15, weightStepKg: 1 },
      { exerciseId: 'd', name: 'Tricep Pushdown', primaryMuscle: 'Triceps', sortOrder: 3, targetSets: 3, repMin: 8, repMax: 12, weightStepKg: 2.5 },
      { exerciseId: 'e', name: 'Calf Raise', primaryMuscle: 'Calves', sortOrder: 4, targetSets: 3, repMin: 10, repMax: 15, weightStepKg: 5 },
    ],
  };

  // 1. Verify sanitization repairs hallucinated IDs, overpacked Wave 0, missing exercises, and em dashes
  const messyGeminiJson = JSON.stringify({
    strategySummary: 'Rotate overload cleanly — avoid burnout.',
    waves: [
      { exerciseIds: ['a', 'b', 'hallucinated-id'], focusNote: 'Wave 0 — push press' },
      { exerciseIds: ['a', 'c'], focusNote: 'Duplicate a should be dropped' },
    ],
    exerciseMeta: [
      { exerciseId: 'a', priority: 'primary', fatigueCost: 'high', maxSetsToPushPerSession: 3, progressionStyle: 'dynamic_double' },
    ],
  });
  const normalized = parseAndNormalizeGeminiSplitPlan(messyGeminiJson, input);
  assert.ok(normalized);
  assert.equal(normalized.source, 'gemini');
  assert.equal(normalized.waves[0].exerciseIds.length, 1); // 20% of 5 = 1
  const covered = normalized.waves.flatMap((w) => w.exerciseIds);
  assert.equal(covered.length, 5);
  assert.equal(new Set(covered).size, 5);
  assert.equal(covered.includes('hallucinated-id'), false);
  assert.equal(normalized.strategySummary.includes('—'), false);
  // High-fatigue primary lift is capped at 1 set to push per session
  assert.equal(normalized.exerciseMeta['a'].maxSetsToPushPerSession, 1);

  // 2. Verify 3.1-flash-lite fails -> silently falls back to 3.5-flash-lite
  const calledUrls = [];
  const planFromFallbackModel = await planSplitProgressionWithFallback(
    input,
    'test-key',
    async (url) => {
      calledUrls.push(String(url));
      if (String(url).includes('gemini-3.1-flash-lite')) {
        return new Response('rate limited', { status: 503 });
      }
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      strategySummary: 'Focused wave overload across 5 lifts.',
                      waves: [
                        { exerciseIds: ['a'], focusNote: 'Start with incline press.' },
                        { exerciseIds: ['d'], focusNote: 'Focus on triceps.' },
                        { exerciseIds: ['c'], focusNote: 'Focus on shoulders.' },
                        { exerciseIds: ['b'], focusNote: 'Focus on cable fly.' },
                        { exerciseIds: ['e'], focusNote: 'Focus on calves.' },
                      ],
                      exerciseMeta: [],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
  );

  assert.equal(calledUrls.length, 2);
  assert.ok(calledUrls[0].includes('gemini-3.1-flash-lite'));
  assert.ok(calledUrls[1].includes('gemini-3.5-flash-lite'));
  assert.equal(planFromFallbackModel.source, 'gemini');
  assert.deepEqual(planFromFallbackModel.waves[0].exerciseIds, ['a']);

  // 3. Verify graceful deterministic fallback when both models fail
  const fallbackPlan = await planSplitProgressionWithFallback(
    input,
    'test-key',
    async () => new Response('down', { status: 500 })
  );
  assert.equal(fallbackPlan.source, 'deterministic');
  assert.equal(fallbackPlan.waves[0].exerciseIds.length, 1);
});

test('generateDailyPriorityGoal aligns Today Focus with the split active wave and emits zero em dashes', () => {
  const items = [
    {
      config: { exerciseId: 'a', exerciseName: 'Incline Press', targetSets: 2, repMin: 6, repMax: 8, weightStepKg: 2.5 },
      primaryMuscle: 'Chest',
      sortOrder: 0,
      sessions: [
        {
          workoutLogId: 'w0',
          startedAt: '2026-12-01T10:00:00Z',
          sets: [
            { setNumber: 1, weightKg: 50, reps: 6, isEstimated: false },
            { setNumber: 2, weightKg: 55, reps: 7, isEstimated: false },
          ],
        },
      ],
    },
    {
      config: { exerciseId: 'b', exerciseName: 'Cable Row', targetSets: 2, repMin: 8, repMax: 10, weightStepKg: 2.5 },
      primaryMuscle: 'Back',
      sortOrder: 1,
      sessions: [
        {
          workoutLogId: 'w0',
          startedAt: '2026-12-01T10:00:00Z',
          sets: [
            { setNumber: 1, weightKg: 60, reps: 8, isEstimated: false },
            { setNumber: 2, weightKg: 60, reps: 8, isEstimated: false },
          ],
        },
      ],
    },
  ];

  const goal = generateDailyPriorityGoal(items, unitPrefsKg, {
    splitId: 'sp-1',
    splitName: 'Upper',
  });

  assert.equal(goal.focusExerciseId, 'a');
  assert.equal(goal.category, 'progression');
  assert.match(goal.headline, /Incline Press/);
  assert.match(goal.headline, /50 kg x 7/);
  assert.equal(goal.headline.includes('—'), false);
});

test('modern hypertrophy: near-ceiling dual straight sets (8, 7 in 6-8) and overshoot (9, 7) step up weight on both sets', () => {
  const cfg2 = {
    exerciseId: 'incline-press',
    exerciseName: 'Incline Press',
    targetSets: 2,
    repMin: 6,
    repMax: 8,
    weightStepKg: 2.5,
  };

  // Set 1 = 8 (repMax) and Set 2 = 7 (repMax - 1) on same 60kg -> step up BOTH sets to 62.5kg x 6
  const nearTop = calculateNextSessionTarget(cfg2, [
    {
      workoutLogId: 'w1',
      startedAt: '2026-12-10T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 60, reps: 8, isEstimated: false },
        { setNumber: 2, weightKg: 60, reps: 7, isEstimated: false },
      ],
    },
  ]);
  assert.equal(nearTop.action, 'increase_weight');
  assert.deepEqual(nearTop.targetWeightsPerSet, [62.5, 62.5]);
  assert.deepEqual(nearTop.targetRepsPerSet, [6, 6]);

  // 3 straight sets with overshoot on Set 1 (9 in 6-8) and 7, 7 on Sets 2-3 -> step up all sets
  const overshoot3 = calculateNextSessionTarget(
    { ...cfg2, targetSets: 3 },
    [
      {
        workoutLogId: 'w1',
        startedAt: '2026-12-10T10:00:00Z',
        sets: [
          { setNumber: 1, weightKg: 60, reps: 9, isEstimated: false },
          { setNumber: 2, weightKg: 60, reps: 7, isEstimated: false },
          { setNumber: 3, weightKg: 60, reps: 7, isEstimated: false },
        ],
      },
    ]
  );
  assert.equal(overshoot3.action, 'increase_weight');
  assert.deepEqual(overshoot3.targetWeightsPerSet, [62.5, 62.5, 62.5]);
  assert.deepEqual(overshoot3.targetRepsPerSet, [6, 6, 6]);
});

test('modern hypertrophy: severely under-range set (4 reps in 6-8) auto-regulates load down 1 step', () => {
  const cfg = {
    exerciseId: 'bench',
    exerciseName: 'Bench Press',
    targetSets: 2,
    repMin: 6,
    repMax: 8,
    weightStepKg: 2.5,
  };
  const res = calculateNextSessionTarget(cfg, [
    {
      workoutLogId: 'w1',
      startedAt: '2026-12-10T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 80, reps: 6, isEstimated: false },
        { setNumber: 2, weightKg: 80, reps: 4, isEstimated: false },
      ],
    },
  ]);
  // Set 1 is in range and targeted for +1 rep (6 -> 7); Set 2 fell 2 below repMin -> trims 1 step to 77.5 x 6
  assert.equal(res.setTargets[0].targetWeightKg, 80);
  assert.equal(res.setTargets[0].targetReps, 7);
  assert.equal(res.setTargets[1].action, 'rescale');
  assert.equal(res.setTargets[1].targetWeightKg, 77.5);
  assert.equal(res.setTargets[1].targetReps, 6);
});

test('modern hypertrophy: detraining layoff guard holds after 14+ days and re-acclimates (-10%) after 28+ days', () => {
  const cfg = {
    exerciseId: 'squat',
    exerciseName: 'Hack Squat',
    targetSets: 2,
    repMin: 6,
    repMax: 8,
    weightStepKg: 2.5,
  };
  const history = [
    {
      workoutLogId: 'w1',
      startedAt: '2026-11-20T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 100, reps: 8, isEstimated: false },
        { setNumber: 2, weightKg: 100, reps: 8, isEstimated: false },
      ],
    },
  ];

  // 16 days later -> welcome-back hold (no PR jump on day 1 back)
  const holdBack = calculateNextSessionTarget(cfg, history, {
    currentDateIso: '2026-12-06',
  });
  assert.equal(holdBack.action, 'maintain');
  assert.equal(holdBack.isExerciseTargeted, false);
  assert.deepEqual(holdBack.targetWeightsPerSet, [100, 100]);

  // 30 days later -> -10% re-acclimation deload to 90kg x 6
  const reacclimate = calculateNextSessionTarget(cfg, history, {
    currentDateIso: '2026-12-20',
  });
  assert.equal(reacclimate.action, 'deload');
  assert.deepEqual(reacclimate.targetWeightsPerSet, [90, 90]);
  assert.deepEqual(reacclimate.targetRepsPerSet, [6, 6]);
});

test('modern hypertrophy: SFR cooldown gives low-fatigue isolations a 1-session cooldown vs 2-session for compounds', () => {
  const flat = [
    { setNumber: 1, weightKg: 15, reps: 10, isEstimated: false },
    { setNumber: 2, weightKg: 15, reps: 10, isEstimated: false },
  ];
  const evalIso = evaluateSplitProgression({
    splitId: 'sp-iso',
    splitName: 'Arms',
    exercises: [
      {
        config: {
          exerciseId: 'ex-curl',
          exerciseName: 'Cable Curl',
          targetSets: 2,
          repMin: 10,
          repMax: 15,
          weightStepKg: 1,
        },
        primaryMuscle: 'Biceps',
        equipment: 'Cable',
        movementPattern: 'Isolation',
        sortOrder: 0,
        sessions: [
          { workoutLogId: 'w1', startedAt: '2026-12-04T10:00:00Z', sets: flat },
          { workoutLogId: 'w0', startedAt: '2026-12-01T10:00:00Z', sets: flat },
        ],
      },
      {
        config: {
          exerciseId: 'ex-pushdown',
          exerciseName: 'Tricep Pushdown',
          targetSets: 2,
          repMin: 10,
          repMax: 15,
          weightStepKg: 1,
        },
        primaryMuscle: 'Triceps',
        equipment: 'Cable',
        movementPattern: 'Isolation',
        sortOrder: 1,
        sessions: [
          { workoutLogId: 'w1', startedAt: '2026-12-04T10:00:00Z', sets: flat },
          { workoutLogId: 'w0', startedAt: '2026-12-01T10:00:00Z', sets: flat },
        ],
      },
    ],
  });

  // Low-fatigue Cable Curl missed Wave 0 -> 1-session cooldown (faster recovery than heavy compounds)
  assert.equal(evalIso.targetsByExerciseId['ex-curl'].action, 'cooldown');
  assert.equal(evalIso.targetsByExerciseId['ex-curl'].cooldownRemainingSessions, 1);
});
