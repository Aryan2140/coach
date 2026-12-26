import { jsonNoStore, requireAuthUser } from '@/lib/apiHelpers';
import type { FriendSharedSplitSummary } from '@/lib/friends';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Exercise, FriendSettings, Split, SplitExercise } from '@/types/database';

export async function GET(request: Request) {
  try {
    const auth = await requireAuthUser('Please sign in to view friend splits.');
    if (!auth.ok) return auth.response;
    const { user, supabase } = auth;
    const db = createAdminClient() ?? supabase;

    const { searchParams } = new URL(request.url);
    const friendId = (searchParams.get('friendId') ?? '').trim();
    if (!friendId || friendId === user.id) {
      return jsonNoStore({ error: 'Valid friendId is required.' }, { status: 400 });
    }

    // Verify accepted friendship + friend's show_splits setting
    const [friendshipRes, friendSettingsRes] = await Promise.all([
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
    ]);

    if (!friendshipRes.data || friendshipRes.data.length === 0) {
      return jsonNoStore({ error: 'Accepted friend not found.' }, { status: 403 });
    }

    if (friendSettingsRes.data && friendSettingsRes.data.show_splits === false) {
      return jsonNoStore({ allowed: false, splits: [] }, { status: 200 });
    }

    const [splitsRes, splitExRes] = await Promise.all([
      db
        .from('splits')
        .select('*')
        .eq('user_id', friendId)
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
      db
        .from('split_exercises')
        .select('*')
        .eq('user_id', friendId)
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
    ]);

    if (splitsRes.error || splitExRes.error) {
      console.error(
        '[api/friends/splits GET]',
        splitsRes.error?.message ?? splitExRes.error?.message
      );
      return jsonNoStore({ error: 'Failed to load friend splits.' }, { status: 500 });
    }

    const friendSplits = (splitsRes.data as Split[] | null) ?? [];
    const friendSplitExercises = (splitExRes.data as SplitExercise[] | null) ?? [];

    const exerciseIds = Array.from(
      new Set(friendSplitExercises.map((se) => se.exercise_id))
    );

    const exMap = new Map<string, Pick<Exercise, 'id' | 'name' | 'primary_muscle'>>();
    if (exerciseIds.length > 0) {
      const { data: exRows } = await db
        .from('exercises')
        .select('id, name, primary_muscle')
        .in('id', exerciseIds);
      for (const ex of (exRows as Array<Pick<Exercise, 'id' | 'name' | 'primary_muscle'>> | null) ?? []) {
        exMap.set(ex.id, ex);
      }
    }

    const summaries: FriendSharedSplitSummary[] = friendSplits.map((sp) => {
      const rows = friendSplitExercises
        .filter((se) => se.split_id === sp.id)
        .sort((a, b) => a.sort_order - b.sort_order);

      return {
        id: sp.id,
        name: sp.name,
        accentColor: sp.accent_color,
        recurrenceType: sp.recurrence_type,
        weekdays: Array.isArray(sp.weekdays) ? sp.weekdays : [],
        intervalValue: sp.interval_value ?? 1,
        shortEnabled: Boolean(sp.short_enabled),
        exerciseCount: rows.length,
        exercises: rows.map((se) => {
          const ex = exMap.get(se.exercise_id);
          return {
            exerciseName: ex?.name ?? 'Exercise',
            primaryMuscle: ex?.primary_muscle ?? 'Full Body',
            targetSets: se.target_sets,
            repMin: se.rep_min,
            repMax: se.rep_max,
          };
        }),
      };
    });

    return jsonNoStore({ allowed: true, splits: summaries }, { status: 200 });
  } catch (err) {
    console.error('[api/friends/splits GET]', err);
    return jsonNoStore({ error: 'Failed to load friend splits.' }, { status: 500 });
  }
}
