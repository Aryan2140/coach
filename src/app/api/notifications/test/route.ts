import { NextResponse } from 'next/server';
import {
  NOTIFICATION_BADGE_URL,
  NOTIFICATION_ICON_URL,
} from '@/lib/notifications';
import { createClient } from '@/lib/supabase/server';
import { sendPushToUserSubscriptions } from '@/lib/webPushServer';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Please sign in to send a test notification.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const result = await sendPushToUserSubscriptions({
      supabase,
      userId: user.id,
      notificationType: 'test',
      eventKey: `test:${Date.now()}`,
      skipDedupe: true,
      urgency: 'high',
      payload: {
        title: 'COACH Notifications Ready',
        body: 'Push alerts are active on this device. Tap to return to Settings.',
        url: '/settings?section=notifications',
        tag: 'coach-test',
        type: 'test',
        icon: NOTIFICATION_ICON_URL,
        badge: NOTIFICATION_BADGE_URL,
        renotify: true,
      },
    });

    if (!result.configured) {
      return NextResponse.json(
        {
          error:
            'Web Push VAPID keys are not configured on this server yet. Add NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY.',
        },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    if (result.totalSubscriptions === 0) {
      return NextResponse.json(
        {
          error:
            'No active device is subscribed yet. Enable notifications on this device first.',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (result.delivered === 0) {
      return NextResponse.json(
        {
          error:
            result.removedExpired > 0
              ? 'Your previous push subscription expired and was cleaned up. Tap Enable on This Device to reconnect.'
              : 'Push delivery failed. Please re-enable notifications on this device.',
          ...result,
        },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { ok: true, ...result },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[notifications/test POST]', err);
    return NextResponse.json(
      { error: 'Failed to send test notification.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
