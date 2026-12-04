import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POSTURE_FRAMES_BY_PATTERN,
  getPostureTemplate,
  inferPosturePattern,
} from '../src/lib/posturePatterns.ts';
import { DEFAULT_THEME, THEME_DEFINITIONS, isValidThemeId } from '../src/lib/themes.ts';

test('posturePatterns: custom and core exercises infer accurate biomechanical patterns', () => {
  const cases = [
    [{ name: 'Hack Squat', primary_muscle: 'Quadriceps' }, 'leg_press'],
    [{ name: 'Stiff-Leg Deadlift (SLDL)', primary_muscle: 'Hamstrings' }, 'hip_hinge'],
    [{ name: 'Ab Crunch', primary_muscle: 'Core' }, 'core_crunch'],
    [{ name: 'Barbell Bench Press', primary_muscle: 'Chest' }, 'bench_press'],
    [{ name: 'Bodyweight Pull-Up', primary_muscle: 'Back' }, 'pull_up'],
    [{ name: 'Hamstring Curl', primary_muscle: 'Hamstrings' }, 'leg_curl'],
    [{ name: 'Hip Adduction Machine', primary_muscle: 'Adductors' }, 'leg_extension'],
    [{ name: 'Incline Chest Press', primary_muscle: 'Chest' }, 'incline_press'],
    [{ name: 'Kelso Shrug', primary_muscle: 'Traps' }, 'hip_hinge'],
    [{ name: 'Lat Pulldown', primary_muscle: 'Back' }, 'lat_pulldown'],
    [{ name: 'Leg Extension', primary_muscle: 'Quadriceps' }, 'leg_extension'],
    [{ name: 'Machine Cable Row (Flared Elbows)', primary_muscle: 'Back' }, 'seated_row'],
    [{ name: 'Machine Chest Fly', primary_muscle: 'Chest' }, 'chest_fly'],
    [{ name: 'Rear Delt Fly', primary_muscle: 'Shoulders' }, 'face_pull'],
    [{ name: 'Seated Calf Raise', primary_muscle: 'Calves' }, 'calf_raise'],
    [{ name: 'Standing Calf Raise', primary_muscle: 'Calves' }, 'calf_raise'],
    [{ name: 'Single arm tricep extension', primary_muscle: 'Triceps' }, 'tricep_extension'],
    [{ name: 'Standing Barbell Curl', primary_muscle: 'Biceps' }, 'bicep_curl'],
  ];

  for (const [input, expected] of cases) {
    const pattern = inferPosturePattern(input);
    assert.equal(pattern, expected, `${input.name} should infer ${expected}, got ${pattern}`);
    const tmpl = getPostureTemplate(input);
    assert.ok(tmpl.posture_frames.start?.joints, `${input.name} missing start joints`);
    assert.ok(tmpl.posture_frames.end?.joints, `${input.name} missing end joints`);
  }

  assert.equal(Object.keys(POSTURE_FRAMES_BY_PATTERN).length, 24);
});

test('themes: validates all 5 theme definitions cleanly', () => {
  assert.equal(DEFAULT_THEME, 'carbon');
  assert.equal(THEME_DEFINITIONS.length, 5);
  for (const def of THEME_DEFINITIONS) {
    assert.equal(isValidThemeId(def.id), true);
    assert.ok(def.preview.canvas.startsWith('#'));
    assert.ok(def.preview.surface.startsWith('#'));
    assert.ok(def.preview.accent.startsWith('#'));
  }
  assert.equal(isValidThemeId('unknown'), false);
  assert.equal(isValidThemeId(null), false);
});
