import { jsonNoStore, requireAuthUser } from '@/lib/apiHelpers';
import { normalizeExerciseKey } from '@/lib/friends';
import { getTodayIsoDate } from '@/lib/schedule';
import { createAdminClient } from '@/lib/supabase/admin';
import type {
  Exercise,
  FriendSettings,
  Profile,
  Split,
  SplitExercise,
} from '@/types/database';

export async function POST(request: Request) {
  try {
    const auth = await requireAuthUser('Please sign in to copy a split.');
    if (!auth.ok) return auth.response;
    const { user, supabase } = auth;
    const db = createAdminClient() ?? supabase;

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonNoStore({ error: 'Invalid request body.' }, { status: 400 });
    }
    const obj = body as Record<string, unknown>;
    const friendId = typeof obj.friendId === 'string' ? obj.friendId.trim() : '';
    const splitId = typeof obj.splitId === 'string' ? obj.splitId.trim() : '';

    if (!friendId || !splitId || friendId === user.id) {
      return jsonNoStore({ error: 'Valid friendId and splitId are required.' }, { status: 400 });
    }

    // 1. Verify accepted friendship & friend's show_splits setting
    const [friendshipRes, friendSettingsRes, friendProfileRes] = await Promise.all([
      db
        .from('friendships')
        .select('id')
        .eq('status', 'accepted')
        .or(
          `and(requester_id.eq.${user.id},addressee_id.eq.${friendId}),and(requester_id.eq.${friendId},addressee_id.eq.${user.id})`
        )
        .limit(1),
      db
        .from('friend_settings')
        .select('show_splits')
        .eq('user_id', friendId)
        .maybeSingle<Pick<FriendSettings, 'show_splits'>>(),
      db
        .from('profiles')
        .select('username')
        .eq('id', friendId)
        .maybeSingle<Pick<Profile, 'username'>>(),
    ]);

    if (!friendshipRes.data || friendshipRes.data.length === 0) {
      return jsonNoStore({ error: 'Accepted friend not found.' }, { status: 403 });
    }
    if (friendSettingsRes.data && friendSettingsRes.data.show_splits === false) {
      return jsonNoStore(
        { error: 'This friend has split sharing turned off.' },
        { status: 403 }
      );
    }

    // 2. Fetch friend's source split and active split_exercises
    const [sourceSplitRes, sourceRowsRes, mySplitsRes] = await Promise.all([
      db
        .from('splits')
        .select('*')
        .eq('id', splitId)
        .eq('user_id', friendId)
        .eq('is_active', true)
        .maybeSingle<Split>(),
      db
        .from('split_exercises')
        .select('*')
        .eq('split_id', splitId)
        .eq('user_id', friendId)
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
      supabase
        .from('splits')
        .select('name, sort_order')
        .eq('user_id', user.id),
    ]);

    const sourceSplit = sourceSplitRes.data;
    if (!sourceSplit) {
      return jsonNoStore({ error: 'Split not found or no longer active.' }, { status: 404 });
    }

    const sourceRows = (sourceRowsRes.data as SplitExercise[] | null) ?? [];
    const existingMySplits =
      (mySplitsRes.data as Array<{ name: string; sort_order: number }> | null) ?? [];

    // 3. Resolve exercises safely (reuse global catalog or matching own exercise; clone friend's custom exercises)
    const sourceExerciseIds = Array.from(new Set(sourceRows.map((r) => r.exercise_id)));
    const sourceExMap = new Map<string, Exercise>();
    if (sourceExerciseIds.length > 0) {
      const { data: sourceExRows } = await db
        .from('exercises')
        .select('*')
        .in('id', sourceExerciseIds);
      for (const ex of (sourceExRows as Exercise[] | null) ?? []) {
        sourceExMap.set(ex.id, ex);
      }
    }

    // Load user's accessible exercises (global + own) to avoid duplicate custom exercises
    const { data: myAccessibleExRows } = await supabase
      .from('exercises')
      .select('id, user_id, name');
    const myExByKey = new Map<string, string>();
    for (const ex of (myAccessibleExRows as Array<Pick<Exercise, 'id' | 'user_id' | 'name'>> | null) ?? []) {
      const k = normalizeExerciseKey(ex.name);
      if (k && !myExByKey.has(k)) {
        myExByKey.set(k, ex.id);
      }
    }

    const resolvedExerciseIdBySourceId = new Map<string, string>();
    const createdCustomExercises: Exercise[] = [];

    for (const srcId of sourceExerciseIds) {
      const srcEx = sourceExMap.get(srcId);
      if (!srcEx) continue;

      if (srcEx.user_id === null) {
        // Global catalog exercise: safe to reference directly
        resolvedExerciseIdBySourceId.set(srcId, srcEx.id);
        continue;
      }

      const key = normalizeExerciseKey(srcEx.name);
      const existingMatch = key ? myExByKey.get(key) : undefined;
      if (existingMatch) {
        resolvedExerciseIdBySourceId.set(srcId, existingMatch);
        continue;
      }

      // Clone custom exercise into current user's library via user-scoped supabase client
      const slugBase = (srcEx.slug || key || 'custom-exercise')
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 42);
      const uniqueSlug = `${slugBase}-${user.id.slice(0, 6)}-${Date.now().toString(36)}`;
      const { data: createdEx, error: createExErr } = await supabase
        .from('exercises')
        .insert({
          user_id: user.id,
          slug: uniqueSlug,
          name: srcEx.name,
          primary_muscle: srcEx.primary_muscle,
          secondary_muscles: srcEx.secondary_muscles ?? [],
          equipment: srcEx.equipment,
          movement_pattern: srcEx.movement_pattern,
          form_cue: srcEx.form_cue ?? '',
          posture_pattern: srcEx.posture_pattern ?? 'generic',
          posture_frames: srcEx.posture_frames ?? null,
          is_custom: true,
        })
        .select('*')
        .single<Exercise>();

      if (createExErr || !createdEx) {
        console.error('[api/friends/splits/clone] custom exercise clone error:', createExErr?.message);
        continue;
      }

      createdCustomExercises.push(createdEx);
      resolvedExerciseIdBySourceId.set(srcId, createdEx.id);
      if (key) myExByKey.set(key, createdEx.id);
    }

    // 4. Deduplicate split name if user already has a split with the same name
    const existingNameSet = new Set(
      existingMySplits.map((s) => s.name.trim().toLowerCase())
    );
    const friendHandle = friendProfileRes.data?.username ?? 'friend';
    let clonedName = sourceSplit.name.trim();
    if (existingNameSet.has(clonedName.toLowerCase())) {
      const candidate = `${clonedName} (@${friendHandle})`.slice(0, 60);
      clonedName = existingNameSet.has(candidate.toLowerCase())
        ? `${clonedName} (Copy)`.slice(0, 60)
        : candidate;
    }

    const maxSort = existingMySplits.reduce(
      (max, s) => Math.max(max, Number(s.sort_order) || 0),
      -1
    );

    const { data: newSplit, error: splitInsertErr } = await supabase
      .from('splits')
      .insert({
        user_id: user.id,
        name: clonedName,
        accent_color: sourceSplit.accent_color,
        recurrence_type: sourceSplit.recurrence_type,
        weekdays: sourceSplit.weekdays ?? [],
        interval_value: sourceSplit.interval_value ?? 1,
        anchor_date: getTodayIsoDate(),
        short_enabled: Boolean(sourceSplit.short_enabled),
        is_active: true,
        sort_order: maxSort + 1,
        cardio_enabled: Boolean(sourceSplit.cardio_enabled),
        cardio_modality: sourceSplit.cardio_modality ?? 'treadmill',
        cardio_duration_minutes: sourceSplit.cardio_duration_minutes ?? 15,
        cardio_incline: sourceSplit.cardio_incline ?? null,
        cardio_speed: sourceSplit.cardio_speed ?? null,
        cardio_resistance: sourceSplit.cardio_resistance ?? null,
        cardio_notes: sourceSplit.cardio_notes ?? null,
        cardio_include_in_short: Boolean(sourceSplit.cardio_include_in_short),
      })
      .select('*')
      .single<Split>();

    if (splitInsertErr || !newSplit) {
      console.error('[api/friends/splits/clone] split insert error:', splitInsertErr?.message);
      return jsonNoStore({ error: 'Failed to copy split.' }, { status: 500 });
    }

    // 5. Insert split_exercises for all resolved exercises
    const rowsToInsert = sourceRows
      .map((se, idx) => {
        const mappedExId = resolvedExerciseIdBySourceId.get(se.exercise_id);
        if (!mappedExId) return null;
        return {
          split_id: newSplit.id,
          user_id: user.id,
          exercise_id: mappedExId,
          sort_order: idx,
          target_sets: se.target_sets,
          short_target_sets: se.short_target_sets ?? null,
          include_in_short: se.include_in_short !== false,
          rep_min: se.rep_min,
          rep_max: se.rep_max,
          weight_step_kg: se.weight_step_kg,
          rest_seconds: se.rest_seconds,
          notes: se.notes ?? null,
          is_active: true,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    let insertedSplitExercises: SplitExercise[] = [];
    if (rowsToInsert.length > 0) {
      const { data: seData, error: seErr } = await supabase
        .from('split_exercises')
        .insert(rowsToInsert)
        .select('*');
      if (seErr) {
        console.error('[api/friends/splits/clone] split_exercises insert error:', seErr.message);
        // Roll back orphaned split on failure
        await supabase.from('splits').delete().eq('id', newSplit.id).eq('user_id', user.id);
        return jsonNoStore({ error: 'Failed to copy split exercises.' }, { status: 500 });
      }
      insertedSplitExercises = (seData as SplitExercise[] | null) ?? [];
    }

    return jsonNoStore(
      {
        ok: true,
        split: newSplit,
        splitExercises: insertedSplitExercises,
        createdCustomExercises,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[api/friends/splits/clone POST]', err);
    return jsonNoStore({ error: 'Failed to copy split.' }, { status: 500 });
  }
}
