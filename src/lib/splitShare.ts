import type {
  AccentColor,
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

export interface PortableSplitPayload {
  schema: 'kinetic.split.v2';
  name: string;
  accent_color: AccentColor;
  recurrence_type: RecurrenceType;
  weekdays: number[];
  interval_value: number;
  anchor_date: string;
  short_enabled: boolean;
  exercises: PortableSplitExercise[];
}

const VALID_COLORS: AccentColor[] = ['cyan', 'lime', 'coral', 'violet'];
const VALID_RECURRENCE: RecurrenceType[] = [
  'daily',
  'weekdays',
  'interval_days',
  'interval_weeks',
  'fortnightly',
];

function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json|JSON)?\s*\n?([\s\S]*?)\n?```$/);
  if (fenced) return fenced[1].trim();
  return trimmed;
}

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

  const slug =
    split.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'split';

  return {
    payload,
    json: JSON.stringify(payload, null, 2),
    filename: `${slug}.kinetic-split.json`,
  };
}

function validateSplitObject(
  obj: Record<string, unknown>
): { ok: true; payload: PortableSplitPayload } | { ok: false; error: string } {
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  if (!name || name.length > 80) {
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

  const weekdays = Array.isArray(obj.weekdays)
    ? obj.weekdays
        .map(Number)
        .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    : [];

  const interval_value = Math.max(1, Math.round(Number(obj.interval_value) || 1));
  const anchor_date =
    typeof obj.anchor_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.anchor_date)
      ? obj.anchor_date
      : new Date().toISOString().slice(0, 10);

  const rawExercises = Array.isArray(obj.exercises) ? obj.exercises : [];
  if (rawExercises.length === 0) {
    return { ok: false, error: `Split "${name}" must contain at least one exercise.` };
  }

  const exercises: PortableSplitExercise[] = [];
  for (let i = 0; i < rawExercises.length; i++) {
    const item = rawExercises[i] as Record<string, unknown>;
    if (!item || typeof item !== 'object') continue;
    const slug = typeof item.exercise_slug === 'string' ? item.exercise_slug.trim() : '';
    const exName = typeof item.exercise_name === 'string' ? item.exercise_name.trim() : '';
    if (!slug && !exName) continue;

    const rep_min = Math.max(1, Math.round(Number(item.rep_min) || 8));
    const rep_max = Math.max(rep_min, Math.round(Number(item.rep_max) || 12));
    const target_sets = Math.min(20, Math.max(1, Math.round(Number(item.target_sets) || 3)));
    const shortRaw = item.short_target_sets;
    const short_target_sets =
      shortRaw === null || shortRaw === undefined
        ? null
        : Math.min(20, Math.max(0, Math.round(Number(shortRaw))));

    exercises.push({
      exercise_slug: slug || exName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      exercise_name: exName || slug,
      primary_muscle:
        typeof item.primary_muscle === 'string' && item.primary_muscle.trim()
          ? item.primary_muscle.trim()
          : 'Full Body',
      equipment:
        typeof item.equipment === 'string' && item.equipment.trim()
          ? item.equipment.trim()
          : 'Barbell',
      movement_pattern:
        typeof item.movement_pattern === 'string' && item.movement_pattern.trim()
          ? item.movement_pattern.trim()
          : 'Horizontal Push',
      form_cue:
        typeof item.form_cue === 'string' && item.form_cue.trim()
          ? item.form_cue.trim()
          : 'Control eccentric and drive cleanly through full range.',
      sort_order: i,
      target_sets,
      short_target_sets,
      include_in_short: item.include_in_short !== false,
      rep_min,
      rep_max,
      weight_step_kg: Math.max(0.25, Number(item.weight_step_kg) || 2.5),
      rest_seconds: Math.max(0, Math.round(Number(item.rest_seconds) || 120)),
      is_active: item.is_active !== false,
      notes: typeof item.notes === 'string' ? item.notes : null,
    });
  }

  if (exercises.length === 0) {
    return { ok: false, error: `No valid exercises found in "${name}".` };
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
      if (item && typeof item === 'object') {
        rawSplits.push(item as Record<string, unknown>);
      }
    }
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.splits)) {
      for (const item of obj.splits) {
        if (item && typeof item === 'object') {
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
