import test from 'node:test';
import assert from 'node:assert/strict';

import {
  NUTRITION_PHASE_PRESETS,
  calculateAdaptivePreset,
  computeRecentIntakeAverage,
  evaluateStallFuelFeedback,
} from '../src/lib/nutritionCoach.ts';
import {
  buildConsistencyGrid,
  buildNutritionStrengthWeekly,
  buildStrengthSeries,
  buildWeeklyMuscleSets,
} from '../src/lib/progressAnalytics.ts';

function makeStalledHistory(exercisePrefix) {
  return [
    {
      workoutLogId: `${exercisePrefix}-3`,
      startedAt: '2026-12-06T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 80, reps: 7, isEstimated: false, isWarmup: false },
        { setNumber: 2, weightKg: 80, reps: 7, isEstimated: false, isWarmup: false },
        { setNumber: 3, weightKg: 80, reps: 6, isEstimated: false, isWarmup: false },
      ],
    },
    {
      workoutLogId: `${exercisePrefix}-2`,
      startedAt: '2026-12-03T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 80, reps: 7, isEstimated: false, isWarmup: false },
        { setNumber: 2, weightKg: 80, reps: 7, isEstimated: false, isWarmup: false },
        { setNumber: 3, weightKg: 80, reps: 6, isEstimated: false, isWarmup: false },
      ],
    },
    {
      workoutLogId: `${exercisePrefix}-1`,
      startedAt: '2026-11-30T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 80, reps: 7, isEstimated: false, isWarmup: false },
        { setNumber: 2, weightKg: 80, reps: 7, isEstimated: false, isWarmup: false },
        { setNumber: 3, weightKg: 80, reps: 6, isEstimated: false, isWarmup: false },
      ],
    },
  ];
}

function makeNutritionDays(dates, kcal, protein, carbs = 220, fat = 65) {
  return dates.map((logged_date) => ({
    logged_date,
    energy_kcal: kcal,
    protein_g: protein,
    carbs_g: carbs,
    fat_g: fat,
  }));
}

test('evaluateStallFuelFeedback recommends protein when multiple lifts stall and 14d protein is below target', () => {
  const exercises = [
    { id: 'ex-1', name: 'Bench Press' },
    { id: 'ex-2', name: 'Overhead Press' },
  ];
  const splitExercises = [
    { exercise_id: 'ex-1', target_sets: 3, rep_min: 6, rep_max: 10, weight_step_kg: 2.5 },
    { exercise_id: 'ex-2', target_sets: 3, rep_min: 6, rep_max: 10, weight_step_kg: 2.5 },
  ];
  const historyByExercise = {
    'ex-1': makeStalledHistory('bench'),
    'ex-2': makeStalledHistory('ohp'),
  };
  const nutritionLogs = makeNutritionDays(
    ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'],
    2350,
    150
  );

  const feedback = evaluateStallFuelFeedback({
    exercises,
    splitExercises,
    historyByExercise,
    nutritionLogs,
    targetKcal: 2400,
    targetProteinG: 180,
    todayIso: '2026-12-07',
  });

  assert.ok(feedback);
  assert.equal(feedback.kind, 'increase_protein');
  assert.equal(feedback.stalledCount, 2);
  assert.ok(feedback.deltaProteinG >= 20);
  assert.ok(!feedback.headline.includes('—'));
  assert.ok(!feedback.detail.includes('—'));
});

test('evaluateStallFuelFeedback recommends carbs when protein is met while multiple lifts stall', () => {
  const exercises = [
    { id: 'ex-1', name: 'Bench Press' },
    { id: 'ex-2', name: 'Squat' },
  ];
  const splitExercises = [
    { exercise_id: 'ex-1', target_sets: 3, rep_min: 6, rep_max: 10, weight_step_kg: 2.5 },
    { exercise_id: 'ex-2', target_sets: 3, rep_min: 6, rep_max: 10, weight_step_kg: 2.5 },
  ];
  const historyByExercise = {
    'ex-1': makeStalledHistory('bench'),
    'ex-2': makeStalledHistory('squat'),
  };
  const nutritionLogs = makeNutritionDays(
    ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'],
    2350,
    182
  );

  const feedback = evaluateStallFuelFeedback({
    exercises,
    splitExercises,
    historyByExercise,
    nutritionLogs,
    targetKcal: 2400,
    targetProteinG: 180,
    todayIso: '2026-12-07',
  });

  assert.ok(feedback);
  assert.equal(feedback.kind, 'increase_carbs');
  assert.equal(feedback.deltaCarbsG, 35);
  assert.equal(feedback.deltaKcal, 140);
  assert.ok(!feedback.headline.includes('—'));
});

test('calculateAdaptivePreset protects protein, trims fats to 50g floor in cuts, and responds to feedback pills', () => {
  const cutPreset = NUTRITION_PHASE_PRESETS.find((p) => p.id === 'cut');
  const bulkPreset = NUTRITION_PHASE_PRESETS.find((p) => p.id === 'lean_bulk');
  assert.ok(cutPreset && bulkPreset);

  const logs = makeNutritionDays(
    ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'],
    2500,
    180,
    260,
    75
  );
  const recentIntake = computeRecentIntakeAverage(logs, '2026-12-07', 14);
  const fallbackTargets = { kcal: 2400, protein_g: 180, carbs_g: 250, fat_g: 70 };

  const cutResult = calculateAdaptivePreset({
    preset: cutPreset,
    recentIntake,
    fallbackTargets,
  });
  assert.equal(cutResult.source, 'recent_logs');
  assert.equal(cutResult.proposed.kcal, 2150);
  assert.equal(cutResult.proposed.protein_g, 180);
  assert.equal(cutResult.proposed.fat_g, 50); // trimmed to hormonal floor first
  assert.ok(cutResult.proposed.carbs_g >= 220); // carbs largely spared

  const gentlerCut = calculateAdaptivePreset({
    preset: cutPreset,
    recentIntake,
    fallbackTargets,
    feedback: ['make_gentler', 'higher_protein'],
  });
  assert.ok(gentlerCut.proposed.kcal > cutResult.proposed.kcal);
  assert.equal(gentlerCut.proposed.protein_g, 200);

  const bulkResult = calculateAdaptivePreset({
    preset: bulkPreset,
    recentIntake,
    fallbackTargets,
  });
  assert.equal(bulkResult.proposed.kcal, 2700);
  assert.ok(bulkResult.proposed.carbs_g - bulkResult.baseline.carbs_g >= 35);
});

test('progressAnalytics computes e1RM markers, muscle sets, correlation, and 28-day consistency', () => {
  const sessions = [
    {
      workoutLogId: 'w1',
      startedAt: '2026-12-01T10:00:00Z',
      sets: [{ setNumber: 1, weightKg: 80, reps: 8, isEstimated: false, isWarmup: false }],
    },
    {
      workoutLogId: 'w2',
      startedAt: '2026-12-04T10:00:00Z',
      sets: [{ setNumber: 1, weightKg: 85, reps: 8, isEstimated: false, isWarmup: false }],
    },
    {
      workoutLogId: 'w3',
      startedAt: '2026-12-07T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 85, reps: 8, isEstimated: false, isWarmup: false },
        { setNumber: 2, weightKg: 85, reps: 8, isEstimated: false, isWarmup: false },
      ],
    },
  ];

  const series = buildStrengthSeries(sessions, '4W', '2026-12-07');
  assert.equal(series.length, 3);
  assert.equal(series[1].marker, 'load_up');
  assert.ok(series[1].e1rmKg > series[0].e1rmKg);

  const muscleSets = buildWeeklyMuscleSets({
    historyByExercise: { 'ex-1': sessions },
    exercises: [{ id: 'ex-1', primary_muscle: 'Chest' }],
    todayIso: '2026-12-07',
  });
  assert.deepEqual(muscleSets, [{ muscle: 'Chest', sets: 2 }]);

  const weekly = buildNutritionStrengthWeekly({
    historyByExercise: { 'ex-1': sessions },
    nutritionLogs: makeNutritionDays(['2026-12-01', '2026-12-07'], 2400, 180),
    timeframe: '4W',
    todayIso: '2026-12-07',
  });
  assert.ok(weekly.length >= 2);
  assert.equal(weekly[0].strengthIndex, 100);

  const grid = buildConsistencyGrid({
    historyByExercise: { 'ex-1': sessions },
    cardioLogs: [{ logged_at: '2026-12-07T10:00:00Z' }],
    nutritionLogs: makeNutritionDays(['2026-12-07'], 2400, 180),
    targetKcal: 2400,
    targetProteinG: 180,
    todayIso: '2026-12-07',
  });
  assert.equal(grid.length, 28);
  const todayCell = grid[grid.length - 1];
  assert.equal(todayCell.dateIso, '2026-12-07');
  assert.equal(todayCell.hasWorkout, true);
  assert.equal(todayCell.hasCardio, true);
  assert.equal(todayCell.hitMacros, true);
});
