import { jsonNoStore, requireAuthUser } from '@/lib/apiHelpers';
import { createAdminClient } from '@/lib/supabase/admin';
import type { FriendReaction, FriendReactionEmoji, FriendSettings } from '@/types/database';

const VALID_TARGET_TYPES = new Set(['pr_event', 'workout_log', 'challenge', 'nutrition_log']);
const VALID_EMOJIS = new Set<FriendReactionEmoji>(['fire', 'muscle', 'bolt']);

export async function POST(request: Request) {
  try {
    const auth = await requireAuthUser('Please sign in to react.');
    if (!auth.ok) return auth.response;
    const { user, supabase } = auth;
    const db = createAdminClient() ?? supabase;

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonNoStore({ error: 'Invalid request body.' }, { status: 400 });
    }
    const obj = body as Record<string, unknown>;
    const recipientId = typeof obj.recipientId === 'string' ? obj.recipientId.trim() : '';
    const targetType = typeof obj.targetType === 'string' ? obj.targetType.trim() : '';
    const targetId = typeof obj.targetId === 'string' ? obj.targetId.trim() : '';
    const emoji = typeof obj.emoji === 'string' ? (obj.emoji.trim() as FriendReactionEmoji) : null;

    if (
      !recipientId ||
      !VALID_TARGET_TYPES.has(targetType) ||
      !targetId ||
      !emoji ||
      !VALID_EMOJIS.has(emoji)
    ) {
      return jsonNoStore({ error: 'Invalid reaction payload.' }, { status: 400 });
    }

    if (recipientId !== user.id) {
      // Verify accepted friendship & recipient allows reactions
      const [friendshipRes, recipientSettingsRes] = await Promise.all([
        db
          .from('friendships')
          .select('id')
          .eq('status', 'accepted')
          .or(
            `and(requester_id.eq.${user.id},addressee_id.eq.${recipientId}),and(requester_id.eq.${recipientId},addressee_id.eq.${user.id})`
          )
          .limit(1),
        db
          .from('friend_settings')
          .select('allow_reactions')
          .eq('user_id', recipientId)
          .maybeSingle<Pick<FriendSettings, 'allow_reactions'>>(),
      ]);

      if (!friendshipRes.data || friendshipRes.data.length === 0) {
        return jsonNoStore({ error: 'You can only react to accepted friends.' }, { status: 403 });
      }
      if (recipientSettingsRes.data && recipientSettingsRes.data.allow_reactions === false) {
        return jsonNoStore({ error: 'This friend has reactions turned off.' }, { status: 403 });
      }
    }

    const { data: existing } = await db
      .from('friend_reactions')
      .select('id, emoji')
      .eq('sender_id', user.id)
      .eq('target_type', targetType)
      .eq('target_id', targetId)
      .maybeSingle<Pick<FriendReaction, 'id' | 'emoji'>>();

    if (existing) {
      if (existing.emoji === emoji) {
        await db.from('friend_reactions').delete().eq('id', existing.id);
        return jsonNoStore({ ok: true, activeEmoji: null }, { status: 200 });
      }
      await db
        .from('friend_reactions')
        .update({ emoji })
        .eq('id', existing.id);
      return jsonNoStore({ ok: true, activeEmoji: emoji }, { status: 200 });
    }

    const { error } = await db.from('friend_reactions').insert({
      sender_id: user.id,
      recipient_id: recipientId,
      target_type: targetType,
      target_id: targetId,
      emoji,
    });

    if (error) {
      console.error('[api/friends/reactions POST]', error.message);
      return jsonNoStore({ error: 'Failed to save reaction.' }, { status: 500 });
    }

    return jsonNoStore({ ok: true, activeEmoji: emoji }, { status: 201 });
  } catch (err) {
    console.error('[api/friends/reactions POST]', err);
    return jsonNoStore({ error: 'Failed to save reaction.' }, { status: 500 });
  }
}
