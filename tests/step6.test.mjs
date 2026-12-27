import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjustTargetSeconds,
  computeElapsedMs,
  computeRemainingMs,
  createDefaultCardioTimerState,
  estimateCardioKcal,
  formatDurationClock,
  isCardioFinisherActive,
  pauseTimer,
  resetTimer,
  splitCardioPreset,
  startTimer,
} from '../src/lib/cardio.ts';
import { parseAndValidateSplitImport } from '../src/lib/splitShare.ts';
import { parseAndValidateNutritionImport } from '../src/lib/nutritionShare.ts';
import {
  DEFAULT_NUTRITION,
  DEFAULT_SPLITS,
} from '../src/lib/defaultPrograms.ts';
import {
  hasAnyDefaultNutrition,
  hasAnyDefaultSplits,
} from '../src/lib/defaultProgramMeta.ts';

test('cardio timer: start, pause, elapsed/remaining, adjust, reset', () => {
  const base = createDefaultCardioTimerState({ targetSeconds: 900 });
  assert.equal(computeElapsedMs(base, 10_000), 0);
  assert.equal(computeRemainingMs(base, 10_000), 900_000);

  const started = startTimer(base, 1_000);
  assert.equal(started.running, true);
  assert.equal(computeElapsedMs(started, 61_000), 60_000);
  assert.equal(computeRemainingMs(started, 61_000), 840_000);

  const paused = pauseTimer(started, 61_000);
  assert.equal(paused.running, false);
  assert.equal(paused.accumulatedMs, 60_000);
  assert.equal(computeElapsedMs(paused, 120_000), 60_000);

  const adjusted = adjustTargetSeconds(paused, 60);
  assert.equal(adjusted.targetSeconds, 960);

  const reset = resetTimer(adjusted);
  assert.equal(reset.running, false);
  assert.equal(reset.accumulatedMs, 0);
  assert.equal(reset.startedAtIso, null);
});

test('cardio timer: formatDurationClock', () => {
  assert.equal(formatDurationClock(0), '00:00');
  assert.equal(formatDurationClock(65), '01:05');
  assert.equal(formatDurationClock(3661), '1:01:01');
});

test('estimateCardioKcal: returns positive kcal for modalities', () => {
  const treadmill = estimateCardioKcal({
    modality: 'treadmill',
    durationSeconds: 1800,
    inclinePercent: 10,
    speedKmh: 5,
    weightKg: 75,
  });
  assert.ok(treadmill > 150 && treadmill < 500);

  const stairs = estimateCardioKcal({
    modality: 'stairmaster',
    durationSeconds: 900,
    resistanceLevel: 8,
    weightKg: 75,
  });
  assert.ok(stairs > 80 && stairs < 350);

  assert.equal(
    estimateCardioKcal({ modality: 'bike', durationSeconds: 0 }),
    0
  );
});

test('isCardioFinisherActive & splitCardioPreset respect short session toggle', () => {
  const split = {
    id: 'split-1',
    user_id: 'u1',
    name: 'Push',
    accent_color: 'cyan',
    recurrence_type: 'weekdays',
    weekdays: [1],
    interval_value: 1,
    anchor_date: '2026-01-01',
    short_enabled: true,
    is_active: true,
    sort_order: 0,
    cardio_enabled: true,
    cardio_modality: 'treadmill',
    cardio_duration_minutes: 20,
    cardio_incline: 12,
    cardio_speed: 5.5,
    cardio_resistance: 5,
    cardio_include_in_short: false,
    cardio_notes: 'Zone 2',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };

  assert.equal(isCardioFinisherActive(split, 'regular'), true);
  assert.equal(isCardioFinisherActive(split, 'short'), false);

  const preset = splitCardioPreset(
    { ...split, cardio_include_in_short: true },
    'short'
  );
  assert.equal(preset.modality, 'treadmill');
  assert.equal(preset.durationMinutes, 20);
  assert.equal(preset.inclinePercent, 12);
});

test('splitShare: cardio finisher round-trips and remains backward compatible', () => {
  const split = {
    id: 'split-1',
    user_id: 'u1',
    name: 'Upper',
    accent_color: 'teal',
    recurrence_type: 'unscheduled',
    weekdays: [],
    interval_value: 1,
    anchor_date: '2026-01-01',
    short_enabled: true,
    is_active: true,
    sort_order: 0,
    cardio_enabled: true,
    cardio_modality: 'stairmaster',
    cardio_duration_minutes: 15,
    cardio_incline: null,
    cardio_speed: null,
    cardio_resistance: 8,
    cardio_include_in_short: true,
    cardio_notes: 'Steady pace',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };

  const basePayload = {
    schema: 'kinetic.split.v2',
    name: split.name,
    accent_color: split.accent_color,
    recurrence_type: split.recurrence_type,
    weekdays: split.weekdays,
    interval_value: split.interval_value,
    anchor_date: split.anchor_date,
    short_enabled: split.short_enabled,
    cardio: {
      enabled: true,
      modality: 'stairmaster',
      duration_minutes: 15,
      incline: null,
      speed: null,
      resistance: 8,
      include_in_short: true,
      notes: 'Steady pace',
    },
    exercises: [
      {
        exercise_slug: 'bench-press',
        exercise_name: 'Bench Press',
        regular_sets: 3,
        short_sets: 2,
        rep_min: 8,
        rep_max: 12,
        weight_step_kg: 2.5,
      },
    ],
  };

  const parsed = parseAndValidateSplitImport(JSON.stringify(basePayload));
  assert.equal(parsed.ok, true, parsed.ok ? '' : parsed.error);
  if (parsed.ok) {
    assert.equal(parsed.payload.cardio?.enabled, true);
    assert.equal(parsed.payload.cardio?.modality, 'stairmaster');
    assert.equal(parsed.payload.cardio?.resistance, 8);
    assert.equal(parsed.payload.cardio?.include_in_short, true);
  }

  // Backward compatibility: payload without cardio field
  const legacyObj = { ...basePayload };
  delete legacyObj.cardio;
  const legacyParsed = parseAndValidateSplitImport(JSON.stringify(legacyObj));
  assert.equal(legacyParsed.ok, true, legacyParsed.ok ? '' : legacyParsed.error);
  if (legacyParsed.ok) {
    assert.equal(legacyParsed.payload.cardio, undefined);
  }
});

test('defaultPrograms: 7 starter splits default to Anytime (unscheduled) and valid share payloads', () => {
  assert.equal(DEFAULT_SPLITS.length, 7);
  const expectedNames = [
    'Sharms',
    'Legs',
    'Shoulders/Chest/Back',
    'Anterior',
    'Posterior',
    'Push',
    'Pull',
  ];
  assert.deepEqual(
    DEFAULT_SPLITS.map((s) => s.name),
    expectedNames
  );
  for (const split of DEFAULT_SPLITS) {
    assert.equal(split.recurrence_type, 'unscheduled');
    assert.deepEqual(split.weekdays, []);
    const parsed = parseAndValidateSplitImport(JSON.stringify(split));
    assert.equal(parsed.ok, true, `${split.name} failed validation: ${parsed.ok ? '' : parsed.error}`);
  }
  assert.equal(hasAnyDefaultSplits([{ name: 'Sharms' }]), true);
  assert.equal(hasAnyDefaultSplits([{ name: 'Custom Routine' }]), false);
});

test('defaultPrograms: starter nutrition payload validates cleanly and detects defaults', () => {
  assert.equal(DEFAULT_NUTRITION.ingredients.length, 13);
  assert.equal(DEFAULT_NUTRITION.meals.length, 6);
  const parsed = parseAndValidateNutritionImport(JSON.stringify(DEFAULT_NUTRITION));
  assert.equal(parsed.ok, true, parsed.ok ? '' : parsed.error);
  assert.equal(hasAnyDefaultNutrition([], [{ name: 'Breakfast' }]), true);
  assert.equal(hasAnyDefaultNutrition([{ name: 'Bread' }], []), true);
  assert.equal(hasAnyDefaultNutrition([{ name: 'Oats' }], [{ name: 'Smoothie' }]), false);
});
