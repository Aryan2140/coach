import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTIVITY_LEVEL_OPTIONS,
  calculateTdeeMacros,
  DEFAULT_ACTIVITY_LEVEL,
  DEFAULT_AGE_YEARS,
  DEFAULT_HEIGHT_CM,
  DEFAULT_SEX,
  DEFAULT_TDEE_GOAL,
  feetInchesToCm,
  MUSCLE_MASS_OPTIONS,
  needsInitialMacroSetup,
  normalizeWeightToKg,
  TDEE_GOAL_OPTIONS,
} from '../src/lib/tdeeCalculator.ts';

test('tdeeCalculator: defaults to male, 175 cm, 25 yrs, moderate (1.55) activity, and maintenance goal', () => {
  assert.equal(DEFAULT_SEX, 'male');
  assert.equal(DEFAULT_HEIGHT_CM, 175);
  assert.equal(DEFAULT_AGE_YEARS, 25);
  assert.equal(DEFAULT_ACTIVITY_LEVEL, 'moderate');
  assert.equal(DEFAULT_TDEE_GOAL, 'maintenance');

  const moderateOpt = ACTIVITY_LEVEL_OPTIONS.find((a) => a.id === 'moderate');
  assert.equal(moderateOpt?.multiplier, 1.55);

  const implicit = calculateTdeeMacros({ weightKg: 80, muscleMassLevel: 'average' });
  const explicit = calculateTdeeMacros({
    weightKg: 80,
    heightCm: 175,
    ageYears: 25,
    sex: 'male',
    muscleMassLevel: 'average',
    activityLevel: 'moderate',
    goal: 'maintenance',
  });
  assert.deepEqual(implicit, explicit);
  assert.equal(implicit.activityLevel, 'moderate');
  assert.equal(implicit.goal, 'maintenance');
});

test('tdeeCalculator: computes Mifflin-St Jeor BMR/TDEE across height, age, and sex and scales protein by muscle tier', () => {
  // Male: 80kg, 180cm, 25yrs => 10*80 + 6.25*180 - 5*25 + 5 = 1805 kcal
  const youngTall = calculateTdeeMacros({
    weightKg: 80,
    heightCm: 180,
    ageYears: 25,
    sex: 'male',
    activityLevel: 'moderate',
    goal: 'maintenance',
  });
  assert.equal(youngTall.rmrKcal, 1805);
  assert.equal(youngTall.tdeeKcal, Math.round(1805 * 1.55));
  assert.equal(youngTall.kj, Math.round(youngTall.tdeeKcal * 4.184));

  // Older male: 80kg, 180cm, 55yrs => 1655 kcal (-150 BMR)
  const older = calculateTdeeMacros({
    weightKg: 80,
    heightCm: 180,
    ageYears: 55,
    sex: 'male',
    activityLevel: 'moderate',
    goal: 'maintenance',
  });
  assert.equal(older.rmrKcal, 1655);
  assert.ok(older.tdeeKcal < youngTall.tdeeKcal);

  // Shorter male: 80kg, 165cm, 25yrs => 1711 kcal
  const shorter = calculateTdeeMacros({
    weightKg: 80,
    heightCm: 165,
    ageYears: 25,
    sex: 'male',
    activityLevel: 'moderate',
    goal: 'maintenance',
  });
  assert.equal(shorter.rmrKcal, Math.round(800 + 6.25 * 165 - 125 + 5));
  assert.ok(shorter.tdeeKcal < youngTall.tdeeKcal);

  // Female: 65kg, 165cm, 28yrs => 650 + 1031.25 - 140 - 161 = 1380 kcal
  const female = calculateTdeeMacros({
    weightKg: 65,
    heightCm: 165,
    ageYears: 28,
    sex: 'female',
    activityLevel: 'moderate',
    goal: 'maintenance',
  });
  assert.equal(female.rmrKcal, Math.round(650 + 1031.25 - 140 - 161));
  assert.equal(female.tdeeKcal, Math.round((650 + 1031.25 - 140 - 161) * 1.55));

  // Imperial height helper: 5 ft 10 in = 70 in * 2.54 = 177.8 cm
  assert.ok(Math.abs(feetInchesToCm(5, 10) - 177.8) < 0.01);

  // Muscle mass tiers still scale protein factor without altering Mifflin-St Jeor BMR
  const tiers = [
    { level: 'beginner', proteinFactor: 1.8 },
    { level: 'average', proteinFactor: 2.0 },
    { level: 'muscular', proteinFactor: 2.1 },
    { level: 'advanced', proteinFactor: 2.2 },
  ];
  for (const t of tiers) {
    const res = calculateTdeeMacros({
      weightKg: 80,
      heightCm: 180,
      ageYears: 25,
      sex: 'male',
      muscleMassLevel: t.level,
      activityLevel: 'moderate',
      goal: 'maintenance',
    });
    assert.equal(res.rmrKcal, 1805);
    assert.equal(res.protein_g, Math.round(80 * t.proteinFactor));
    assert.equal(res.fat_g, Math.max(50, Math.round(80 * 0.75)));
    assert.equal(
      res.carbs_g,
      Math.max(50, Math.round((res.tdeeKcal - res.protein_g * 4 - res.fat_g * 9) / 4))
    );
    assert.equal(res.fibre_g, Math.round((res.tdeeKcal / 1000) * 14));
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
