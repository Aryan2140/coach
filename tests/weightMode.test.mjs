import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatPlateLevel,
  normalizeExerciseWeightModes,
  normalizeWeightMode,
  resolveExerciseWeightMode,
} from '../src/lib/units.ts';
import {
  filterSessionsByWeightMode,
  selectBestInRangePreFill,
} from '../src/lib/progressionQueries.ts';
import {
  buildCoachAdviceSentence,
  calculateNextSessionTarget,
} from '../src/lib/progressionEngine.ts';

const KG_ONLY = { show_kg: true, show_lbs: false, primary_mass_unit: 'kg' };

test('weightMode: resolves global default and per-exercise overrides safely', () => {
  assert.equal(normalizeWeightMode('plate'), 'plate');
  assert.equal(normalizeWeightMode('mass'), 'mass');
  assert.equal(normalizeWeightMode('unknown'), 'mass');

  const overrides = normalizeExerciseWeightModes({
    'ex-lat': 'plate',
    'ex-bench': 'mass',
    'ex-bad': 'invalid',
  });
  assert.deepEqual(overrides, { 'ex-lat': 'plate', 'ex-bench': 'mass' });

  // Global mass with per-exercise plate override
  const prefsMassDefault = {
    weight_mode: 'mass',
    exercise_weight_modes: overrides,
  };
  assert.equal(resolveExerciseWeightMode('ex-lat', prefsMassDefault), 'plate');
  assert.equal(resolveExerciseWeightMode('ex-squat', prefsMassDefault), 'mass');

  // Global plate with per-exercise mass override
  const prefsPlateDefault = {
    weight_mode: 'plate',
    exercise_weight_modes: overrides,
  };
  assert.equal(resolveExerciseWeightMode('ex-bench', prefsPlateDefault), 'mass');
  assert.equal(resolveExerciseWeightMode('ex-squat', prefsPlateDefault), 'plate');

  assert.equal(formatPlateLevel(7, 'short'), '#7');
  assert.equal(formatPlateLevel(7, 'long'), 'Plate 7');
  assert.equal(formatPlateLevel(7.5, 'long'), 'Plate 7.5');
});

test('weightMode: mass and plate histories stay completely isolated across accidental switches', () => {
  const mixedHistory = [
    {
      workoutLogId: 'w-mass-1',
      startedAt: '2026-12-20T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 60, weightMode: 'mass', plateLevel: null, reps: 10, isEstimated: false },
        { setNumber: 2, weightKg: 60, weightMode: 'mass', plateLevel: null, reps: 10, isEstimated: false },
      ],
    },
    {
      workoutLogId: 'w-plate-1',
      startedAt: '2026-12-22T10:00:00Z',
      sets: [
        { setNumber: 1, weightKg: 0, weightMode: 'plate', plateLevel: 8, reps: 12, isEstimated: false },
        { setNumber: 2, weightKg: 0, weightMode: 'plate', plateLevel: 8, reps: 12, isEstimated: false },
      ],
    },
  ];

  // Mass lane ignores plate logs completely
  const massOnly = filterSessionsByWeightMode(mixedHistory, 'mass');
  assert.equal(massOnly.length, 1);
  assert.equal(massOnly[0].sets[0].weightKg, 60);

  // Plate lane ignores mass logs completely and projects plateLevel
  const plateOnly = filterSessionsByWeightMode(mixedHistory, 'plate');
  assert.equal(plateOnly.length, 1);
  assert.equal(plateOnly[0].sets[0].weightKg, 8);

  // Pre-fill selects the right lane
  const massPreFill = selectBestInRangePreFill(mixedHistory, {
    repMin: 8,
    repMax: 12,
    weightMode: 'mass',
  });
  assert.equal(massPreFill.weightKg, 60);
  assert.equal(massPreFill.reps, 10);

  const platePreFill = selectBestInRangePreFill(mixedHistory, {
    repMin: 8,
    repMax: 12,
    weightMode: 'plate',
  });
  assert.equal(platePreFill.weightKg, 8);
  assert.equal(platePreFill.reps, 12);

  // Progression in plate mode steps up by +1 integer plate (Plate 8 x 12 -> Plate 9 x 8)
  const plateTarget = calculateNextSessionTarget(
    {
      exerciseId: 'ex-lat',
      exerciseName: 'Lat Pulldown',
      targetSets: 2,
      repMin: 8,
      repMax: 12,
      weightStepKg: 2.5,
      weightMode: 'plate',
    },
    mixedHistory
  );
  assert.equal(plateTarget.action, 'increase_weight');
  assert.equal(plateTarget.targetWeightKg, 9);
  assert.equal(plateTarget.targetRepsPerSet[0], 8);

  // Coaching copy formats as Plate 9, never "9 kg"
  const adviceParts = buildCoachAdviceSentence(
    plateTarget,
    { repMin: 8, repMax: 12, weightStepKg: 2.5, weightMode: 'plate' },
    0,
    KG_ONLY
  );
  const adviceText = adviceParts.map((p) => p.text).join('');
  assert.match(adviceText, /Plate 9/);
  assert.doesNotMatch(adviceText, /kg/);

  // Switching back to mass mode restores 60 kg progression untouched!
  const massTarget = calculateNextSessionTarget(
    {
      exerciseId: 'ex-lat',
      exerciseName: 'Lat Pulldown',
      targetSets: 2,
      repMin: 8,
      repMax: 12,
      weightStepKg: 2.5,
      weightMode: 'mass',
    },
    mixedHistory
  );
  assert.equal(massTarget.action, 'add_reps');
  assert.equal(massTarget.targetWeightKg, 60);
  assert.equal(massTarget.targetRepsPerSet[0], 11);
});
