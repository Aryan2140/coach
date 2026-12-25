import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { NO_STORE_HEADERS } from '@/lib/apiHelpers';
import { normalizeNotificationPreferences } from '@/lib/notifications';
import {
  DEFAULT_DISPATCH_WINDOW_MINUTES,
  evaluateDueNotificationsForUser,
  getZonedClockParts,
  isTimeWindowHit,
  parseHHMMToMinutes,
} from '@/lib/pushScheduler';
import {
  groupSetLogsByExercise,
  type SetLogWithSession,
} from '@/lib/progressionQueries';
import { createAdminClient } from '@/lib/supabase/admin';
import { isWebPushConfigured, sendPushToUserSubscriptions } from '@/lib/webPushServer';
import type {
  Exercise,
  FoodItem,
  Meal,
  MealIngredient,
  MealSchedule,
  NotificationPreferences,
  NutritionLog,
  NutritionPhase,
  PushNotificationPayload,
  ScheduledPushJob,
  Split,
  SplitExercise,
  UserPreferences,
} from '@/types/database';

export const maxDuration = 60;

function verifyCronSecret(request: Request): boolean {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected) return false;

  const authHeader = request.headers.get('authorization') ?? '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const headerSecret = (request.headers.get('x-cron-secret') ?? '').trim();
  const candidate = bearer || headerSecret;

  if (!candidate || candidate.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(candidate), Buffer.from(expected));
  } catch {
    return false;
  }
}

async function handleDispatch(request: Request) {
  if (!verifyCronSecret(request)) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  if (!isWebPushConfigured()) {
    return NextResponse.json(
      { error: 'Web Push VAPID keys are not configured.' },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      {
        error:
          'SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) is required for scheduled notification dispatch.',
      },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const lookbackDateIso = new Date(now.getTime() - 2 * 86_400_000)
    .toISOString()
    .slice(0, 10);

  let restJobsSent = 0;
  let scheduledSent = 0;
  let skippedDuplicates = 0;
  let removedExpired = 0;

  // 1. Sweep overdue pending scheduled_push_jobs (e.g. rest timers > 4 min or fallback if after() exited early)
  const freshCutoffIso = new Date(now.getTime() - 15 * 60_000).toISOString();
  const dueHorizonIso = new Date(now.getTime() + 5_000).toISOString();

  // Cancel stale jobs older than 15 minutes so a delayed tick never fires an outdated rest alert
  await admin
    .from('scheduled_push_jobs')
    .update({ status: 'cancelled', error: 'stale_expired', updated_at: nowIso })
    .eq('status', 'pending')
    .lt('fire_at', freshCutoffIso);

  const { data: dueJobs } = await admin
    .from('scheduled_push_jobs')
    .select('*')
    .eq('status', 'pending')
    .gte('fire_at', freshCutoffIso)
    .lte('fire_at', dueHorizonIso)
    .limit(100);

  for (const job of (dueJobs as ScheduledPushJob[] | null) ?? []) {
    const { data: claimed } = await admin
      .from('scheduled_push_jobs')
      .update({ status: 'sent', sent_at: nowIso, updated_at: nowIso })
      .eq('id', job.id)
      .eq('status', 'pending')
      .select('id, user_id, dedupe_key, payload')
      .maybeSingle<{
        id: string;
        user_id: string;
        dedupe_key: string;
        payload: PushNotificationPayload;
      }>();

    if (!claimed) continue;

    try {
      const res = await sendPushToUserSubscriptions({
        supabase: admin,
        userId: claimed.user_id,
        notificationType: claimed.payload?.type ?? 'rest_timer',
        eventKey: claimed.dedupe_key,
        payload: claimed.payload,
        urgency: 'high',
        ttlSeconds: 120,
      });
      if (res.skippedDuplicate) {
        skippedDuplicates += 1;
      } else if (res.delivered > 0) {
        restJobsSent += 1;
      } else if (res.totalSubscriptions > 0 && res.failed > 0) {
        await admin
          .from('scheduled_push_jobs')
          .update({
            status: 'failed',
            error: 'all_subscriptions_failed',
            updated_at: new Date().toISOString(),
          })
          .eq('id', claimed.id);
      }
      removedExpired += res.removedExpired;
    } catch (err) {
      await admin
        .from('scheduled_push_jobs')
        .update({
          status: 'failed',
          error: err instanceof Error ? err.message.slice(0, 200) : 'dispatch_error',
          updated_at: new Date().toISOString(),
        })
        .eq('id', claimed.id);
    }
  }

  // 2. Evaluate recurring notification preferences for opted-in users with active subscriptions
  const { data: enabledPrefsRows, error: prefsError } = await admin
    .from('notification_preferences')
    .select('*')
    .eq('enabled', true);

  if (prefsError) {
    console.error('[notifications/dispatch] Failed loading notification_preferences:', prefsError);
    return NextResponse.json(
      { error: 'Failed to load notification preferences.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const enabledPrefs = (enabledPrefsRows as NotificationPreferences[] | null) ?? [];
  if (enabledPrefs.length === 0) {
    return NextResponse.json(
      {
        ok: true,
        evaluatedUsers: 0,
        restJobsSent,
        scheduledSent,
        skippedDuplicates,
        removedExpired,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  const candidateUserIds = enabledPrefs.map((p) => p.user_id);
  const { data: activeSubUsers, error: subsError } = await admin
    .from('push_subscriptions')
    .select('user_id')
    .in('user_id', candidateUserIds)
    .eq('is_active', true);

  if (subsError) {
    console.error('[notifications/dispatch] Failed loading push_subscriptions:', subsError);
    return NextResponse.json(
      { error: 'Failed to load active push subscriptions.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const usersWithSubs = new Set(
    ((activeSubUsers as Array<{ user_id: string }> | null) ?? []).map((r) => r.user_id)
  );
  const activePrefs = enabledPrefs.filter((p) => usersWithSubs.has(p.user_id));

  for (const rawPref of activePrefs) {
    const userId = rawPref.user_id;
    const notificationPrefs = normalizeNotificationPreferences(rawPref, userId);

    const [
      userPrefsRes,
      splitsRes,
      splitExRes,
      mealsRes,
      mealIngRes,
      foodRes,
      mealSchedRes,
      nutritionLogsRes,
      phasesRes,
    ] = await Promise.all([
      admin
        .from('user_preferences')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle<UserPreferences>(),
      admin
        .from('splits')
        .select('*')
        .eq('user_id', userId)
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
      admin
        .from('split_exercises')
        .select('*')
        .eq('user_id', userId)
        .eq('is_active', true),
      admin
        .from('meals')
        .select('*')
        .eq('user_id', userId)
        .eq('is_archived', false),
      admin.from('meal_ingredients').select('*').eq('user_id', userId),
      admin
        .from('food_items')
        .select('*')
        .eq('user_id', userId)
        .eq('is_archived', false),
      admin
        .from('meal_schedules')
        .select('*')
        .eq('user_id', userId)
        .eq('is_active', true),
      admin
        .from('nutrition_logs')
        .select('*')
        .eq('user_id', userId)
        .gte('logged_date', lookbackDateIso),
      admin
        .from('nutrition_phases')
        .select('*')
        .eq('user_id', userId)
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(1),
    ]);

    const activePhase =
      ((phasesRes.data as NutritionPhase[] | null) ?? [])[0] ?? null;
    const activeSplitExercises = (splitExRes.data as SplitExercise[] | null) ?? [];

    let exercises: Exercise[] | undefined;
    let historyByExercise: ReturnType<typeof groupSetLogsByExercise> | undefined;

    if (notificationPrefs.split_reminder_enabled) {
      const clock = getZonedClockParts(now, notificationPrefs.timezone);
      const splitMinutes = parseHHMMToMinutes(notificationPrefs.split_reminder_time);
      if (
        splitMinutes !== null &&
        isTimeWindowHit(
          clock.minutesSinceMidnight,
          splitMinutes,
          DEFAULT_DISPATCH_WINDOW_MINUTES
        ) &&
        activeSplitExercises.length > 0
      ) {
        const exerciseIds = Array.from(
          new Set(activeSplitExercises.map((se) => se.exercise_id))
        );
        const [exRes, setLogsRes] = await Promise.all([
          admin
            .from('exercises')
            .select('*')
            .in('id', exerciseIds),
          admin
            .from('set_logs')
            .select('*, workout_logs(id, started_at)')
            .eq('user_id', userId)
            .in('exercise_id', exerciseIds)
            .order('logged_at', { ascending: false })
            .limit(400),
        ]);
        exercises = (exRes.data as Exercise[] | null) ?? [];
        historyByExercise = groupSetLogsByExercise(
          (setLogsRes.data as SetLogWithSession[] | null) ?? []
        );
      }
    }

    const candidates = evaluateDueNotificationsForUser({
      now,
      notificationPrefs,
      userPrefs: userPrefsRes.data ?? null,
      splits: (splitsRes.data as Split[] | null) ?? [],
      splitExercises: activeSplitExercises,
      meals: (mealsRes.data as Meal[] | null) ?? [],
      mealIngredients: (mealIngRes.data as MealIngredient[] | null) ?? [],
      foodItems: (foodRes.data as FoodItem[] | null) ?? [],
      mealSchedules: (mealSchedRes.data as MealSchedule[] | null) ?? [],
      nutritionLogs: (nutritionLogsRes.data as NutritionLog[] | null) ?? [],
      activePhase,
      exercises,
      historyByExercise,
      windowMinutes: DEFAULT_DISPATCH_WINDOW_MINUTES,
    });

    for (const candidate of candidates) {
      try {
        const res = await sendPushToUserSubscriptions({
          supabase: admin,
          userId,
          notificationType: candidate.type,
          eventKey: candidate.eventKey,
          payload: candidate.payload,
          ttlSeconds: candidate.ttlSeconds,
        });
        if (res.skippedDuplicate) skippedDuplicates += 1;
        else if (res.delivered > 0) scheduledSent += 1;
        removedExpired += res.removedExpired;
      } catch (err) {
        console.error(
          `[notifications/dispatch] Failed sending ${candidate.type} for ${userId}:`,
          err
        );
      }
    }
  }

  return NextResponse.json(
    {
      ok: true,
      evaluatedUsers: activePrefs.length,
      restJobsSent,
      scheduledSent,
      skippedDuplicates,
      removedExpired,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

export async function GET(request: Request) {
  return handleDispatch(request);
}

export async function POST(request: Request) {
  return handleDispatch(request);
}
