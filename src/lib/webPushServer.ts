import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { sendNotification, setVapidDetails } from 'web-push';
import { computePushTtlSeconds, sanitizePushTopic } from '@/lib/pushScheduler';
import type {
  NotificationType,
  PushNotificationPayload,
  PushSubscriptionRow,
} from '@/types/database';

let vapidInitialized = false;

function sanitizeVapidKey(raw: string | undefined): string {
  return (raw ?? '').replace(/[\s'"]/g, '');
}

export function getVapidPublicKey(): string | null {
  const pub = sanitizeVapidKey(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
  return pub || null;
}

export function isWebPushConfigured(): boolean {
  const pub = sanitizeVapidKey(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
  const priv = sanitizeVapidKey(process.env.VAPID_PRIVATE_KEY);
  return Boolean(pub && priv);
}

function ensureVapidConfigured(): boolean {
  if (vapidInitialized) return true;
  const pub = sanitizeVapidKey(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
  const priv = sanitizeVapidKey(process.env.VAPID_PRIVATE_KEY);
  const subject =
    process.env.VAPID_SUBJECT?.trim() || 'mailto:notifications@coach-app.local';

  if (!pub || !priv) return false;
  setVapidDetails(subject, pub, priv);
  vapidInitialized = true;
  return true;
}

export function isExpiredPushError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const statusCode = Number((err as { statusCode?: number }).statusCode);
  if (statusCode === 404 || statusCode === 410) return true;
  const body = String((err as { body?: string }).body ?? '').toLowerCase();
  return (
    body.includes('unregistered') ||
    body.includes('notregistered') ||
    body.includes('expired') ||
    body.includes('baddevicetoken')
  );
}

export interface SendPushResult {
  configured: boolean;
  skippedDuplicate: boolean;
  delivered: number;
  failed: number;
  removedExpired: number;
  totalSubscriptions: number;
}

/**
 * Sends a Web Push notification to all active subscriptions for `userId`:
 * - Enforces atomic database deduplication via `push_delivery_logs (user_id, event_key)`
 *   unless `skipDedupe` is true (e.g. manual test notifications).
 * - Cleans up expired/revoked subscriptions (HTTP 404/410) automatically.
 * - Always delivers a visible payload (required by iOS 16.4+ Web Push).
 */
export async function sendPushToUserSubscriptions(params: {
  supabase: SupabaseClient;
  userId: string;
  notificationType: NotificationType;
  eventKey: string;
  payload: PushNotificationPayload;
  skipDedupe?: boolean;
  urgency?: 'very-low' | 'low' | 'normal' | 'high';
  ttlSeconds?: number;
}): Promise<SendPushResult> {
  if (!ensureVapidConfigured()) {
    return {
      configured: false,
      skippedDuplicate: false,
      delivered: 0,
      failed: 0,
      removedExpired: 0,
      totalSubscriptions: 0,
    };
  }

  const { supabase, userId, notificationType, eventKey, payload } = params;

  const { data: subsData, error: subsError } = await supabase
    .from('push_subscriptions')
    .select('*')
    .eq('user_id', userId)
    .eq('is_active', true);

  if (subsError) {
    throw new Error(`Failed to load push subscriptions: ${subsError.message}`);
  }

  const subscriptions = (subsData as PushSubscriptionRow[] | null) ?? [];
  if (subscriptions.length === 0) {
    return {
      configured: true,
      skippedDuplicate: false,
      delivered: 0,
      failed: 0,
      removedExpired: 0,
      totalSubscriptions: 0,
    };
  }

  let logId: string | null = null;
  if (!params.skipDedupe) {
    const { data: insertedLog, error: dedupeErr } = await supabase
      .from('push_delivery_logs')
      .insert({
        user_id: userId,
        notification_type: notificationType,
        event_key: eventKey,
        delivered_count: 0,
        failed_count: 0,
      })
      .select('id')
      .single<{ id: string }>();

    if (dedupeErr) {
      if (dedupeErr.code === '23505') {
        return {
          configured: true,
          skippedDuplicate: true,
          delivered: 0,
          failed: 0,
          removedExpired: 0,
          totalSubscriptions: subscriptions.length,
        };
      }
      throw new Error(`Failed to claim delivery lock: ${dedupeErr.message}`);
    }
    logId = insertedLog?.id ?? null;
  }

  const serializedPayload = JSON.stringify({
    title: payload.title || 'Reminder',
    body: payload.body || 'Check your plan.',
    url: payload.url || '/',
    tag: payload.tag || `coach-${notificationType}`,
    type: payload.type || notificationType,
    icon: payload.icon || '/icons/icon-192.png?v=8',
    badge: payload.badge || '/icons/badge-72.png',
    renotify: Boolean(payload.renotify),
    requireInteraction: Boolean(payload.requireInteraction),
  });

  const isTimerAlert =
    notificationType === 'rest_timer' || notificationType === 'cardio_timer';
  const options = {
    TTL: params.ttlSeconds ?? computePushTtlSeconds(notificationType),
    urgency: params.urgency ?? (isTimerAlert ? ('high' as const) : ('normal' as const)),
    topic: sanitizePushTopic(payload.tag, notificationType),
  };

  let delivered = 0;
  let failed = 0;
  let removedExpired = 0;
  const nowIso = new Date().toISOString();

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          serializedPayload,
          options
        );
        delivered += 1;
        await supabase
          .from('push_subscriptions')
          .update({
            last_success_at: nowIso,
            last_error: null,
            updated_at: nowIso,
          })
          .eq('id', sub.id);
      } catch (err) {
        failed += 1;
        const expired = isExpiredPushError(err);
        const errMsg =
          err instanceof Error
            ? err.message.slice(0, 240)
            : 'Push delivery failed';
        if (expired) {
          removedExpired += 1;
          await supabase
            .from('push_subscriptions')
            .delete()
            .eq('id', sub.id)
            .eq('user_id', userId);
        } else {
          await supabase
            .from('push_subscriptions')
            .update({
              last_error: errMsg,
              updated_at: nowIso,
            })
            .eq('id', sub.id);
        }
      }
    })
  );

  if (logId) {
    if (delivered === 0 && failed > 0 && removedExpired < subscriptions.length) {
      // Release the dedupe lock on transient delivery failure so the next cron tick
      // within the dispatch window can retry automatically.
      await supabase.from('push_delivery_logs').delete().eq('id', logId);
    } else {
      await supabase
        .from('push_delivery_logs')
        .update({
          delivered_count: delivered,
          failed_count: failed,
        })
        .eq('id', logId);
    }
  }

  return {
    configured: true,
    skippedDuplicate: false,
    delivered,
    failed,
    removedExpired,
    totalSubscriptions: subscriptions.length,
  };
}
