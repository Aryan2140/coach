import { NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuthUser } from '@/lib/apiHelpers';
import {
  buildNotificationPreferencesPatch,
  normalizeNotificationPreferences,
} from '@/lib/notifications';
import {
  getVapidPublicKey,
  isWebPushConfigured,
} from '@/lib/webPushServer';
import type { NotificationPreferences } from '@/types/database';

export async function GET() {
  try {
    const auth = await requireAuthUser('Please sign in to manage notification settings.');
    if (!auth.ok) return auth.response;
    const { supabase, user } = auth;

    const [prefsRes, subsRes] = await Promise.all([
      supabase
        .from('notification_preferences')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle<Partial<NotificationPreferences>>(),
      supabase
        .from('push_subscriptions')
        .select('id, endpoint, platform, device_label, last_success_at, created_at')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
    ]);

    if (prefsRes.error) {
      console.error('[notifications/preferences GET prefs]', prefsRes.error);
      return NextResponse.json(
        { error: 'Failed to load notification preferences.' },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    if (subsRes.error) {
      console.error('[notifications/preferences GET subs]', subsRes.error);
    }

    const preferences = normalizeNotificationPreferences(
      prefsRes.data,
      user.id,
      'UTC'
    );
    const devices = subsRes.error ? [] : (subsRes.data ?? []);

    return NextResponse.json(
      {
        preferences,
        hasSavedRow: Boolean(prefsRes.data),
        activeDeviceCount: devices.length,
        devices,
        vapidPublicKey: getVapidPublicKey(),
        webPushConfigured: isWebPushConfigured(),
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[notifications/preferences GET]', err);
    return NextResponse.json(
      { error: 'Failed to load notification preferences.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const auth = await requireAuthUser('Please sign in to save notification settings.');
    if (!auth.ok) return auth.response;
    const { supabase, user } = auth;

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json(
        { error: 'Invalid preferences payload.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const patch = buildNotificationPreferencesPatch(
      body as Record<string, unknown>,
      user.id
    );
    const nowIso = new Date().toISOString();

    const updateRes = await supabase
      .from('notification_preferences')
      .update({
        ...patch,
        updated_at: nowIso,
      })
      .eq('user_id', user.id)
      .select('*')
      .maybeSingle<NotificationPreferences>();

    if (updateRes.error) {
      return NextResponse.json(
        { error: updateRes.error.message || 'Failed to save notification preferences.' },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    let saved = updateRes.data;

    if (!saved) {
      const defaults = normalizeNotificationPreferences(patch, user.id);
      const insertRes = await supabase
        .from('notification_preferences')
        .insert({
          user_id: user.id,
          enabled: defaults.enabled,
          timezone: defaults.timezone,
          quiet_hours_enabled: defaults.quiet_hours_enabled,
          quiet_hours_start: defaults.quiet_hours_start,
          quiet_hours_end: defaults.quiet_hours_end,
          meal_reminders_enabled: defaults.meal_reminders_enabled,
          meal_reminder_offset_minutes: defaults.meal_reminder_offset_minutes,
          meal_skip_if_logged: defaults.meal_skip_if_logged,
          muted_meal_ids: defaults.muted_meal_ids,
          split_reminder_enabled: defaults.split_reminder_enabled,
          split_reminder_time: defaults.split_reminder_time,
          split_include_rest_days: defaults.split_include_rest_days,
          rest_timer_enabled: defaults.rest_timer_enabled,
          rest_timer_respect_quiet_hours: defaults.rest_timer_respect_quiet_hours,
          eod_nudge_enabled: defaults.eod_nudge_enabled,
          eod_nudge_time: defaults.eod_nudge_time,
          eod_nudge_min_kcal_percent: defaults.eod_nudge_min_kcal_percent,
          protein_checkin_enabled: defaults.protein_checkin_enabled,
          protein_checkin_time: defaults.protein_checkin_time,
          protein_checkin_min_percent: defaults.protein_checkin_min_percent,
          phase_review_enabled: defaults.phase_review_enabled,
          phase_review_cadence: defaults.phase_review_cadence,
          phase_review_weekday: defaults.phase_review_weekday,
          phase_review_time: defaults.phase_review_time,
          hydration_enabled: defaults.hydration_enabled,
          hydration_interval_minutes: defaults.hydration_interval_minutes,
          hydration_window_start: defaults.hydration_window_start,
          hydration_window_end: defaults.hydration_window_end,
          hydration_daily_target_ml: defaults.hydration_daily_target_ml,
          updated_at: nowIso,
        })
        .select('*')
        .single<NotificationPreferences>();

      if (insertRes.error) {
        // Another concurrent PUT created the row between our update and insert: apply patch atomically.
        if (insertRes.error.code === '23505') {
          const retryRes = await supabase
            .from('notification_preferences')
            .update({
              ...patch,
              updated_at: new Date().toISOString(),
            })
            .eq('user_id', user.id)
            .select('*')
            .single<NotificationPreferences>();

          if (retryRes.error || !retryRes.data) {
            return NextResponse.json(
              { error: retryRes.error?.message || 'Failed to save notification preferences.' },
              { status: 500, headers: NO_STORE_HEADERS }
            );
          }
          saved = retryRes.data;
        } else {
          return NextResponse.json(
            { error: insertRes.error.message || 'Failed to save notification preferences.' },
            { status: 500, headers: NO_STORE_HEADERS }
          );
        }
      } else {
        saved = insertRes.data;
      }
    }

    return NextResponse.json(
      { preferences: normalizeNotificationPreferences(saved, user.id) },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[notifications/preferences PUT]', err);
    return NextResponse.json(
      { error: 'Failed to save notification preferences.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
