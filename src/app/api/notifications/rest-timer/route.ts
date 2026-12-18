import { after, NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuthUser } from '@/lib/apiHelpers';
import {
  NOTIFICATION_BADGE_URL,
  NOTIFICATION_ICON_URL,
} from '@/lib/notifications';
import { getZonedClockParts, isWithinQuietHours } from '@/lib/pushScheduler';
import { createAdminClient } from '@/lib/supabase/admin';
import { isWebPushConfigured, sendPushToUserSubscriptions } from '@/lib/webPushServer';
import type { NotificationPreferences, PushNotificationPayload } from '@/types/database';

export const maxDuration = 300;

const MAX_AFTER_WAIT_MS = 240_000; // 4 minutes exact-second delivery via Next.js after(); longer timers swept by dispatcher

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthUser('Unauthorized');
    if (!auth.ok) return auth.response;
    const { supabase, user } = auth;

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json(
        { error: 'Invalid request body.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const obj = body as Record<string, unknown>;
    const action = obj.action === 'cancel' ? 'cancel' : 'schedule';
    const nowIso = new Date().toISOString();

    // Always cancel any existing pending rest timer jobs for this user first
    await supabase
      .from('scheduled_push_jobs')
      .update({ status: 'cancelled', updated_at: nowIso })
      .eq('user_id', user.id)
      .eq('job_type', 'rest_timer')
      .eq('status', 'pending');

    if (action === 'cancel') {
      return NextResponse.json({ ok: true, cancelled: true }, { status: 200, headers: NO_STORE_HEADERS });
    }

    if (!isWebPushConfigured()) {
      return NextResponse.json(
        { ok: true, skipped: 'not_configured' },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    // Only schedule if user enabled master notifications AND rest_timer_enabled
    const { data: prefs } = await supabase
      .from('notification_preferences')
      .select(
        'enabled, timezone, quiet_hours_enabled, quiet_hours_start, quiet_hours_end, rest_timer_enabled, rest_timer_respect_quiet_hours'
      )
      .eq('user_id', user.id)
      .maybeSingle<
        Pick<
          NotificationPreferences,
          | 'enabled'
          | 'timezone'
          | 'quiet_hours_enabled'
          | 'quiet_hours_start'
          | 'quiet_hours_end'
          | 'rest_timer_enabled'
          | 'rest_timer_respect_quiet_hours'
        >
      >();

    if (!prefs?.enabled || !prefs.rest_timer_enabled) {
      return NextResponse.json(
        { ok: true, skipped: 'disabled' },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    const endsAtMs = Number(obj.endsAtMs);
    const nowMs = Date.now();
    if (!Number.isFinite(endsAtMs) || endsAtMs <= nowMs + 1000) {
      return NextResponse.json(
        { ok: true, skipped: 'already_elapsed' },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    const clampedDelayMs = Math.min(endsAtMs - nowMs, 660_000); // max 11 min
    const fireAtDate = new Date(nowMs + clampedDelayMs);

    // Optional quiet hours check if user opted into respecting quiet hours for rest timers
    if (prefs.quiet_hours_enabled && prefs.rest_timer_respect_quiet_hours) {
      const clockAtFire = getZonedClockParts(fireAtDate, prefs.timezone);
      if (
        isWithinQuietHours(
          clockAtFire.minutesSinceMidnight,
          prefs.quiet_hours_start,
          prefs.quiet_hours_end
        )
      ) {
        return NextResponse.json(
          { ok: true, skipped: 'quiet_hours' },
          { status: 200, headers: NO_STORE_HEADERS }
        );
      }
    }

    const exerciseName =
      typeof obj.exerciseName === 'string' && obj.exerciseName.trim()
        ? obj.exerciseName.trim().slice(0, 80)
        : 'Next Set';
    const nextSetLabel =
      typeof obj.nextSetLabel === 'string' && obj.nextSetLabel.trim()
        ? obj.nextSetLabel.trim().slice(0, 80)
        : 'Time to lift.';

    const dedupeKey = `rest:${fireAtDate.getTime()}:${crypto.randomUUID().slice(0, 8)}`;
    const payload: PushNotificationPayload = {
      title: `Rest Complete · ${exerciseName}`,
      body: `${nextSetLabel} Tap to return to your workout.`,
      url: '/workout',
      tag: 'coach-rest-timer',
      type: 'rest_timer',
      icon: NOTIFICATION_ICON_URL,
      badge: NOTIFICATION_BADGE_URL,
      renotify: true,
      requireInteraction: false,
    };

    const { data: job, error: insertError } = await supabase
      .from('scheduled_push_jobs')
      .insert({
        user_id: user.id,
        job_type: 'rest_timer',
        dedupe_key: dedupeKey,
        fire_at: fireAtDate.toISOString(),
        payload,
        status: 'pending',
      })
      .select('id')
      .single<{ id: string }>();

    if (insertError || !job) {
      return NextResponse.json(
        { error: insertError?.message || 'Failed to schedule rest timer alert.' },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    // For typical rest timers (<= 4 minutes), schedule an exact-second background delivery via Next.js after()
    // so iOS/Android locked phones receive the push right on time.
    if (clampedDelayMs <= MAX_AFTER_WAIT_MS) {
      const jobId = job.id;
      const userId = user.id;
      const adminClient = createAdminClient();
      const dbClient = adminClient ?? supabase;

      after(async () => {
        let claimedJobId: string | null = null;
        try {
          const waitMs = Math.max(0, fireAtDate.getTime() - Date.now());
          if (waitMs > 0) {
            await sleep(waitMs);
          }

          // Atomically claim the job ONLY if it was not cancelled, adjusted, or already swept
          const sentAt = new Date().toISOString();
          const { data: claimed } = await dbClient
            .from('scheduled_push_jobs')
            .update({ status: 'sent', sent_at: sentAt, updated_at: sentAt })
            .eq('id', jobId)
            .eq('user_id', userId)
            .eq('status', 'pending')
            .select('id, dedupe_key, payload')
            .maybeSingle<{
              id: string;
              dedupe_key: string;
              payload: PushNotificationPayload;
            }>();

          if (!claimed) {
            return;
          }
          claimedJobId = claimed.id;

          const sendResult = await sendPushToUserSubscriptions({
            supabase: dbClient,
            userId,
            notificationType: 'rest_timer',
            eventKey: claimed.dedupe_key,
            payload: claimed.payload,
            urgency: 'high',
            ttlSeconds: 120,
          });

          if (
            !sendResult.skippedDuplicate &&
            sendResult.totalSubscriptions > 0 &&
            sendResult.delivered === 0 &&
            sendResult.failed > 0
          ) {
            await dbClient
              .from('scheduled_push_jobs')
              .update({
                status: 'failed',
                error: 'all_subscriptions_failed',
                updated_at: new Date().toISOString(),
              })
              .eq('id', claimedJobId)
              .eq('user_id', userId);
          }
        } catch (err) {
          console.error('[notifications/rest-timer after]', err);
          if (claimedJobId) {
            const errMsg =
              err instanceof Error ? err.message.slice(0, 200) : 'delivery_error';
            await dbClient
              .from('scheduled_push_jobs')
              .update({
                status: 'failed',
                error: errMsg,
                updated_at: new Date().toISOString(),
              })
              .eq('id', claimedJobId)
              .eq('user_id', userId);
          }
        }
      });
    }

    return NextResponse.json(
      { ok: true, jobId: job.id, fireAt: fireAtDate.toISOString() },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[notifications/rest-timer POST]', err);
    return NextResponse.json(
      { error: 'Failed to update rest timer notification.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
