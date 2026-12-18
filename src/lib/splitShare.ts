import {
  clampFiniteNumber,
  isValidIsoDate,
  sanitizeSlug,
  sanitizeText,
  sanitizeWeekdays,
  stripJsonCodeFences,
} from './importValidation';
import { VALID_CARDIO_MODALITIES } from './cardio';
import { getTodayIsoDate } from './schedule';
import type {
  AccentColor,
  CardioModality,
  Exercise,
  RecurrenceType,
  Split,
  SplitExercise,
} from '@/types/database';

export interface PortableSplitExercise {
  exercise_slug: string;
  exercise_name: string;
  primary_muscle: string;
  equipment: string;
  movement_pattern: string;
  form_cue: string;
  sort_order: number;
  target_sets: number;
  short_target_sets: number | null;
  include_in_short: boolean;
  rep_min: number;
  rep_max: number;
  weight_step_kg: number;
  rest_seconds: number;
  is_active: boolean;
  notes: string | null;
}

export interface PortableSplitCardio {
  enabled: boolean;
  modality: CardioModality;
  duration_minutes: number;
  incline: number | null;
  speed: number | null;
  resistance: number | null;
  include_in_short: boolean;
  notes: string | null;
}

export interface PortableSplitPayload {
  schema: 'kinetic.split.v2';
  name: string;
  accent_color: AccentColor;
  recurrence_type: RecurrenceType;
  weekdays: number[];
  interval_value: number;
  anchor_date: string;
  short_enabled: boolean;
  cardio?: PortableSplitCardio;
  exercises: PortableSplitExercise[];
}

export const MAX_SPLIT_IMPORT_BYTES = 250_000;
export const MAX_SPLITS_PER_IMPORT = 14;
export const MAX_EXERCISES_PER_SPLIT = 40;

const VALID_COLORS: AccentColor[] = [
  'cyan',
  'lime',
  'coral',
  'violet',
  'amber',
  'rose',
  'emerald',
  'sky',
  'indigo',
  'orange',
  'teal',
  'slate',
];
const VALID_RECURRENCE: RecurrenceType[] = [
  'daily',
  'weekdays',
  'interval_days',
  'interval_weeks',
  'fortnightly',
  'unscheduled',
];

export function serializeSplitForExport(
  split: Split,
  splitExercises: SplitExercise[],
  exercisesById: Map<string, Exercise>
): { payload: PortableSplitPayload; json: string; filename: string } {
  const ordered = [...splitExercises].sort((a, b) => a.sort_order - b.sort_order);

  const payload: PortableSplitPayload = {
    schema: 'kinetic.split.v2',
    name: split.name,
    accent_color: split.accent_color,
    recurrence_type: split.recurrence_type,
    weekdays: split.weekdays ?? [],
    interval_value: split.interval_value ?? 1,
    anchor_date: split.anchor_date,
    short_enabled: Boolean(split.short_enabled),
    ...(split.cardio_enabled
      ? {
          cardio: {
            enabled: true,
            modality: split.cardio_modality ?? 'treadmill',
            duration_minutes: split.cardio_duration_minutes ?? 15,
            incline: split.cardio_incline ?? 10.0,
            speed: split.cardio_speed ?? 5.0,
            resistance: split.cardio_resistance ?? 5,
            include_in_short: Boolean(split.cardio_include_in_short),
            notes: split.cardio_notes ?? null,
          },
        }
      : {}),
    exercises: ordered.map((se, idx) => {
      const ex = exercisesById.get(se.exercise_id);
      return {
        exercise_slug: ex?.slug ?? 'custom-exercise',
        exercise_name: ex?.name ?? 'Custom Exercise',
        primary_muscle: ex?.primary_muscle ?? 'Full Body',
        equipment: ex?.equipment ?? 'Barbell',
        movement_pattern: ex?.movement_pattern ?? 'Horizontal Push',
        form_cue: ex?.form_cue ?? 'Control eccentric and drive cleanly through full range.',
        sort_order: idx,
        target_sets: se.target_sets,
        short_target_sets: se.short_target_sets,
        include_in_short: se.include_in_short,
        rep_min: se.rep_min,
        rep_max: se.rep_max,
        weight_step_kg: Number(se.weight_step_kg),
        rest_seconds: se.rest_seconds,
        is_active: se.is_active,
        notes: se.notes ?? null,
      };
    }),
  };

  const slug = sanitizeSlug(split.name, 60) || 'split';

  return {
    payload,
    json: JSON.stringify(payload, null, 2),
    filename: `${slug}.kinetic-split.json`,
  };
}

function validateSplitObject(
  obj: Record<string, unknown>
): { ok: true; payload: PortableSplitPayload } | { ok: false; error: string } {
  if (obj.schema !== undefined && obj.schema !== 'kinetic.split.v2') {
    return {
      ok: false,
      error: `Unsupported split schema "${String(obj.schema)}". Expected "kinetic.split.v2".`,
    };
  }

  const name = sanitizeText(obj.name, 80);
  if (!name) {
    return { ok: false, error: 'Split name is required (1–80 characters).' };
  }

  const accent_color: AccentColor = VALID_COLORS.includes(obj.accent_color as AccentColor)
    ? (obj.accent_color as AccentColor)
    : 'cyan';

  const recurrence_type: RecurrenceType = VALID_RECURRENCE.includes(
    obj.recurrence_type as RecurrenceType
  )
    ? (obj.recurrence_type as RecurrenceType)
    : 'weekdays';

  const weekdays = sanitizeWeekdays(obj.weekdays);
  const interval_value = Math.round(clampFiniteNumber(obj.interval_value, 1, 90, 1, 0));

  if (obj.anchor_date !== undefined && !isValidIsoDate(obj.anchor_date)) {
    return {
      ok: false,
      error: `Split "${name}" has an invalid anchor_date (expected YYYY-MM-DD).`,
    };
  }
  const anchor_date = isValidIsoDate(obj.anchor_date)
    ? obj.anchor_date
    : getTodayIsoDate();

  if (!Array.isArray(obj.exercises) || obj.exercises.length === 0) {
    return { ok: false, error: `Split "${name}" must contain at least one exercise.` };
  }
  if (obj.exercises.length > MAX_EXERCISES_PER_SPLIT) {
    return {
      ok: false,
      error: `Split "${name}" exceeds the ${MAX_EXERCISES_PER_SPLIT}-exercise limit.`,
    };
  }

  const exercises: PortableSplitExercise[] = [];
  for (let i = 0; i < obj.exercises.length; i++) {
    const rawItem = obj.exercises[i];
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) continue;
    const item = rawItem as Record<string, unknown>;

    const cleanSlug = sanitizeSlug(item.exercise_slug, 100);
    const exName = sanitizeText(item.exercise_name, 100);
    if (!cleanSlug && !exName) continue;

    const rep_min = Math.round(clampFiniteNumber(item.rep_min, 1, 100, 8, 0));
    const rep_max = Math.max(rep_min, Math.round(clampFiniteNumber(item.rep_max, 1, 100, 12, 0)));
    const target_sets = Math.round(clampFiniteNumber(item.target_sets, 1, 20, 3, 0));

    const shortRaw = item.short_target_sets;
    const short_target_sets =
      shortRaw === null || shortRaw === undefined
        ? null
        : Math.round(clampFiniteNumber(shortRaw, 0, 20, 0, 0));

    const notesRaw = sanitizeText(item.notes, 500);

    exercises.push({
      exercise_slug: cleanSlug || sanitizeSlug(exName, 100) || 'custom-exercise',
      exercise_name: exName || cleanSlug,
      primary_muscle: sanitizeText(item.primary_muscle, 40, 'Full Body'),
      equipment: sanitizeText(item.equipment, 40, 'Barbell'),
      movement_pattern: sanitizeText(item.movement_pattern, 50, 'Horizontal Push'),
      form_cue: sanitizeText(
        item.form_cue,
        300,
        'Control eccentric and drive cleanly through full range.'
      ),
      sort_order: exercises.length,
      target_sets,
      short_target_sets,
      include_in_short: item.include_in_short !== false,
      rep_min,
      rep_max,
      weight_step_kg: clampFiniteNumber(item.weight_step_kg, 0.25, 100, 2.5, 3),
      rest_seconds: Math.round(clampFiniteNumber(item.rest_seconds, 0, 3600, 120, 0)),
      is_active: item.is_active !== false,
      notes: notesRaw || null,
    });
  }

  if (exercises.length === 0) {
    return { ok: false, error: `No valid exercises found in "${name}".` };
  }

  let cardio: PortableSplitCardio | undefined;
  if (obj.cardio && typeof obj.cardio === 'object' && !Array.isArray(obj.cardio)) {
    const c = obj.cardio as Record<string, unknown>;
    const rawMod = typeof c.modality === 'string' ? c.modality : 'treadmill';
    const modality = VALID_CARDIO_MODALITIES.includes(rawMod as CardioModality)
      ? (rawMod as CardioModality)
      : 'treadmill';
    cardio = {
      enabled: Boolean(c.enabled),
      modality,
      duration_minutes: clampFiniteNumber(c.duration_minutes, 1, 240, 15, 0),
      incline:
        c.incline == null ? null : clampFiniteNumber(c.incline, 0, 25, 10, 1),
      speed:
        c.speed == null ? null : clampFiniteNumber(c.speed, 0.5, 40, 5, 1),
      resistance:
        c.resistance == null
          ? null
          : clampFiniteNumber(c.resistance, 1, 20, 5, 0),
      include_in_short: Boolean(c.include_in_short),
      notes: sanitizeText(c.notes, 200) || null,
    };
  }

  return {
    ok: true,
    payload: {
      schema: 'kinetic.split.v2',
      name,
      accent_color,
      recurrence_type,
      weekdays,
      interval_value,
      anchor_date,
      short_enabled: Boolean(obj.short_enabled),
      ...(cardio ? { cardio } : {}),
      exercises,
    },
  };
}

export function parseAndValidateSplitImport(
  rawJson: string
): { ok: true; payload: PortableSplitPayload } | { ok: false; error: string } {
  const many = parseAndValidateSplitImportMany(rawJson);
  if (!many.ok) return many;
  return { ok: true, payload: many.payloads[0] };
}

export function parseAndValidateSplitImportMany(
  rawJson: string
): { ok: true; payloads: PortableSplitPayload[] } | { ok: false; error: string } {
  if (typeof rawJson !== 'string') {
    return { ok: false, error: 'Paste JSON or upload a .json file first.' };
  }
  if (rawJson.length > MAX_SPLIT_IMPORT_BYTES) {
    return {
      ok: false,
      error: `Import payload is too large (max ${Math.round(MAX_SPLIT_IMPORT_BYTES / 1000)} KB).`,
    };
  }

  const cleaned = stripJsonCodeFences(rawJson);
  if (!cleaned) {
    return { ok: false, error: 'Paste JSON or upload a .json file first.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax.' };
  }

  const rawSplits: Record<string, unknown>[] = [];
  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        rawSplits.push(item as Record<string, unknown>);
      }
    }
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.splits)) {
      if (obj.schema !== undefined && obj.schema !== 'kinetic.split.v2') {
        return {
          ok: false,
          error: `Unsupported split schema "${String(obj.schema)}". Expected "kinetic.split.v2".`,
        };
      }
      for (const item of obj.splits) {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          rawSplits.push(item as Record<string, unknown>);
        }
      }
    } else {
      rawSplits.push(obj);
    }
  } else {
    return { ok: false, error: 'Import payload must be a JSON object or array of splits.' };
  }

  if (rawSplits.length === 0) {
    return { ok: false, error: 'No valid splits found in import payload.' };
  }
  if (rawSplits.length > MAX_SPLITS_PER_IMPORT) {
    return {
      ok: false,
      error: `Too many splits in one import (max ${MAX_SPLITS_PER_IMPORT}).`,
    };
  }

  const payloads: PortableSplitPayload[] = [];
  for (const item of rawSplits) {
    const res = validateSplitObject(item);
    if (!res.ok) return res;
    payloads.push(res.payload);
  }

  return { ok: true, payloads };
}

export const WORKOUT_EXAMPLE_JSON = JSON.stringify(
  {
    schema: 'kinetic.split.v2',
    name: 'Push Day',
    accent_color: 'cyan',
    recurrence_type: 'weekdays',
    weekdays: [1, 4],
    interval_value: 1,
    anchor_date: '2026-12-01',
    short_enabled: true,
    exercises: [
      {
        exercise_slug: 'incline-chest-press',
        exercise_name: 'Incline Chest Press',
        primary_muscle: 'Chest',
        equipment: 'Machine',
        movement_pattern: 'Incline Push',
        form_cue: 'Keep shoulder blades retracted into pad and lower smoothly to upper chest stretch.',
        sort_order: 0,
        target_sets: 3,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 6,
        rep_max: 10,
        weight_step_kg: 2.5,
        rest_seconds: 150,
        is_active: true,
        notes: null,
      },
      {
        exercise_slug: 'dumbbell-lateral-raise',
        exercise_name: 'Dumbbell Lateral Raise',
        primary_muscle: 'Shoulders',
        equipment: 'Dumbbell',
        movement_pattern: 'Isolation',
        form_cue: 'Lead with elbows slightly forward in the scapular plane to shoulder height.',
        sort_order: 1,
        target_sets: 4,
        short_target_sets: 2,
        include_in_short: true,
        rep_min: 10,
        rep_max: 15,
        weight_step_kg: 1.25,
        rest_seconds: 90,
        is_active: true,
        notes: null,
      },
    ],
  },
  null,
  2
);

export const WORKOUT_AI_PROMPT = `Convert my workout spreadsheet, notes, or routine below into valid JSON for the COACH app ("kinetic.split.v2" schema).

RULES:
1. Output ONLY raw valid JSON (no markdown explanation, no commentary).
2. If I only have ONE workout day/split, output a single split JSON object matching the example. If I have MULTIPLE days/splits (e.g. Push / Pull / Legs), output { "splits": [ ... ] } containing an array of split objects in that same schema.
3. For each split:
   - "accent_color" MUST be one of: "cyan", "lime", "coral", "violet".
   - "recurrence_type" MUST be "daily", "weekdays" (with "weekdays" array of 0=Sun..6=Sat), "interval_days", "interval_weeks", or "fortnightly".
   - "weight_step_kg" MUST be in kg (convert lbs increments by dividing by 2.20462, default 2.5).
   - Provide concise "form_cue", accurate "primary_muscle" and "equipment", plus "short_target_sets" & "include_in_short" if supporting quick sessions.

EXAMPLE FORMAT:
${WORKOUT_EXAMPLE_JSON}

NOW CONVERT MY WORKOUT ROUTINE BELOW INTO THAT EXACT JSON FORMAT:
[PASTE YOUR WORKOUT PLAN / SPREADSHEET / NOTES HERE]`;
