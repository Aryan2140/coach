import { jsonNoStore, requireAuthUser } from '@/lib/apiHelpers';
import { createAdminClient } from '@/lib/supabase/admin';
import type { FriendSettings, Friendship, Profile } from '@/types/database';

function normalizeHandle(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthUser('Please sign in to add friends.');
    if (!auth.ok) return auth.response;
    const { user, supabase } = auth;
    const db = createAdminClient() ?? supabase;

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonNoStore({ error: 'Invalid request body.' }, { status: 400 });
    }

    const handle = normalizeHandle((body as Record<string, unknown>).username);
    if (!handle || !/^[a-z0-9_.-]{3,32}$/.test(handle)) {
      return jsonNoStore(
        { error: 'Enter a valid @handle (3-32 letters, numbers, dots, or underscores).' },
        { status: 400 }
      );
    }

    const { data: targetProfile, error: lookupErr } = await db
      .from('profiles')
      .select('id, username, display_name')
      .eq('username', handle)
      .maybeSingle<Pick<Profile, 'id' | 'username' | 'display_name'>>();

    if (lookupErr) {
      console.error('[api/friends/request POST] lookup error:', lookupErr.message);
      return jsonNoStore({ error: 'Could not look up that handle.' }, { status: 500 });
    }

    if (!targetProfile) {
      return jsonNoStore(
        { error: `No account found for @${handle}.` },
        { status: 404 }
      );
    }

    if (targetProfile.id === user.id) {
      return jsonNoStore(
        { error: 'You cannot send a friend request to yourself.' },
        { status: 400 }
      );
    }

    // Respect recipient's allow_friend_requests privacy toggle
    const { data: targetSettings } = await db
      .from('friend_settings')
      .select('allow_friend_requests')
      .eq('user_id', targetProfile.id)
      .maybeSingle<Pick<FriendSettings, 'allow_friend_requests'>>();

    if (targetSettings && targetSettings.allow_friend_requests === false) {
      return jsonNoStore(
        { error: `@${handle} is not accepting friend requests right now.` },
        { status: 403 }
      );
    }

    // Check existing relationship in either direction
    const { data: existingRows } = await db
      .from('friendships')
      .select('*')
      .or(
        `and(requester_id.eq.${user.id},addressee_id.eq.${targetProfile.id}),and(requester_id.eq.${targetProfile.id},addressee_id.eq.${user.id})`
      )
      .limit(1);

    const existing = ((existingRows as Friendship[] | null) ?? [])[0];
    if (existing) {
      if (existing.status === 'accepted') {
        return jsonNoStore(
          { error: `You are already friends with @${handle}.` },
          { status: 409 }
        );
      }
      if (existing.status === 'blocked') {
        return jsonNoStore(
          { error: 'Unable to send a request to this user.' },
          { status: 403 }
        );
      }
      // If they already sent us a pending request, accept it automatically!
      if (existing.addressee_id === user.id && existing.status === 'pending') {
        const { error: acceptErr } = await db
          .from('friendships')
          .update({ status: 'accepted', updated_at: new Date().toISOString() })
          .eq('id', existing.id);
        if (acceptErr) {
          return jsonNoStore({ error: 'Failed to accept request.' }, { status: 500 });
        }
        return jsonNoStore(
          {
            ok: true,
            status: 'accepted',
            message: `Accepted @${targetProfile.username}'s request!`,
          },
          { status: 200 }
        );
      }
      return jsonNoStore(
        { error: `Friend request to @${handle} is already pending.` },
        { status: 409 }
      );
    }

    const { data: inserted, error: insertErr } = await db
      .from('friendships')
      .insert({
        requester_id: user.id,
        addressee_id: targetProfile.id,
        status: 'pending',
      })
      .select('id, status')
      .single();

    if (insertErr) {
      console.error('[api/friends/request POST] insert error:', insertErr.message);
      return jsonNoStore({ error: 'Failed to send friend request.' }, { status: 500 });
    }

    return jsonNoStore(
      {
        ok: true,
        friendshipId: inserted.id,
        status: 'pending',
        message: `Friend request sent to @${targetProfile.username}.`,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[api/friends/request POST]', err);
    return jsonNoStore({ error: 'Failed to send friend request.' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuthUser('Please sign in to respond to requests.');
    if (!auth.ok) return auth.response;
    const { user, supabase } = auth;
    const db = createAdminClient() ?? supabase;

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonNoStore({ error: 'Invalid request body.' }, { status: 400 });
    }
    const obj = body as Record<string, unknown>;
    const friendshipId = typeof obj.friendshipId === 'string' ? obj.friendshipId.trim() : '';
    const action = obj.action === 'accept' ? 'accept' : obj.action === 'decline' ? 'decline' : null;

    if (!friendshipId || !action) {
      return jsonNoStore({ error: 'friendshipId and action (accept|decline) are required.' }, { status: 400 });
    }

    const { data: row } = await db
      .from('friendships')
      .select('*')
      .eq('id', friendshipId)
      .maybeSingle<Friendship>();

    if (!row || row.addressee_id !== user.id || row.status !== 'pending') {
      return jsonNoStore({ error: 'Pending request not found.' }, { status: 404 });
    }

    if (action === 'decline') {
      const { error } = await db.from('friendships').delete().eq('id', row.id);
      if (error) return jsonNoStore({ error: 'Failed to decline request.' }, { status: 500 });
      return jsonNoStore({ ok: true, status: 'declined' }, { status: 200 });
    }

    const { error } = await db
      .from('friendships')
      .update({ status: 'accepted', updated_at: new Date().toISOString() })
      .eq('id', row.id);
    if (error) return jsonNoStore({ error: 'Failed to accept request.' }, { status: 500 });

    return jsonNoStore({ ok: true, status: 'accepted' }, { status: 200 });
  } catch (err) {
    console.error('[api/friends/request PATCH]', err);
    return jsonNoStore({ error: 'Failed to update friend request.' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireAuthUser('Please sign in to manage friends.');
    if (!auth.ok) return auth.response;
    const { user, supabase } = auth;
    const db = createAdminClient() ?? supabase;

    const body: unknown = await request.json().catch(() => null);
    const friendshipId =
      body && typeof body === 'object' && !Array.isArray(body) && typeof (body as Record<string, unknown>).friendshipId === 'string'
        ? ((body as Record<string, unknown>).friendshipId as string).trim()
        : '';

    if (!friendshipId) {
      return jsonNoStore({ error: 'friendshipId is required.' }, { status: 400 });
    }

    const { data: row } = await db
      .from('friendships')
      .select('id, requester_id, addressee_id')
      .eq('id', friendshipId)
      .maybeSingle<Pick<Friendship, 'id' | 'requester_id' | 'addressee_id'>>();

    if (!row || (row.requester_id !== user.id && row.addressee_id !== user.id)) {
      return jsonNoStore({ error: 'Friendship not found.' }, { status: 404 });
    }

    const { error } = await db.from('friendships').delete().eq('id', row.id);
    if (error) return jsonNoStore({ error: 'Failed to remove friend.' }, { status: 500 });

    // Clean up any per-friend mute records in either direction so stale mutes don't linger
    const { error: muteCleanErr } = await db
      .from('friend_mutes')
      .delete()
      .or(
        `and(user_id.eq.${row.requester_id},muted_user_id.eq.${row.addressee_id}),and(user_id.eq.${row.addressee_id},muted_user_id.eq.${row.requester_id})`
      );
    if (muteCleanErr) {
      console.warn('[api/friends/request DELETE] friend_mutes cleanup warning:', muteCleanErr.message);
    }

    return jsonNoStore({ ok: true }, { status: 200 });
  } catch (err) {
    console.error('[api/friends/request DELETE]', err);
    return jsonNoStore({ error: 'Failed to remove friend.' }, { status: 500 });
  }
}
