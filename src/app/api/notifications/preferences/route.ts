import { NextResponse } from 'next/server';
import {
  normalizeNotificationPreferences,
} from '@/lib/notifications';
import { createClient } from '@/lib/supabase/server';
import {
  getVapidPublicKey,
  isWebPushConfigured,
} from '@/lib/webPushServer';
import type { NotificationPreferences } from '@/types/database';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Please sign in to manage notification settings.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const [prefsRes, subsRes] = await Promise.all([
      supabase
        .from('notification_preferences')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle<Partial<NotificationPreferences>>(),
      supabase
        .from('push_subscriptions')
        .select('id, endpoint, platform, device_label, last_success_at')
        .eq('user_id', user.id)
        .eq('is_active', true),
    ]);

    const preferences = normalizeNotificationPreferences(
      prefsRes.data,
      user.id,
      'UTC'
    );
    const devices = subsRes.data ?? [];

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
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Please sign in to save notification settings.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json(
        { error: 'Invalid preferences payload.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const existingRes = await supabase
      .from('notification_preferences')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle<Partial<NotificationPreferences>>();

    const merged = normalizeNotificationPreferences(
      {
        ...(existingRes.data ?? {}),
        ...(body as Partial<NotificationPreferences>),
        user_id: user.id,
      },
      user.id
    );

    const nowIso = new Date().toISOString();
    const { data: saved, error: upsertError } = await supabase
      .from('notification_preferences')
      .upsert(
        {
          user_id: user.id,
          enabled: merged.enabled,
          timezone: merged.timezone,
          quiet_hours_enabled: merged.quiet_hours_enabled,
          quiet_hours_start: merged.quiet_hours_start,
          quiet_hours_end: merged.quiet_hours_end,
          meal_reminders_enabled: merged.meal_reminders_enabled,
          meal_reminder_offset_minutes: merged.meal_reminder_offset_minutes,
          meal_skip_if_logged: merged.meal_skip_if_logged,
          muted_meal_ids: merged.muted_meal_ids,
          split_reminder_enabled: merged.split_reminder_enabled,
          split_reminder_time: merged.split_reminder_time,
          split_include_rest_days: merged.split_include_rest_days,
          rest_timer_enabled: merged.rest_timer_enabled,
          rest_timer_respect_quiet_hours: merged.rest_timer_respect_quiet_hours,
          eod_nudge_enabled: merged.eod_nudge_enabled,
          eod_nudge_time: merged.eod_nudge_time,
          eod_nudge_min_kcal_percent: merged.eod_nudge_min_kcal_percent,
          protein_checkin_enabled: merged.protein_checkin_enabled,
          protein_checkin_time: merged.protein_checkin_time,
          protein_checkin_min_percent: merged.protein_checkin_min_percent,
          phase_review_enabled: merged.phase_review_enabled,
          phase_review_cadence: merged.phase_review_cadence,
          phase_review_weekday: merged.phase_review_weekday,
          phase_review_time: merged.phase_review_time,
          hydration_enabled: merged.hydration_enabled,
          hydration_interval_minutes: merged.hydration_interval_minutes,
          hydration_window_start: merged.hydration_window_start,
          hydration_window_end: merged.hydration_window_end,
          hydration_daily_target_ml: merged.hydration_daily_target_ml,
          updated_at: nowIso,
        },
        { onConflict: 'user_id' }
      )
      .select('*')
      .single<NotificationPreferences>();

    if (upsertError || !saved) {
      return NextResponse.json(
        { error: upsertError?.message || 'Failed to save notification preferences.' },
        { status: 500, headers: NO_STORE_HEADERS }
      );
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
