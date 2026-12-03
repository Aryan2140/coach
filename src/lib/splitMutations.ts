import type { SupabaseClient } from '@supabase/supabase-js';
import type { PortableSplitPayload } from '@/lib/splitShare';
import type {
  AccentColor,
  Exercise,
  PostureFrames,
  RecurrenceType,
  Split,
  SplitExercise,
} from '@/types/database';

export interface SplitExerciseDraft {
  /** Present if persisted in DB; undefined if newly added in builder */
  id?: string;
  exercise_id: string;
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

export interface SaveSplitInput {
  splitId?: string;
  name: string;
  accent_color: AccentColor;
  recurrence_type: RecurrenceType;
  weekdays: number[];
  interval_value: number;
  anchor_date: string;
  short_enabled: boolean;
  exercises: SplitExerciseDraft[];
  removedExerciseRowIds: string[];
}

const DEFAULT_CUSTOM_FRAMES: PostureFrames = {
  floor: [[16, 104, 104, 104]],
  start: {
    joints: {
      head: [60, 24],
      shoulder: [60, 36],
      hip: [60, 66],
      knee: [60, 86],
      ankle: [60, 104],
      elbow: [58, 54],
      wrist: [56, 70],
    },
  },
  end: {
    joints: {
      head: [60, 24],
      shoulder: [60, 36],
      hip: [60, 66],
      knee: [60, 86],
      ankle: [60, 104],
      elbow: [56, 54],
      wrist: [44, 38],
    },
  },
};

export async function createCustomExercise(
  supabase: SupabaseClient,
  userId: string,
  input: {
    name: string;
    primary_muscle: string;
    equipment: string;
    movement_pattern: string;
    form_cue: string;
    referenceFrames?: PostureFrames;
    referencePattern?: string;
  }
): Promise<Exercise> {
  const baseSlug = input.name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const slug = `custom-${baseSlug || 'exercise'}-${Date.now().toString(36)}`;

  const { data, error } = await supabase
    .from('exercises')
    .insert({
      slug,
      name: input.name.trim(),
      primary_muscle: input.primary_muscle,
      secondary_muscles: [],
      equipment: input.equipment,
      movement_pattern: input.movement_pattern,
      form_cue: input.form_cue.trim() || 'Control the eccentric and drive cleanly through full range.',
      posture_pattern: input.referencePattern ?? 'bicep_curl',
      posture_frames: input.referenceFrames ?? DEFAULT_CUSTOM_FRAMES,
      is_custom: true,
      user_id: userId,
    })
    .select('*')
    .single<Exercise>();

  if (error || !data) {
    throw new Error(error?.message || 'Failed to create custom exercise.');
  }

  return data;
}

export async function saveSplitWithExercises(
  supabase: SupabaseClient,
  userId: string,
  input: SaveSplitInput
): Promise<{ split: Split; splitExercises: SplitExercise[] }> {
  const splitPayload = {
    user_id: userId,
    name: input.name.trim(),
    accent_color: input.accent_color,
    recurrence_type: input.recurrence_type,
    weekdays: input.recurrence_type === 'weekdays' ? input.weekdays : [],
    interval_value: Math.max(1, Math.round(input.interval_value || 1)),
    anchor_date: input.anchor_date,
    short_enabled: input.short_enabled,
    is_active: true,
  };

  let savedSplit: Split;
  if (input.splitId) {
    const { data, error } = await supabase
      .from('splits')
      .update(splitPayload)
      .eq('id', input.splitId)
      .eq('user_id', userId)
      .select('*')
      .single<Split>();

    if (error || !data) {
      throw new Error(error?.message || 'Failed to update split.');
    }
    savedSplit = data;
  } else {
    const { data, error } = await supabase
      .from('splits')
      .insert(splitPayload)
      .select('*')
      .single<Split>();

    if (error || !data) {
      throw new Error(error?.message || 'Failed to create split.');
    }
    savedSplit = data;
  }

  if (input.removedExerciseRowIds.length > 0) {
    const { error: delErr } = await supabase
      .from('split_exercises')
      .delete()
      .in('id', input.removedExerciseRowIds)
      .eq('user_id', userId);

    if (delErr) {
      throw new Error(delErr.message);
    }
  }

  const existingDrafts = input.exercises.filter((ex) => Boolean(ex.id));
  const newDrafts = input.exercises.filter((ex) => !ex.id);

  // Update existing rows in place so historical set_logs.split_exercise_id links stay intact
  for (const row of existingDrafts) {
    const { error: updErr } = await supabase
      .from('split_exercises')
      .update({
        sort_order: row.sort_order,
        target_sets: row.target_sets,
        short_target_sets: row.short_target_sets,
        include_in_short: row.include_in_short,
        rep_min: row.rep_min,
        rep_max: Math.max(row.rep_min, row.rep_max),
        weight_step_kg: row.weight_step_kg,
        rest_seconds: row.rest_seconds,
        is_active: row.is_active,
        notes: row.notes,
      })
      .eq('id', row.id!)
      .eq('user_id', userId);

    if (updErr) {
      throw new Error(updErr.message);
    }
  }

  if (newDrafts.length > 0) {
    const { error: insErr } = await supabase.from('split_exercises').insert(
      newDrafts.map((row) => ({
        user_id: userId,
        split_id: savedSplit.id,
        exercise_id: row.exercise_id,
        sort_order: row.sort_order,
        target_sets: row.target_sets,
        short_target_sets: row.short_target_sets,
        include_in_short: row.include_in_short,
        rep_min: row.rep_min,
        rep_max: Math.max(row.rep_min, row.rep_max),
        weight_step_kg: row.weight_step_kg,
        rest_seconds: row.rest_seconds,
        is_active: row.is_active,
        notes: row.notes,
      }))
    );

    if (insErr) {
      throw new Error(insErr.message);
    }
  }

  const { data: finalRows, error: fetchErr } = await supabase
    .from('split_exercises')
    .select('*')
    .eq('split_id', savedSplit.id)
    .eq('user_id', userId)
    .order('sort_order', { ascending: true });

  if (fetchErr) {
    throw new Error(fetchErr.message);
  }

  return {
    split: savedSplit,
    splitExercises: (finalRows as SplitExercise[]) ?? [],
  };
}

export async function importSplitFromPayload(
  supabase: SupabaseClient,
  userId: string,
  payload: PortableSplitPayload,
  availableExercises: Exercise[]
): Promise<{
  split: Split;
  splitExercises: SplitExercise[];
  createdCustomExercises: Exercise[];
}> {
  const bySlug = new Map(availableExercises.map((e) => [e.slug, e]));
  const byName = new Map(availableExercises.map((e) => [e.name.toLowerCase(), e]));
  const createdCustomExercises: Exercise[] = [];

  const drafts: SplitExerciseDraft[] = [];
  for (let i = 0; i < payload.exercises.length; i++) {
    const item = payload.exercises[i];
    let matched =
      bySlug.get(item.exercise_slug) ?? byName.get(item.exercise_name.toLowerCase());

    if (!matched) {
      matched = await createCustomExercise(supabase, userId, {
        name: item.exercise_name,
        primary_muscle: item.primary_muscle,
        equipment: item.equipment,
        movement_pattern: item.movement_pattern,
        form_cue: item.form_cue,
      });
      createdCustomExercises.push(matched);
      bySlug.set(matched.slug, matched);
      byName.set(matched.name.toLowerCase(), matched);
    }

    drafts.push({
      exercise_id: matched.id,
      sort_order: i,
      target_sets: item.target_sets,
      short_target_sets: item.short_target_sets,
      include_in_short: item.include_in_short,
      rep_min: item.rep_min,
      rep_max: item.rep_max,
      weight_step_kg: item.weight_step_kg,
      rest_seconds: item.rest_seconds,
      is_active: item.is_active,
      notes: item.notes,
    });
  }

  const { split, splitExercises } = await saveSplitWithExercises(supabase, userId, {
    name: payload.name,
    accent_color: payload.accent_color,
    recurrence_type: payload.recurrence_type,
    weekdays: payload.weekdays,
    interval_value: payload.interval_value,
    anchor_date: payload.anchor_date,
    short_enabled: payload.short_enabled,
    exercises: drafts,
    removedExerciseRowIds: [],
  });

  return { split, splitExercises, createdCustomExercises };
}
