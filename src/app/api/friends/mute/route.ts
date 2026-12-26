import { jsonNoStore, requireAuthUser } from '@/lib/apiHelpers';
import { createAdminClient } from '@/lib/supabase/admin';

export async function POST(request: Request) {
  try {
    const auth = await requireAuthUser('Please sign in to mute friends.');
    if (!auth.ok) return auth.response;
    const { user, supabase } = auth;
    const db = createAdminClient() ?? supabase;

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonNoStore({ error: 'Invalid request body.' }, { status: 400 });
    }

    const obj = body as Record<string, unknown>;
    const friendId = typeof obj.friendId === 'string' ? obj.friendId.trim() : '';
    const muted = typeof obj.muted === 'boolean' ? obj.muted : null;

    if (!friendId || muted === null) {
      return jsonNoStore(
        { error: 'friendId and muted (boolean) are required.' },
        { status: 400 }
      );
    }
    if (friendId === user.id) {
      return jsonNoStore({ error: 'You cannot mute yourself.' }, { status: 400 });
    }

    // Verify accepted friendship before muting
    const { data: friendship } = await db
      .from('friendships')
      .select('id')
      .eq('status', 'accepted')
      .or(
        `and(requester_id.eq.${user.id},addressee_id.eq.${friendId}),and(requester_id.eq.${friendId},addressee_id.eq.${user.id})`
      )
      .limit(1);

    if (!friendship || friendship.length === 0) {
      return jsonNoStore({ error: 'Accepted friend not found.' }, { status: 404 });
    }

    if (muted) {
      const { error } = await supabase
        .from('friend_mutes')
        .upsert(
          { user_id: user.id, muted_user_id: friendId },
          { onConflict: 'user_id,muted_user_id', ignoreDuplicates: true }
        );
      if (error) {
        console.error('[api/friends/mute POST] upsert error:', error.message);
        return jsonNoStore({ error: 'Failed to mute friend.' }, { status: 500 });
      }
    } else {
      const { error } = await supabase
        .from('friend_mutes')
        .delete()
        .eq('user_id', user.id)
        .eq('muted_user_id', friendId);
      if (error) {
        console.error('[api/friends/mute POST] delete error:', error.message);
        return jsonNoStore({ error: 'Failed to unmute friend.' }, { status: 500 });
      }
    }

    return jsonNoStore({ ok: true, friendId, muted }, { status: 200 });
  } catch (err) {
    console.error('[api/friends/mute POST]', err);
    return jsonNoStore({ error: 'Failed to update mute state.' }, { status: 500 });
  }
}
