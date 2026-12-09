import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTIVITY_LEVEL_OPTIONS,
  calculateTdeeMacros,
  DEFAULT_ACTIVITY_LEVEL,
  DEFAULT_TDEE_GOAL,
  MUSCLE_MASS_OPTIONS,
  needsInitialMacroSetup,
  normalizeWeightToKg,
  TDEE_GOAL_OPTIONS,
} from '../src/lib/tdeeCalculator.ts';

test('tdeeCalculator: defaults to moderate (1.55) activity level and maintenance goal', () => {
  assert.equal(DEFAULT_ACTIVITY_LEVEL, 'moderate');
  assert.equal(DEFAULT_TDEE_GOAL, 'maintenance');

  const moderateOpt = ACTIVITY_LEVEL_OPTIONS.find((a) => a.id === 'moderate');
  assert.equal(moderateOpt?.multiplier, 1.55);

  const implicit = calculateTdeeMacros({ weightKg: 80, muscleMassLevel: 'average' });
  const explicit = calculateTdeeMacros({
    weightKg: 80,
    muscleMassLevel: 'average',
    activityLevel: 'moderate',
    goal: 'maintenance',
  });
  assert.deepEqual(implicit, explicit);
  assert.equal(implicit.activityLevel, 'moderate');
  assert.equal(implicit.goal, 'maintenance');
});

test('tdeeCalculator: computes Katch-McArdle RMR, TDEE, kJ, protein, carbs, fat, and fibre across muscle mass tiers', () => {
  const tiers = [
    { level: 'beginner', lbmFactor: 0.72, proteinFactor: 1.8 },
    { level: 'average', lbmFactor: 0.78, proteinFactor: 2.0 },
    { level: 'muscular', lbmFactor: 0.83, proteinFactor: 2.1 },
    { level: 'advanced', lbmFactor: 0.87, proteinFactor: 2.2 },
  ];

  let prevTdee = 0;
  for (const t of tiers) {
    const res = calculateTdeeMacros({
      weightKg: 80,
      muscleMassLevel: t.level,
      activityLevel: 'moderate',
      goal: 'maintenance',
    });
    const expectedRawRmr = 370 + 21.6 * (80 * t.lbmFactor);
    const expectedTdee = Math.round(expectedRawRmr * 1.55);
    assert.equal(res.rmrKcal, Math.round(expectedRawRmr));
    assert.equal(res.tdeeKcal, expectedTdee);
    assert.equal(res.kcal, expectedTdee);
    assert.equal(res.kj, Math.round(expectedTdee * 4.184));
    assert.equal(res.protein_g, Math.round(80 * t.proteinFactor));
    assert.equal(res.fat_g, Math.max(50, Math.round(80 * 0.75)));
    assert.equal(
      res.carbs_g,
      Math.max(50, Math.round((expectedTdee - res.protein_g * 4 - res.fat_g * 9) / 4))
    );
    assert.equal(res.fibre_g, Math.round((expectedTdee / 1000) * 14));
    assert.ok(res.tdeeKcal > prevTdee, 'higher muscle mass should raise TDEE');
    prevTdee = res.tdeeKcal;
  }
});

test('tdeeCalculator: converts lbs to kg accurately and enforces 50g fat floor during cuts', () => {
  const weightKg = normalizeWeightToKg(132.277, 'lbs');
  assert.ok(Math.abs(weightKg - 60) < 0.05);

  // 60 kg * 0.65 = 39 g -> must clamp to 50 g fat floor during cut & mini_cut
  const cut = calculateTdeeMacros({
    weightKg: 60,
    muscleMassLevel: 'average',
    activityLevel: 'moderate',
    goal: 'cut',
  });
  const miniCut = calculateTdeeMacros({
    weightKg: 60,
    muscleMassLevel: 'average',
    activityLevel: 'moderate',
    goal: 'mini_cut',
  });
  const bulk = calculateTdeeMacros({
    weightKg: 80,
    muscleMassLevel: 'average',
    activityLevel: 'moderate',
    goal: 'lean_bulk',
  });

  assert.equal(cut.fat_g, 50);
  assert.equal(miniCut.fat_g, 50);
  assert.equal(cut.kcal, cut.tdeeKcal - 350);
  assert.equal(miniCut.kcal, miniCut.tdeeKcal - 500);
  assert.equal(bulk.kcal, bulk.tdeeKcal + 200);
});

test('tdeeCalculator: needsInitialMacroSetup detects untouched default targets and copy has no em dashes', () => {
  assert.equal(
    needsInitialMacroSetup({
      daily_energy_target_kcal: 2400,
      daily_protein_target_g: 180,
      daily_carbs_target_g: 250,
      daily_fat_target_g: 70,
      macro_schedule: { profiles: [], weekday_profile_ids: {}, date_profile_ids: {} },
    }),
    true
  );

  assert.equal(
    needsInitialMacroSetup({
      daily_energy_target_kcal: 2650,
      daily_protein_target_g: 180,
      daily_carbs_target_g: 250,
      daily_fat_target_g: 70,
      macro_schedule: { profiles: [], weekday_profile_ids: {}, date_profile_ids: {} },
    }),
    false
  );

  const allCopy = [
    ...MUSCLE_MASS_OPTIONS.flatMap((o) => [o.label, o.shortLabel, o.helper]),
    ...ACTIVITY_LEVEL_OPTIONS.flatMap((o) => [o.label, o.helper]),
    ...TDEE_GOAL_OPTIONS.map((o) => o.label),
  ].join(' ');
  assert.equal(allCopy.includes('—'), false);
});
