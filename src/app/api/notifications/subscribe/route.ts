import { jsonNoStore, requireAuthUser } from '@/lib/apiHelpers';
import {
  validatePushSubscriptionInput,
  validateUnsubscribeInput,
} from '@/lib/notifications';
import type { PushPlatform } from '@/types/database';

const VALID_PLATFORMS = new Set<PushPlatform>(['ios_pwa', 'android', 'desktop', 'web']);

export async function POST(request: Request) {
  try {
    const authRes = await requireAuthUser('Please sign in to register push notifications.');
    if (!authRes.ok) return authRes.response;
    const { supabase, user } = authRes;

    const body: unknown = await request.json().catch(() => null);
    const validated = validatePushSubscriptionInput(body);
    if (!validated.ok) {
      return jsonNoStore({ error: validated.error }, { status: 400 });
    }

    const obj = body as Record<string, unknown>;
    const { endpoint, p256dh, auth } = validated;

    const rawPlatform = typeof obj.platform === 'string' ? obj.platform.trim() : 'web';
    const platform: PushPlatform = VALID_PLATFORMS.has(rawPlatform as PushPlatform)
      ? (rawPlatform as PushPlatform)
      : 'web';
    const deviceLabel =
      typeof obj.deviceLabel === 'string' && obj.deviceLabel.trim()
        ? obj.deviceLabel.trim().slice(0, 80)
        : null;
    const userAgent = request.headers.get('user-agent')?.slice(0, 240) ?? null;
    const nowIso = new Date().toISOString();

    const { data, error } = await supabase
      .from('push_subscriptions')
      .upsert(
        {
          user_id: user.id,
          endpoint,
          p256dh,
          auth,
          platform,
          device_label: deviceLabel,
          user_agent: userAgent,
          is_active: true,
          last_error: null,
          updated_at: nowIso,
        },
        { onConflict: 'user_id,endpoint' }
      )
      .select('id, endpoint, platform, device_label')
      .single();

    if (error) {
      return jsonNoStore(
        { error: error.message || 'Failed to save push subscription.' },
        { status: 500 }
      );
    }

    return jsonNoStore({ ok: true, subscription: data }, { status: 200 });
  } catch (err) {
    console.error('[notifications/subscribe POST]', err);
    return jsonNoStore({ error: 'Failed to register push subscription.' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const authRes = await requireAuthUser('Please sign in to unsubscribe.');
    if (!authRes.ok) return authRes.response;
    const { supabase, user } = authRes;

    const body: unknown = await request.json().catch(() => null);
    const validated = validateUnsubscribeInput(body);
    if (!validated.ok) {
      return jsonNoStore({ error: validated.error }, { status: 400 });
    }

    const query = supabase
      .from('push_subscriptions')
      .delete()
      .eq('user_id', user.id);

    const { error } =
      validated.mode === 'single'
        ? await query.eq('endpoint', validated.endpoint)
        : await query;

    if (error) {
      return jsonNoStore(
        { error: error.message || 'Failed to remove push subscription.' },
        { status: 500 }
      );
    }

    return jsonNoStore({ ok: true }, { status: 200 });
  } catch (err) {
    console.error('[notifications/subscribe DELETE]', err);
    return jsonNoStore({ error: 'Failed to remove push subscription.' }, { status: 500 });
  }
}
