import { jsonNoStore, requireAuthUser } from '@/lib/apiHelpers';
import { getMondayWeekStartIso } from '@/lib/friends';
import { createAdminClient } from '@/lib/supabase/admin';
import type { FriendChallenge, FriendChallengeMetric } from '@/types/database';

const VALID_METRICS = new Set<FriendChallengeMetric>([
  'sessions',
  'cardio_minutes',
  'prs',
]);

export async function POST(request: Request) {
  try {
    const auth = await requireAuthUser('Please sign in to start a challenge.');
    if (!auth.ok) return auth.response;
    const { user, supabase } = auth;
    const db = createAdminClient() ?? supabase;

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonNoStore({ error: 'Invalid request body.' }, { status: 400 });
    }

    const obj = body as Record<string, unknown>;
    const opponentId = typeof obj.opponentId === 'string' ? obj.opponentId.trim() : '';
    const metric = typeof obj.metric === 'string' ? (obj.metric.trim() as FriendChallengeMetric) : null;

    if (!opponentId || !metric || !VALID_METRICS.has(metric)) {
      return jsonNoStore({ error: 'Valid opponentId and metric are required.' }, { status: 400 });
    }
    if (opponentId === user.id) {
      return jsonNoStore({ error: 'Pick a friend to challenge.' }, { status: 400 });
    }

    // Verify accepted friendship
    const { data: friendship } = await db
      .from('friendships')
      .select('id')
      .eq('status', 'accepted')
      .or(
        `and(requester_id.eq.${user.id},addressee_id.eq.${opponentId}),and(requester_id.eq.${opponentId},addressee_id.eq.${user.id})`
      )
      .limit(1);

    if (!friendship || friendship.length === 0) {
      return jsonNoStore({ error: 'You can only challenge accepted friends.' }, { status: 403 });
    }

    const weekStartIso = getMondayWeekStartIso(new Date());

    const { data: inserted, error } = await db
      .from('friend_challenges')
      .insert({
        creator_id: user.id,
        opponent_id: opponentId,
        metric,
        week_start_iso: weekStartIso,
        status: 'active',
      })
      .select('*')
      .single<FriendChallenge>();

    if (error) {
      if (error.code === '23505') {
        return jsonNoStore(
          { error: 'That weekly challenge is already active with this friend.' },
          { status: 409 }
        );
      }
      console.error('[api/friends/challenges POST]', error.message);
      return jsonNoStore({ error: 'Failed to create weekly challenge.' }, { status: 500 });
    }

    return jsonNoStore({ ok: true, challenge: inserted }, { status: 201 });
  } catch (err) {
    console.error('[api/friends/challenges POST]', err);
    return jsonNoStore({ error: 'Failed to create weekly challenge.' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireAuthUser('Please sign in to manage challenges.');
    if (!auth.ok) return auth.response;
    const { user, supabase } = auth;
    const db = createAdminClient() ?? supabase;

    const body: unknown = await request.json().catch(() => null);
    const challengeId =
      body && typeof body === 'object' && !Array.isArray(body) && typeof (body as Record<string, unknown>).challengeId === 'string'
        ? ((body as Record<string, unknown>).challengeId as string).trim()
        : '';

    if (!challengeId) {
      return jsonNoStore({ error: 'challengeId is required.' }, { status: 400 });
    }

    const { data: row } = await db
      .from('friend_challenges')
      .select('id, creator_id, opponent_id')
      .eq('id', challengeId)
      .maybeSingle<Pick<FriendChallenge, 'id' | 'creator_id' | 'opponent_id'>>();

    if (!row || (row.creator_id !== user.id && row.opponent_id !== user.id)) {
      return jsonNoStore({ error: 'Challenge not found.' }, { status: 404 });
    }

    const { error } = await db.from('friend_challenges').delete().eq('id', row.id);
    if (error) return jsonNoStore({ error: 'Failed to leave challenge.' }, { status: 500 });

    return jsonNoStore({ ok: true }, { status: 200 });
  } catch (err) {
    console.error('[api/friends/challenges DELETE]', err);
    return jsonNoStore({ error: 'Failed to leave challenge.' }, { status: 500 });
  }
}
