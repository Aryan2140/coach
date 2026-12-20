import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildBodyweightTrend,
  computeAdaptiveTdee,
  computeSmoothedBodyweightSeries,
} from '../src/lib/bodyweightAnalytics.ts';
import {
  applyDeloadToExerciseTarget,
  formatPhasePillText,
  getDeloadTargetSets,
  isActiveDeloadPhase,
  NUTRITION_PHASE_PRESETS,
} from '../src/lib/nutritionCoach.ts';

test('computeSmoothedBodyweightSeries calculates 7-day rolling average cleanly', () => {
  const series = computeSmoothedBodyweightSeries([
    { logged_date: '2026-12-01', weight_kg: 80.0 },
    { logged_date: '2026-12-02', weight_kg: 81.0 },
    { logged_date: '2026-12-04', weight_kg: 80.5 },
    { logged_date: '2026-12-10', weight_kg: 79.0 }, // >7d after Dec 1 & Dec 2
  ]);

  assert.equal(series.length, 4);
  assert.equal(series[0].avg7Kg, 80.0);
  assert.equal(series[1].avg7Kg, 80.5);
  assert.equal(series[2].avg7Kg, 80.5);
  // Dec 10 window includes Dec 4..Dec 10 => (80.5 + 79.0) / 2 = 79.75
  assert.equal(series[3].avg7Kg, 79.75);
});

test('buildBodyweightTrend computes weekly rate of change from 7-day averages', () => {
  const logs = [];
  for (let i = 0; i <= 14; i += 1) {
    const day = String(1 + i).padStart(2, '0');
    // Losing 0.5 kg per week (~0.0714 kg/day)
    logs.push({
      logged_date: `2026-12-${day}`,
      weight_kg: Number((80.0 - i * (0.5 / 7)).toFixed(2)),
    });
  }

  const trend = buildBodyweightTrend(logs, '4W', '2026-12-15');
  assert.equal(trend.totalEntries, 15);
  assert.ok(trend.latestAvg7Kg !== null && trend.latestAvg7Kg < 80);
  assert.ok(
    trend.weeklyChangeKg !== null &&
      trend.weeklyChangeKg < -0.3 &&
      trend.weeklyChangeKg > -0.7,
    `Expected ~ -0.5 kg/wk, got ${trend.weeklyChangeKg}`
  );
});

test('computeAdaptiveTdee returns insufficient when fewer than 4 weigh-ins exist', () => {
  const res = computeAdaptiveTdee({
    bodyweightLogs: [
      { logged_date: '2026-12-01', weight_kg: 80 },
      { logged_date: '2026-12-05', weight_kg: 79.8 },
    ],
    nutritionLogs: [],
    currentTargetKcal: 2500,
    todayIso: '2026-12-15',
  });

  assert.equal(res.confidence, 'insufficient');
  assert.equal(res.estimatedTdeeKcal, null);
});

test('computeAdaptiveTdee accurately estimates TDEE from steady deficit + weight loss', () => {
  const bwLogs = [];
  const nutLogs = [];
  // 22 days: eating 2200 kcal/day, losing 0.5 kg/week => true TDEE ~ 2750 kcal
  // (0.5 kg / 7 days * 7700 kcal/kg = 550 kcal/day deficit => 2200 + 550 = 2750)
  for (let i = 0; i < 22; i += 1) {
    const day = String(1 + i).padStart(2, '0');
    bwLogs.push({
      logged_date: `2026-12-${day}`,
      weight_kg: Number((82.0 - i * (0.5 / 7)).toFixed(2)),
    });
    nutLogs.push({
      logged_date: `2026-12-${day}`,
      energy_kcal: 2200,
    });
  }

  const res = computeAdaptiveTdee({
    bodyweightLogs: bwLogs,
    nutritionLogs: nutLogs,
    currentTargetKcal: 2500,
    todayIso: '2026-12-22',
  });

  assert.equal(res.confidence, 'high');
  assert.ok(
    res.estimatedTdeeKcal !== null &&
      res.estimatedTdeeKcal >= 2600 &&
      res.estimatedTdeeKcal <= 2850,
    `Expected ~2700-2750 kcal, got ${res.estimatedTdeeKcal}`
  );
  assert.equal(res.avgDailyIntakeKcal, 2200);
  assert.ok(res.deltaVsTargetKcal !== null && res.deltaVsTargetKcal > 0);
});

test('Deload preset and active phase detection work across active, paused, and ended states', () => {
  const preset = NUTRITION_PHASE_PRESETS.find((p) => p.id === 'deload');
  assert.ok(preset, 'Deload Week preset should exist');
  assert.equal(preset.defaultWeeks, 1);
  assert.equal(preset.kcalDeltaFromMaintenance, 0);

  const activeDeload = {
    name: 'Deload Week',
    phase_type: 'deload',
    start_date: '2026-12-15',
    end_date: '2026-12-22',
    duration_weeks: 1,
    status: 'active',
    paused_at: null,
    ramp_step_kcal: null,
  };

  assert.equal(isActiveDeloadPhase(activeDeload, '2026-12-18'), true);
  assert.equal(
    formatPhasePillText(activeDeload, '2026-12-18'),
    'Deload · 85% Load (4d left)'
  );
  assert.equal(isActiveDeloadPhase({ ...activeDeload, status: 'paused' }, '2026-12-18'), false);
  assert.equal(isActiveDeloadPhase(activeDeload, '2026-12-23'), false);
});

test('getDeloadTargetSets and applyDeloadToExerciseTarget reduce volume and scale weights to 85%', () => {
  assert.equal(getDeloadTargetSets(4), 2);
  assert.equal(getDeloadTargetSets(3), 2);
  assert.equal(getDeloadTargetSets(5), 3);
  assert.equal(getDeloadTargetSets(1), 1);

  const baseTarget = {
    exerciseId: 'bench',
    exerciseName: 'Bench Press',
    action: 'increase_weight',
    targetWeightKg: 100,
    previousWeightKg: 97.5,
    targetWeightsPerSet: [100, 100],
    previousWeightsPerSet: [97.5, 97.5],
    targetRepsPerSet: [8, 8],
    previousRepsPerSet: [10, 10],
    setTargets: [
      {
        setIndex: 0,
        targetWeightKg: 100,
        previousWeightKg: 97.5,
        targetReps: 8,
        previousReps: 10,
        hasPreviousSet: true,
        action: 'increase_weight',
        isTargetedSet: true,
        reason: 'Hit rep ceiling',
      },
      {
        setIndex: 1,
        targetWeightKg: 100,
        previousWeightKg: 97.5,
        targetReps: 8,
        previousReps: 10,
        hasPreviousSet: true,
        action: 'increase_weight',
        isTargetedSet: false,
        reason: 'Match top set',
      },
    ],
    targetedSetIndices: [0],
    isExerciseTargeted: true,
    cooldownRemainingSessions: 0,
    sessionImprovementAchieved: false,
    isCloseToJump: false,
    repsRemainingToJump: 0,
    isStalled: false,
    stalledSessionsCount: 0,
    lastCleanSessionAt: '2026-12-15T10:00:00Z',
    rationale: 'Increase to 100 kg.',
  };

  const deloaded = applyDeloadToExerciseTarget(baseTarget, 2.5);
  assert.equal(deloaded.action, 'deload');
  assert.equal(deloaded.targetWeightKg, 85);
  assert.deepEqual(deloaded.targetWeightsPerSet, [85, 85]);
  assert.equal(deloaded.setTargets[0].targetWeightKg, 85);
  assert.equal(deloaded.setTargets[0].previousWeightKg, 97.5); // preserves reference
  assert.equal(deloaded.isExerciseTargeted, false);
  assert.deepEqual(deloaded.targetedSetIndices, []);
});
