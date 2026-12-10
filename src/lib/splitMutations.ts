import type { SupabaseClient } from '@supabase/supabase-js';
import type { PortableSplitPayload } from '@/lib/splitShare';
import { getPostureTemplate } from '@/lib/posturePatterns';
import type {
  AccentColor,
  CardioModality,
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
  cardio_enabled?: boolean;
  cardio_modality?: CardioModality;
  cardio_duration_minutes?: number;
  cardio_incline?: number | null;
  cardio_speed?: number | null;
  cardio_resistance?: number | null;
  cardio_include_in_short?: boolean;
  cardio_notes?: string | null;
  exercises: SplitExerciseDraft[];
  removedExerciseRowIds: string[];
}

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
  const inferred = getPostureTemplate(input);

  const { data, error } = await supabase
    .from('exercises')
    .insert({
      slug,
      name: input.name.trim(),
      primary_muscle: input.primary_muscle,
      secondary_muscles: [],
      equipment: input.equipment,
      movement_pattern: input.movement_pattern,
      form_cue:
        input.form_cue.trim() ||
        'Control the eccentric and drive cleanly through full range.',
      posture_pattern: input.referencePattern ?? inferred.posture_pattern,
      posture_frames: input.referenceFrames ?? inferred.posture_frames,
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
    cardio_enabled: Boolean(input.cardio_enabled),
    cardio_modality: input.cardio_modality ?? 'treadmill',
    cardio_duration_minutes: Math.max(
      1,
      Math.min(240, Math.round(input.cardio_duration_minutes ?? 15))
    ),
    cardio_incline: input.cardio_incline ?? 10.0,
    cardio_speed: input.cardio_speed ?? 5.0,
    cardio_resistance: input.cardio_resistance ?? 5,
    cardio_include_in_short: Boolean(input.cardio_include_in_short),
    cardio_notes: input.cardio_notes?.trim() || null,
    is_active: true,
  };

  const existingDrafts = input.exercises.filter((ex) => Boolean(ex.id));
  const newDrafts = input.exercises.filter((ex) => !ex.id);

  if (input.splitId) {
    const splitId = input.splitId;
    const splitUpdatePromise = supabase
      .from('splits')
      .update(splitPayload)
      .eq('id', splitId)
      .eq('user_id', userId)
      .select('*')
      .single<Split>();

    const deletePromise =
      input.removedExerciseRowIds.length > 0
        ? supabase
            .from('split_exercises')
            .delete()
            .in('id', input.removedExerciseRowIds)
            .eq('user_id', userId)
        : Promise.resolve({ error: null });

    const upsertExistingPromise =
      existingDrafts.length > 0
        ? supabase
            .from('split_exercises')
            .upsert(
              existingDrafts.map((row) => ({
                id: row.id!,
                user_id: userId,
                split_id: splitId,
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
              })),
              { onConflict: 'id' }
            )
            .select('*')
        : Promise.resolve({ data: [] as SplitExercise[], error: null });

    const insertPromise =
      newDrafts.length > 0
        ? supabase
            .from('split_exercises')
            .insert(
              newDrafts.map((row) => ({
                user_id: userId,
                split_id: splitId,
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
            )
            .select('*')
        : Promise.resolve({ data: [] as SplitExercise[], error: null });

    const [splitRes, delRes, insertRes, updateRes] = await Promise.all([
      splitUpdatePromise,
      deletePromise,
      insertPromise,
      upsertExistingPromise,
    ]);

    if (splitRes.error || !splitRes.data) {
      throw new Error(splitRes.error?.message || 'Failed to update split.');
    }
    if (delRes.error) {
      throw new Error(delRes.error.message);
    }
    if (insertRes.error) {
      throw new Error(insertRes.error.message);
    }
    if (updateRes.error) {
      throw new Error(updateRes.error.message);
    }

    const updatedRows = (updateRes.data as SplitExercise[] | null) ?? [];
    const insertedRows = (insertRes.data as SplitExercise[] | null) ?? [];
    const finalRows = [...updatedRows, ...insertedRows].sort(
      (a, b) => a.sort_order - b.sort_order
    );

    return {
      split: splitRes.data,
      splitExercises: finalRows,
    };
  }

  const { data: savedSplit, error: createErr } = await supabase
    .from('splits')
    .insert(splitPayload)
    .select('*')
    .single<Split>();

  if (createErr || !savedSplit) {
    throw new Error(createErr?.message || 'Failed to create split.');
  }

  let insertedRows: SplitExercise[] = [];
  if (newDrafts.length > 0) {
    const { data: insData, error: insErr } = await supabase
      .from('split_exercises')
      .insert(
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
      )
      .select('*');

    if (insErr) {
      throw new Error(insErr.message);
    }
    insertedRows = ((insData as SplitExercise[] | null) ?? []).sort(
      (a, b) => a.sort_order - b.sort_order
    );
  }

  return {
    split: savedSplit,
    splitExercises: insertedRows,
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
  const bySlug = new Map(availableExercises.map((e) => [e.slug.trim().toLowerCase(), e]));
  const byName = new Map(availableExercises.map((e) => [e.name.trim().toLowerCase(), e]));
  const createdCustomExercises: Exercise[] = [];

  // Batch-insert any unmatched custom exercises in a single query instead of N+1 sequential inserts
  const pendingCustomRows: Array<Record<string, unknown>> = [];
  const queuedCustomNames = new Set<string>();
  const tsBase = Date.now().toString(36);

  for (let i = 0; i < payload.exercises.length; i++) {
    const item = payload.exercises[i];
    const cleanSlug = item.exercise_slug.trim().toLowerCase();
    const cleanName = item.exercise_name.trim().toLowerCase();
    if (bySlug.has(cleanSlug) || byName.has(cleanName) || queuedCustomNames.has(cleanName)) {
      continue;
    }
    queuedCustomNames.add(cleanName);
    const baseSlug = item.exercise_name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const inferred = getPostureTemplate({
      name: item.exercise_name,
      primary_muscle: item.primary_muscle,
      equipment: item.equipment,
      movement_pattern: item.movement_pattern,
    });
    pendingCustomRows.push({
      slug: `custom-${baseSlug || 'exercise'}-${tsBase}-${i}`,
      name: item.exercise_name.trim(),
      primary_muscle: item.primary_muscle,
      secondary_muscles: [],
      equipment: item.equipment,
      movement_pattern: item.movement_pattern,
      form_cue:
        item.form_cue.trim() ||
        'Control the eccentric and drive cleanly through full range.',
      posture_pattern: inferred.posture_pattern,
      posture_frames: inferred.posture_frames,
      is_custom: true,
      user_id: userId,
    });
  }

  if (pendingCustomRows.length > 0) {
    const { data: insertedCustom, error: customErr } = await supabase
      .from('exercises')
      .insert(pendingCustomRows)
      .select('*');
    if (customErr) {
      throw new Error(customErr.message);
    }
    for (const created of (insertedCustom as Exercise[] | null) ?? []) {
      createdCustomExercises.push(created);
      bySlug.set(created.slug.trim().toLowerCase(), created);
      byName.set(created.name.trim().toLowerCase(), created);
    }
  }

  const drafts: SplitExerciseDraft[] = [];
  for (let i = 0; i < payload.exercises.length; i++) {
    const item = payload.exercises[i];
    const cleanSlug = item.exercise_slug.trim().toLowerCase();
    const cleanName = item.exercise_name.trim().toLowerCase();
    const matched = bySlug.get(cleanSlug) ?? byName.get(cleanName);
    if (!matched) continue;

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
    cardio_enabled: payload.cardio?.enabled ?? false,
    cardio_modality: payload.cardio?.modality ?? 'treadmill',
    cardio_duration_minutes: payload.cardio?.duration_minutes ?? 15,
    cardio_incline: payload.cardio?.incline ?? 10.0,
    cardio_speed: payload.cardio?.speed ?? 5.0,
    cardio_resistance: payload.cardio?.resistance ?? 5,
    cardio_include_in_short: payload.cardio?.include_in_short ?? false,
    cardio_notes: payload.cardio?.notes ?? null,
    exercises: drafts,
    removedExerciseRowIds: [],
  });

  return { split, splitExercises, createdCustomExercises };
}
