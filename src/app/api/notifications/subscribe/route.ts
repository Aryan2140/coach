import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import type { PushPlatform } from '@/types/database';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };
const VALID_PLATFORMS = new Set<PushPlatform>(['ios_pwa', 'android', 'desktop', 'web']);

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Please sign in to register push notifications.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json(
        { error: 'Invalid subscription payload.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const obj = body as Record<string, unknown>;
    const endpoint = typeof obj.endpoint === 'string' ? obj.endpoint.trim() : '';
    const p256dh = typeof obj.p256dh === 'string' ? obj.p256dh.trim() : '';
    const auth = typeof obj.auth === 'string' ? obj.auth.trim() : '';

    if (!endpoint.startsWith('https://') || !p256dh || !auth) {
      return NextResponse.json(
        { error: 'Invalid Web Push subscription keys or endpoint.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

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
      return NextResponse.json(
        { error: error.message || 'Failed to save push subscription.' },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { ok: true, subscription: data },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[notifications/subscribe POST]', err);
    return NextResponse.json(
      { error: 'Failed to register push subscription.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Please sign in to unsubscribe.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const body: unknown = await request.json().catch(() => ({}));
    const endpoint =
      body && typeof body === 'object' && !Array.isArray(body)
        ? typeof (body as Record<string, unknown>).endpoint === 'string'
          ? ((body as Record<string, unknown>).endpoint as string).trim()
          : ''
        : '';

    const query = supabase
      .from('push_subscriptions')
      .delete()
      .eq('user_id', user.id);

    const { error } = endpoint
      ? await query.eq('endpoint', endpoint)
      : await query;

    if (error) {
      return NextResponse.json(
        { error: error.message || 'Failed to remove push subscription.' },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json({ ok: true }, { status: 200, headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error('[notifications/subscribe DELETE]', err);
    return NextResponse.json(
      { error: 'Failed to remove push subscription.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
