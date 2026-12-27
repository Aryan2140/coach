import { jsonNoStore, requireAuthUser } from '@/lib/apiHelpers';
import { normalizeFriendSettings } from '@/lib/friends';
import type { FriendSettings } from '@/types/database';

const ALLOWED_BOOLEAN_KEYS = [
  'allow_friend_requests',
  'show_prs',
  'show_cardio',
  'show_bodyweight',
  'show_workout_completions',
  'show_splits',
  'show_diet',
  'share_food_logs',
  'view_friend_food_logs',
  'home_friends_widget_enabled',
  'workout_pr_pills_enabled',
  'pr_beat_alerts_enabled',
  'allow_reactions',
] as const;

const VALID_MODES = new Set(['e1rm', 'progress_12w', 'strength_ratio']);

export async function GET() {
  try {
    const auth = await requireAuthUser('Please sign in to view friend settings.');
    if (!auth.ok) return auth.response;
    const { supabase, user } = auth;

    const { data, error } = await supabase
      .from('friend_settings')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle<FriendSettings>();

    if (error) {
      console.error('[api/friends/settings GET]', error.message);
      return jsonNoStore({ error: 'Failed to load friend settings.' }, { status: 500 });
    }

    return jsonNoStore(
      { settings: normalizeFriendSettings(data, user.id) },
      { status: 200 }
    );
  } catch (err) {
    console.error('[api/friends/settings GET]', err);
    return jsonNoStore({ error: 'Failed to load friend settings.' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const auth = await requireAuthUser('Please sign in to update friend settings.');
    if (!auth.ok) return auth.response;
    const { supabase, user } = auth;

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonNoStore({ error: 'Invalid request body.' }, { status: 400 });
    }

    const obj = body as Record<string, unknown>;
    const patch: Record<string, unknown> = {
      user_id: user.id,
      updated_at: new Date().toISOString(),
    };

    for (const key of ALLOWED_BOOLEAN_KEYS) {
      if (typeof obj[key] === 'boolean') {
        patch[key] = obj[key];
      }
    }
    if (
      typeof obj.default_comparison_mode === 'string' &&
      VALID_MODES.has(obj.default_comparison_mode)
    ) {
      patch.default_comparison_mode = obj.default_comparison_mode;
    }

    const { data, error } = await supabase
      .from('friend_settings')
      .upsert(patch, { onConflict: 'user_id' })
      .select('*')
      .single<FriendSettings>();

    if (error) {
      console.error('[api/friends/settings PUT]', error.message);
      return jsonNoStore({ error: 'Failed to save friend settings.' }, { status: 500 });
    }

    return jsonNoStore(
      { settings: normalizeFriendSettings(data, user.id) },
      { status: 200 }
    );
  } catch (err) {
    console.error('[api/friends/settings PUT]', err);
    return jsonNoStore({ error: 'Failed to save friend settings.' }, { status: 500 });
  }
}
