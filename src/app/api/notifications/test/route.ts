import { jsonNoStore, requireAuthUser } from '@/lib/apiHelpers';
import {
  NOTIFICATION_BADGE_URL,
  NOTIFICATION_ICON_URL,
} from '@/lib/notifications';
import { sendPushToUserSubscriptions } from '@/lib/webPushServer';

export async function POST() {
  try {
    const auth = await requireAuthUser('Please sign in to send a test notification.');
    if (!auth.ok) return auth.response;
    const { supabase, user } = auth;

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
      return jsonNoStore(
        {
          error:
            'Web Push VAPID keys are not configured on this server yet. Add NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY.',
        },
        { status: 503 }
      );
    }

    if (result.totalSubscriptions === 0) {
      return jsonNoStore(
        {
          error:
            'No active device is subscribed yet. Enable notifications on this device first.',
        },
        { status: 400 }
      );
    }

    if (result.delivered === 0) {
      return jsonNoStore(
        {
          error:
            result.removedExpired > 0
              ? 'Your previous push subscription expired and was cleaned up. Tap Enable on This Device to reconnect.'
              : 'Push delivery failed. Please re-enable notifications on this device.',
          ...result,
        },
        { status: 502 }
      );
    }

    return jsonNoStore({ ok: true, ...result }, { status: 200 });
  } catch (err) {
    console.error('[notifications/test POST]', err);
    return jsonNoStore({ error: 'Failed to send test notification.' }, { status: 500 });
  }
}
