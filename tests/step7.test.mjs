import test from 'node:test';
import assert from 'node:assert/strict';

import { selectBestInRangePreFill } from '../src/lib/progressionQueries.ts';
import {
  buildMaintenanceRampPlan,
  computeEndDate,
  computePhaseProgress,
  formatPhasePillText,
  getEffectivePhaseTargets,
} from '../src/lib/nutritionCoach.ts';

/* ------------------------------------------------------------------ */
/* 1. Exercise Pre-Fill Selector (Highest Weight In Range + Best Reps) */
/* ------------------------------------------------------------------ */

test('selectBestInRangePreFill picks highest weight in rep range and highest reps at that weight', () => {
  const sessions = [
    {
      workoutLogId: 'w-recent',
      startedAt: '2026-12-06T10:00:00Z',
      sets: [
        // Out of range (too heavy, below repMin=6) — must be ignored
        { setLogId: 's1', setNumber: 1, weightKg: 110, reps: 4, isEstimated: false, isWarmup: false },
        // In range at 100kg for 6 reps
        { setLogId: 's2', setNumber: 2, weightKg: 100, reps: 6, isEstimated: false, isWarmup: false },
        // Lighter weight with more reps — must not beat 100kg
        { setLogId: 's3', setNumber: 3, weightKg: 90, reps: 10, isEstimated: false, isWarmup: false },
      ],
    },
    {
      workoutLogId: 'w-older',
      startedAt: '2026-12-01T10:00:00Z',
      sets: [
        // Same highest in-range weight (100kg) but higher reps (8 within [6, 10]) -> wins tie-break
        { setLogId: 's4', setNumber: 1, weightKg: 100, reps: 8, isEstimated: false, isWarmup: false },
        // Same weight (100kg) but above repMax=10 — must be excluded from in-range
        { setLogId: 's5', setNumber: 2, weightKg: 100, reps: 12, isEstimated: false, isWarmup: false },
      ],
    },
  ];

  const result = selectBestInRangePreFill(sessions, { repMin: 6, repMax: 10 });
  assert.deepEqual(result, {
    weightKg: 100,
    reps: 8,
    source: 'in_range_best',
  });
});

test('selectBestInRangePreFill excludes warmup and estimated sets', () => {
  const sessions = [
    {
      workoutLogId: 'w1',
      startedAt: '2026-12-05T10:00:00Z',
      sets: [
        { setLogId: 's1', setNumber: 1, weightKg: 140, reps: 8, isEstimated: true, isWarmup: false },
        { setLogId: 's2', setNumber: 2, weightKg: 120, reps: 8, isEstimated: false, isWarmup: true },
        { setLogId: 's3', setNumber: 3, weightKg: 85, reps: 7, isEstimated: false, isWarmup: false },
      ],
    },
  ];

  const result = selectBestInRangePreFill(sessions, { repMin: 6, repMax: 10 });
  assert.deepEqual(result, {
    weightKg: 85,
    reps: 7,
    source: 'in_range_best',
  });
});

test('selectBestInRangePreFill falls back to most recent clean working set when none are in range', () => {
  const sessions = [
    {
      workoutLogId: 'w-old',
      startedAt: '2026-12-01T10:00:00Z',
      sets: [
        { setLogId: 's1', setNumber: 1, weightKg: 70, reps: 15, isEstimated: false, isWarmup: false },
      ],
    },
    {
      workoutLogId: 'w-new',
      startedAt: '2026-12-07T10:00:00Z',
      sets: [
        { setLogId: 's2', setNumber: 1, weightKg: 95, reps: 3, isEstimated: false, isWarmup: false },
        { setLogId: 's3', setNumber: 2, weightKg: 92.5, reps: 4, isEstimated: false, isWarmup: false },
        { setLogId: 's4', setNumber: 3, weightKg: 100, reps: 8, isEstimated: true, isWarmup: false },
      ],
    },
  ];

  const result = selectBestInRangePreFill(sessions, { repMin: 6, repMax: 10 });
  assert.deepEqual(result, {
    weightKg: 92.5,
    reps: 4,
    source: 'most_recent',
  });
});

test('selectBestInRangePreFill handles empty history and bodyweight (0 kg) sets cleanly', () => {
  const empty = selectBestInRangePreFill([], { repMin: 8, repMax: 12 });
  assert.deepEqual(empty, {
    weightKg: 0,
    reps: 8,
    source: 'empty_default',
  });

  const onlyEstimated = selectBestInRangePreFill(
    [
      {
        workoutLogId: 'w1',
        startedAt: '2026-12-07T10:00:00Z',
        sets: [
          { setLogId: 's1', setNumber: 1, weightKg: 60, reps: 10, isEstimated: true, isWarmup: false },
        ],
      },
    ],
    { repMin: 8, repMax: 12 }
  );
  assert.deepEqual(onlyEstimated, {
    weightKg: 0,
    reps: 8,
    source: 'empty_default',
  });

  const bodyweight = selectBestInRangePreFill(
    [
      {
        workoutLogId: 'w2',
        startedAt: '2026-12-07T10:00:00Z',
        sets: [
          { setLogId: 's1', setNumber: 1, weightKg: 0, reps: 9, isEstimated: false, isWarmup: false },
          { setLogId: 's2', setNumber: 2, weightKg: 0, reps: 11, isEstimated: false, isWarmup: false },
        ],
      },
    ],
    { repMin: 8, repMax: 12 }
  );
  assert.deepEqual(bodyweight, {
    weightKg: 0,
    reps: 11,
    source: 'in_range_best',
  });
});

/* ------------------------------------------------------------------ */
/* 2. Weekly Maintenance Ramp & Nutrition Phase Progression            */
/* ------------------------------------------------------------------ */

test('buildMaintenanceRampPlan steps up cleanly from a cut while holding protein steady', () => {
  const plan = buildMaintenanceRampPlan({
    currentKcal: 2000,
    maintenanceKcal: 2350,
    proteinG: 185,
    carbsG: 190,
    fatG: 55,
    stepKcal: 100,
  });

  assert.equal(plan.stepKcal, 100);
  assert.equal(plan.durationWeeks, 4);
  assert.deepEqual(
    plan.weeks.map((w) => w.kcal),
    [2100, 2200, 2300, 2350]
  );

  for (const wk of plan.weeks) {
    assert.equal(wk.protein_g, 185);
    assert.ok(wk.carbs_g >= 190);
    assert.ok(wk.fat_g >= 55);
  }
});

test('buildMaintenanceRampPlan steps down cleanly from a bulk while holding protein steady', () => {
  const plan = buildMaintenanceRampPlan({
    currentKcal: 2800,
    maintenanceKcal: 2500,
    proteinG: 180,
    carbsG: 340,
    fatG: 80,
    stepKcal: 75,
  });

  assert.equal(plan.stepKcal, -75);
  assert.equal(plan.durationWeeks, 4);
  assert.deepEqual(
    plan.weeks.map((w) => w.kcal),
    [2725, 2650, 2575, 2500]
  );

  for (const wk of plan.weeks) {
    assert.equal(wk.protein_g, 180);
  }
  assert.ok(plan.weeks[3].carbs_g < 340);
  assert.ok(plan.weeks[3].fat_g < 80);
});

test('getEffectivePhaseTargets advances weekly targets for active maintenance_ramp phase', () => {
  const startDate = '2026-12-01';
  const endDate = computeEndDate(startDate, 4); // 2026-12-29

  const rampPhase = {
    name: 'Maintenance Ramp',
    phase_type: 'maintenance_ramp',
    start_date: startDate,
    end_date: endDate,
    duration_weeks: 4,
    status: 'active',
    paused_at: null,
    target_kcal: 2000,
    target_protein_g: 180,
    target_carbs_g: 190,
    target_fat_g: 55,
    ramp_step_kcal: 100,
    ramp_target_kcal: 2400,
  };

  const wk1 = getEffectivePhaseTargets(rampPhase, '2026-12-03');
  const wk2 = getEffectivePhaseTargets(rampPhase, '2026-12-09');
  const wk3 = getEffectivePhaseTargets(rampPhase, '2026-12-16');
  const wk4 = getEffectivePhaseTargets(rampPhase, '2026-12-24');

  assert.equal(wk1.weekNumber, 1);
  assert.equal(wk1.kcal, 2100);
  assert.equal(wk1.protein_g, 180);

  assert.equal(wk2.weekNumber, 2);
  assert.equal(wk2.kcal, 2200);
  assert.equal(wk2.protein_g, 180);

  assert.equal(wk3.weekNumber, 3);
  assert.equal(wk3.kcal, 2300);

  assert.equal(wk4.weekNumber, 4);
  assert.equal(wk4.kcal, 2400);

  assert.equal(
    formatPhasePillText(rampPhase, '2026-12-09'),
    'Ramp · Wk 2/4 · +100 kcal'
  );
});

test('computePhaseProgress and formatPhasePillText handle active, paused, and ended phases', () => {
  const phase = {
    name: 'Mini Cut',
    phase_type: 'mini_cut',
    start_date: '2026-12-01',
    end_date: '2026-12-29',
    duration_weeks: 4,
    status: 'active',
    paused_at: null,
    ramp_step_kcal: null,
  };

  const mid = computePhaseProgress(phase, '2026-12-11');
  assert.equal(mid.elapsedDays, 10);
  assert.equal(mid.remainingDays, 18);
  assert.equal(mid.currentWeek, 2);
  assert.equal(mid.isEnded, false);
  assert.equal(
    formatPhasePillText(phase, '2026-12-11'),
    'Mini Cut · 18d left (Wk 2/4)'
  );

  const ended = computePhaseProgress(phase, '2026-12-29');
  assert.equal(ended.isEnded, true);
  assert.equal(
    formatPhasePillText(phase, '2026-12-29'),
    'Mini Cut · Complete'
  );

  const paused = {
    ...phase,
    status: 'paused',
    paused_at: '2026-12-11T08:00:00Z',
  };
  const pausedProgress = computePhaseProgress(paused, '2026-12-25');
  assert.equal(pausedProgress.elapsedDays, 10);
  assert.equal(pausedProgress.isEnded, false);
  assert.equal(
    formatPhasePillText(paused, '2026-12-25'),
    'Mini Cut · Paused (Wk 2/4)'
  );
});
