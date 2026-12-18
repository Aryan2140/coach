'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BellOff,
  Calendar,
  Check,
  Clock,
  Droplets,
  Dumbbell,
  Flame,
  Moon,
  Send,
  Share,
  Smartphone,
  Timer,
  Utensils,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import {
  COMMON_TIMEZONES,
  createDefaultNotificationPreferences,
  detectBrowserPushCapabilities,
  detectBrowserTimezone,
  getActiveBrowserPushSubscription,
  subscribeDeviceToPush,
  unsubscribeDeviceFromPush,
  type BrowserPushCapabilities,
} from '@/lib/notifications';
import { formatTimeShort, MEAL_SLOT_LABELS } from '@/lib/nutrition';
import { WEEKDAY_ORDER } from '@/lib/schedule';
import { useNutritionPhase } from '@/lib/useNutritionPhase';
import type { NotificationPreferences } from '@/types/database';

function ToggleSwitch({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 ${
        checked
          ? 'bg-accent border-accent'
          : 'bg-elevated border-line-strong'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-surface shadow-sm transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

const MEAL_OFFSET_OPTIONS = [
  { value: -15, label: '15m before' },
  { value: 0, label: 'At meal time' },
  { value: 15, label: '15m after' },
];

const HYDRATION_INTERVAL_OPTIONS = [
  { value: 60, label: '1h' },
  { value: 90, label: '90m' },
  { value: 120, label: '2h' },
  { value: 180, label: '3h' },
  { value: 240, label: '4h' },
];

const HYDRATION_TARGET_OPTIONS: Array<{ value: number | null; label: string }> = [
  { value: null, label: 'Off' },
  { value: 2500, label: '2.5L' },
  { value: 3000, label: '3.0L' },
  { value: 3500, label: '3.5L' },
  { value: 4000, label: '4.0L' },
];

const EOD_KCAL_THRESHOLDS = [50, 60, 70, 80, 90];
const PROTEIN_THRESHOLDS = [50, 60, 65, 75, 85];

export function NotificationsSection() {
  const { userId, meals, mealSchedules } = useAppData();
  const { activePhase } = useNutritionPhase(userId);

  const [prefs, setPrefs] = useState<NotificationPreferences>(() =>
    createDefaultNotificationPreferences(userId, detectBrowserTimezone())
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);
  const [webPushConfigured, setWebPushConfigured] = useState(true);
  const [activeDeviceCount, setActiveDeviceCount] = useState(0);
  const [isDeviceSubscribed, setIsDeviceSubscribed] = useState(false);
  const [deviceBusy, setDeviceBusy] = useState(false);

  const [testBusy, setTestBusy] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{
    tone: 'ok' | 'error';
    message: string;
  } | null>(null);

  const [caps, setCaps] = useState<BrowserPushCapabilities>(() =>
    detectBrowserPushCapabilities()
  );

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const persistPreferences = useCallback(async (next: NotificationPreferences) => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/notifications/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error || 'Failed to save notification settings.');
        return;
      }
      const data = (await res.json()) as { preferences?: NotificationPreferences };
      if (data.preferences) {
        setPrefs(data.preferences);
      }
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 1800);
    } catch {
      setError('Could not save notification settings.');
    } finally {
      setSaving(false);
    }
  }, []);

  const updatePrefs = useCallback(
    (patch: Partial<NotificationPreferences>, immediate = false) => {
      setPrefs((prev) => {
        const next = { ...prev, ...patch };
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        if (immediate) {
          void persistPreferences(next);
        } else {
          saveTimerRef.current = setTimeout(() => {
            void persistPreferences(next);
          }, 350);
        }
        return next;
      });
    },
    [persistPreferences]
  );

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setCaps(detectBrowserPushCapabilities());
      try {
        const [res, browserSub] = await Promise.all([
          fetch('/api/notifications/preferences', { cache: 'no-store' }),
          getActiveBrowserPushSubscription(),
        ]);
        if (cancelled) return;

        setIsDeviceSubscribed(Boolean(browserSub));

        if (!res.ok) {
          setError('Could not load notification preferences.');
          return;
        }

        const data = (await res.json()) as {
          preferences: NotificationPreferences;
          hasSavedRow: boolean;
          activeDeviceCount: number;
          vapidPublicKey: string | null;
          webPushConfigured: boolean;
        };
        if (cancelled) return;

        const detectedTz = detectBrowserTimezone();
        const loadedPrefs =
          !data.hasSavedRow && data.preferences.timezone === 'UTC' && detectedTz !== 'UTC'
            ? { ...data.preferences, timezone: detectedTz }
            : data.preferences;

        setPrefs(loadedPrefs);
        setActiveDeviceCount(data.activeDeviceCount ?? 0);
        setVapidPublicKey(data.vapidPublicKey ?? null);
        setWebPushConfigured(Boolean(data.webPushConfigured));
      } catch {
        if (!cancelled) setError('Could not load notification preferences.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const timezoneOptions = useMemo(() => {
    const exists = COMMON_TIMEZONES.some((tz) => tz.value === prefs.timezone);
    if (exists) return COMMON_TIMEZONES;
    return [{ value: prefs.timezone, label: prefs.timezone }, ...COMMON_TIMEZONES];
  }, [prefs.timezone]);

  const scheduledMealsList = useMemo(() => {
    const schedByMeal = new Map(
      mealSchedules.filter((s) => s.is_active).map((s) => [s.meal_id, s])
    );
    return meals
      .filter((m) => !m.is_archived && schedByMeal.has(m.id))
      .map((m) => ({
        meal: m,
        schedule: schedByMeal.get(m.id)!,
      }))
      .sort((a, b) =>
        (a.schedule.scheduled_time ?? '99:99').localeCompare(
          b.schedule.scheduled_time ?? '99:99'
        )
      );
  }, [mealSchedules, meals]);

  const handleEnableOnDevice = async () => {
    if (!vapidPublicKey || !webPushConfigured) {
      setError('Server Web Push keys are not configured yet.');
      return;
    }
    setDeviceBusy(true);
    setError(null);
    setTestFeedback(null);
    try {
      const result = await subscribeDeviceToPush(vapidPublicKey);
      setCaps(detectBrowserPushCapabilities());
      if (!result.ok) {
        setError(result.error || 'Could not enable notifications on this device.');
        return;
      }
      setIsDeviceSubscribed(true);
      setActiveDeviceCount((c) => Math.max(1, c));
      if (!prefs.enabled) {
        updatePrefs({ enabled: true, timezone: prefs.timezone || detectBrowserTimezone() }, true);
      }
    } finally {
      setDeviceBusy(false);
    }
  };

  const handleDisableOnDevice = async () => {
    setDeviceBusy(true);
    setError(null);
    try {
      const res = await unsubscribeDeviceFromPush();
      if (!res.ok) {
        setError(res.error || 'Failed to disconnect device.');
        return;
      }
      setIsDeviceSubscribed(false);
      setActiveDeviceCount((c) => Math.max(0, c - 1));
    } finally {
      setDeviceBusy(false);
    }
  };

  const handleMasterToggle = async (nextEnabled: boolean) => {
    setError(null);
    if (nextEnabled && !isDeviceSubscribed && caps.supported && vapidPublicKey && webPushConfigured) {
      // Request permission directly inside this user tap handler (required by iOS 16.4+)
      setDeviceBusy(true);
      try {
        const subResult = await subscribeDeviceToPush(vapidPublicKey);
        setCaps(detectBrowserPushCapabilities());
        if (subResult.ok) {
          setIsDeviceSubscribed(true);
          setActiveDeviceCount((c) => Math.max(1, c));
        } else {
          setError(subResult.error || 'Permission is needed to send push notifications.');
          return;
        }
      } finally {
        setDeviceBusy(false);
      }
    }
    updatePrefs({ enabled: nextEnabled }, true);
  };

  const handleSendTest = async () => {
    setTestBusy(true);
    setTestFeedback(null);
    setError(null);
    try {
      const res = await fetch('/api/notifications/test', { method: 'POST' });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        delivered?: number;
        removedExpired?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        if (data.removedExpired && data.removedExpired > 0) {
          setIsDeviceSubscribed(false);
          setActiveDeviceCount((c) => Math.max(0, c - data.removedExpired!));
        }
        setTestFeedback({
          tone: 'error',
          message: data.error || 'Test notification failed.',
        });
        return;
      }
      setTestFeedback({
        tone: 'ok',
        message: `Test sent to ${data.delivered ?? 1} device${(data.delivered ?? 1) === 1 ? '' : 's'}.`,
      });
    } catch {
      setTestFeedback({
        tone: 'error',
        message: 'Could not reach the notification service.',
      });
    } finally {
      setTestBusy(false);
    }
  };

  const toggleMutedMeal = (mealId: string) => {
    const current = prefs.muted_meal_ids ?? [];
    const next = current.includes(mealId)
      ? current.filter((id) => id !== mealId)
      : [...current, mealId];
    updatePrefs({ muted_meal_ids: next }, true);
  };

  if (loading) {
    return (
      <div className="rounded-2xl bg-surface border border-line p-4 space-y-3 animate-pulse">
        <div className="h-5 w-40 rounded bg-elevated" />
        <div className="h-12 w-full rounded-xl bg-elevated" />
        <div className="h-12 w-full rounded-xl bg-elevated" />
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {/* Master Control & Device Connection */}
      <section className="rounded-2xl bg-surface border border-line p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-accent-tint border border-accent/25 flex items-center justify-center text-accent shrink-0">
              {prefs.enabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <h2 className="text-[14px] font-semibold text-ink">
                Push Notifications
              </h2>
              <p className="text-[11px] text-muted tabular-nums">
                {saving
                  ? 'Saving…'
                  : savedNotice
                    ? 'Saved'
                    : activeDeviceCount > 0
                      ? `${activeDeviceCount} active device${activeDeviceCount === 1 ? '' : 's'}`
                      : 'Optional · Off by default'}
              </p>
            </div>
          </div>

          <ToggleSwitch
            checked={prefs.enabled}
            disabled={deviceBusy}
            label="Enable push notifications"
            onChange={(next) => void handleMasterToggle(next)}
          />
        </div>

        {/* iOS regular Safari outside Home Screen standalone mode */}
        {caps.needsIosHomeScreenInstall && (
          <div className="rounded-xl bg-accent-tint border border-accent/30 px-3.5 py-2.5 flex items-start gap-2.5">
            <Share className="w-4 h-4 text-accent shrink-0 mt-0.5" />
            <p className="text-[12px] text-ink leading-relaxed">
              On iPhone and iPad, Web Push requires the Home Screen app. Tap{' '}
              <strong className="font-semibold">Share → Add to Home Screen</strong>, then reopen COACH to enable notifications.
            </p>
          </div>
        )}

        {/* Permission blocked warning */}
        {!caps.needsIosHomeScreenInstall && caps.permission === 'denied' && (
          <div className="rounded-xl bg-danger/10 border border-danger/30 px-3.5 py-2.5 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
            <p className="text-[12px] text-danger leading-relaxed">
              Notifications are blocked in your browser settings. Re-enable permission for COACH to receive alerts on this device.
            </p>
          </div>
        )}

        {/* Missing VAPID server configuration notice */}
        {!webPushConfigured && (
          <div className="rounded-xl bg-elevated border border-line-strong px-3.5 py-2.5 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-muted shrink-0 mt-0.5" />
            <p className="text-[12px] text-muted leading-relaxed">
              Push delivery needs VAPID keys configured on the server (`NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`). You can still configure your preferences now.
            </p>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-danger/10 border border-danger/35 px-3.5 py-2 text-[12px] text-danger"
          >
            {error}
          </div>
        )}

        {/* Device connection + Test push row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-line">
          <div className="flex items-center gap-2 text-[12px] text-muted">
            <Smartphone className="w-4 h-4 text-accent shrink-0" />
            <span>
              {isDeviceSubscribed
                ? 'This device is connected'
                : caps.needsIosHomeScreenInstall
                  ? 'Install to Home Screen to connect'
                  : 'This device is not connected'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isDeviceSubscribed ? (
              <button
                type="button"
                disabled={deviceBusy}
                onClick={() => void handleDisableOnDevice()}
                className="min-h-10 px-3 rounded-xl border border-line bg-elevated text-[12px] font-medium text-muted hover:text-ink transition-colors disabled:opacity-50"
              >
                Disconnect
              </button>
            ) : (
              <button
                type="button"
                disabled={
                  deviceBusy ||
                  caps.needsIosHomeScreenInstall ||
                  !caps.supported ||
                  !webPushConfigured
                }
                onClick={() => void handleEnableOnDevice()}
                className="min-h-10 px-3.5 rounded-xl bg-accent text-on-accent text-[12px] font-semibold transition-colors disabled:opacity-50"
              >
                {deviceBusy ? 'Connecting…' : 'Enable on This Device'}
              </button>
            )}

            <button
              type="button"
              disabled={testBusy || !isDeviceSubscribed || !webPushConfigured}
              onClick={() => void handleSendTest()}
              className="min-h-10 px-3.5 rounded-xl border border-line-strong bg-surface text-[12px] font-semibold text-ink hover:border-accent/60 inline-flex items-center gap-1.5 transition-colors disabled:opacity-45"
            >
              <Send className="w-3.5 h-3.5 text-accent" />
              <span>{testBusy ? 'Sending…' : 'Send Test'}</span>
            </button>
          </div>
        </div>

        {testFeedback && (
          <div
            className={`rounded-xl px-3 py-2 text-[12px] inline-flex items-center gap-1.5 ${
              testFeedback.tone === 'ok'
                ? 'bg-accent-tint text-positive border border-accent/25'
                : 'bg-danger/10 text-danger border border-danger/30'
            }`}
          >
            {testFeedback.tone === 'ok' ? (
              <Check className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{testFeedback.message}</span>
          </div>
        )}
      </section>

      {/* Timezone & Quiet Hours */}
      <section className="rounded-2xl bg-surface border border-line p-4 space-y-3.5">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-accent" />
          <h3 className="text-[13px] font-semibold text-ink">
            Timezone &amp; Quiet Hours
          </h3>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Notification timezone"
            value={prefs.timezone}
            onChange={(e) => updatePrefs({ timezone: e.target.value }, true)}
            className="flex-1 min-h-11 rounded-xl bg-elevated border border-line px-3 text-[13px] text-ink focus:outline-none focus:border-accent"
          >
            {timezoneOptions.map((tz) => (
              <option key={tz.value} value={tz.value}>
                {tz.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => updatePrefs({ timezone: detectBrowserTimezone() }, true)}
            className="min-h-11 px-3 rounded-xl border border-line bg-elevated text-[12px] font-medium text-muted hover:text-ink transition-colors shrink-0"
          >
            Auto-Detect
          </button>
        </div>

        <div className="pt-2 border-t border-line space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-ink">Quiet Hours</span>
            <ToggleSwitch
              checked={prefs.quiet_hours_enabled}
              label="Enable quiet hours"
              onChange={(next) => updatePrefs({ quiet_hours_enabled: next }, true)}
            />
          </div>

          {prefs.quiet_hours_enabled && (
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-muted">Start</span>
                <input
                  type="time"
                  value={prefs.quiet_hours_start}
                  onChange={(e) => updatePrefs({ quiet_hours_start: e.target.value })}
                  className="w-full min-h-11 rounded-xl bg-elevated border border-line px-3 text-[13px] text-ink tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-muted">End</span>
                <input
                  type="time"
                  value={prefs.quiet_hours_end}
                  onChange={(e) => updatePrefs({ quiet_hours_end: e.target.value })}
                  className="w-full min-h-11 rounded-xl bg-elevated border border-line px-3 text-[13px] text-ink tabular-nums"
                />
              </label>
            </div>
          )}
        </div>
      </section>

      {/* Individual Notification Controls */}
      <div className={`space-y-3 transition-opacity ${prefs.enabled ? '' : 'opacity-65'}`}>
        {/* 1. Meal Reminders */}
        <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Utensils className="w-4 h-4 text-accent shrink-0" />
              <div className="min-w-0">
                <h3 className="text-[13px] font-semibold text-ink">Meal Reminders</h3>
                <p className="text-[11px] text-muted tabular-nums">
                  Uses scheduled times on your {scheduledMealsList.length} saved meal
                  {scheduledMealsList.length === 1 ? '' : 's'}
                </p>
              </div>
            </div>
            <ToggleSwitch
              checked={prefs.meal_reminders_enabled}
              label="Enable meal reminders"
              onChange={(next) => updatePrefs({ meal_reminders_enabled: next }, true)}
            />
          </div>

          {prefs.meal_reminders_enabled && (
            <div className="space-y-3 pt-2 border-t border-line">
              <div className="flex flex-wrap gap-1.5">
                {MEAL_OFFSET_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updatePrefs({ meal_reminder_offset_minutes: opt.value }, true)}
                    className={`min-h-9 px-3 rounded-lg border text-[12px] font-medium transition-colors ${
                      prefs.meal_reminder_offset_minutes === opt.value
                        ? 'bg-accent text-on-accent border-accent font-semibold'
                        : 'bg-elevated border-line text-muted hover:text-ink'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] text-ink">Skip if already logged today</span>
                <ToggleSwitch
                  checked={prefs.meal_skip_if_logged}
                  label="Skip reminder if meal already logged"
                  onChange={(next) => updatePrefs({ meal_skip_if_logged: next }, true)}
                />
              </div>

              {scheduledMealsList.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-medium text-muted">
                    Per-meal alerts (tap to mute)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {scheduledMealsList.map(({ meal, schedule }) => {
                      const isMuted = prefs.muted_meal_ids.includes(meal.id);
                      const timeLabel = formatTimeShort(schedule.scheduled_time);
                      return (
                        <button
                          key={meal.id}
                          type="button"
                          onClick={() => toggleMutedMeal(meal.id)}
                          className={`min-h-9 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                            isMuted
                              ? 'bg-elevated border-line text-muted line-through'
                              : 'bg-accent-tint border-accent/30 text-ink'
                          }`}
                        >
                          {isMuted ? (
                            <VolumeX className="w-3 h-3 text-muted shrink-0" />
                          ) : (
                            <Volume2 className="w-3 h-3 text-accent shrink-0" />
                          )}
                          <span className="truncate max-w-[140px]">{meal.name}</span>
                          <span className="text-muted tabular-nums">
                            {timeLabel || MEAL_SLOT_LABELS[meal.meal_slot]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* 2. Daily Workout Split Reminder */}
        <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Dumbbell className="w-4 h-4 text-accent shrink-0" />
              <h3 className="text-[13px] font-semibold text-ink">
                Daily Split Reminder
              </h3>
            </div>
            <ToggleSwitch
              checked={prefs.split_reminder_enabled}
              label="Enable daily split reminder"
              onChange={(next) => updatePrefs({ split_reminder_enabled: next }, true)}
            />
          </div>

          {prefs.split_reminder_enabled && (
            <div className="space-y-2.5 pt-2 border-t border-line">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[12px] text-muted">Reminder time</span>
                <input
                  type="time"
                  aria-label="Daily split reminder time"
                  value={prefs.split_reminder_time}
                  onChange={(e) => updatePrefs({ split_reminder_time: e.target.value })}
                  className="min-h-10 rounded-xl bg-elevated border border-line px-3 text-[13px] text-ink tabular-nums"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] text-ink">Also notify on rest days</span>
                <ToggleSwitch
                  checked={prefs.split_include_rest_days}
                  label="Notify on rest days"
                  onChange={(next) => updatePrefs({ split_include_rest_days: next }, true)}
                />
              </div>
            </div>
          )}
        </section>

        {/* 3. Rest Timer Complete Alert */}
        <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Timer className="w-4 h-4 text-accent shrink-0" />
              <div className="min-w-0">
                <h3 className="text-[13px] font-semibold text-ink">
                  Rest Timer Complete
                </h3>
                <p className="text-[11px] text-muted">
                  Alerts when rest finishes in the background or locked screen
                </p>
              </div>
            </div>
            <ToggleSwitch
              checked={prefs.rest_timer_enabled}
              label="Enable rest timer complete alert"
              onChange={(next) => updatePrefs({ rest_timer_enabled: next }, true)}
            />
          </div>

          {prefs.rest_timer_enabled && prefs.quiet_hours_enabled && (
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-line">
              <span className="text-[12px] text-ink">Mute during quiet hours</span>
              <ToggleSwitch
                checked={prefs.rest_timer_respect_quiet_hours}
                label="Mute rest timer during quiet hours"
                onChange={(next) =>
                  updatePrefs({ rest_timer_respect_quiet_hours: next }, true)
                }
              />
            </div>
          )}
        </section>

        {/* 4. End-of-Day Logging Nudge */}
        <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Moon className="w-4 h-4 text-accent shrink-0" />
              <div className="min-w-0">
                <h3 className="text-[13px] font-semibold text-ink">
                  End-of-Day Logging Nudge
                </h3>
                <p className="text-[11px] text-muted tabular-nums">
                  Only if under {prefs.eod_nudge_min_kcal_percent}% of daily calories
                </p>
              </div>
            </div>
            <ToggleSwitch
              checked={prefs.eod_nudge_enabled}
              label="Enable end-of-day logging nudge"
              onChange={(next) => updatePrefs({ eod_nudge_enabled: next }, true)}
            />
          </div>

          {prefs.eod_nudge_enabled && (
            <div className="space-y-2.5 pt-2 border-t border-line">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[12px] text-muted">Check time</span>
                <input
                  type="time"
                  aria-label="End-of-day nudge time"
                  value={prefs.eod_nudge_time}
                  onChange={(e) => updatePrefs({ eod_nudge_time: e.target.value })}
                  className="min-h-10 rounded-xl bg-elevated border border-line px-3 text-[13px] text-ink tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-muted">
                  Nudge if below target
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {EOD_KCAL_THRESHOLDS.map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => updatePrefs({ eod_nudge_min_kcal_percent: pct }, true)}
                      className={`min-h-9 px-3 rounded-lg border text-[12px] tabular-nums transition-colors ${
                        prefs.eod_nudge_min_kcal_percent === pct
                          ? 'bg-accent text-on-accent border-accent font-semibold'
                          : 'bg-elevated border-line text-muted hover:text-ink'
                      }`}
                    >
                      &lt;{pct}%
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 5. Protein Target Check-In */}
        <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Flame className="w-4 h-4 text-accent shrink-0" />
              <div className="min-w-0">
                <h3 className="text-[13px] font-semibold text-ink">
                  Protein Target Check-In
                </h3>
                <p className="text-[11px] text-muted tabular-nums">
                  Only if under {prefs.protein_checkin_min_percent}% of daily protein
                </p>
              </div>
            </div>
            <ToggleSwitch
              checked={prefs.protein_checkin_enabled}
              label="Enable protein target check-in"
              onChange={(next) => updatePrefs({ protein_checkin_enabled: next }, true)}
            />
          </div>

          {prefs.protein_checkin_enabled && (
            <div className="space-y-2.5 pt-2 border-t border-line">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[12px] text-muted">Check time</span>
                <input
                  type="time"
                  aria-label="Protein check-in time"
                  value={prefs.protein_checkin_time}
                  onChange={(e) => updatePrefs({ protein_checkin_time: e.target.value })}
                  className="min-h-10 rounded-xl bg-elevated border border-line px-3 text-[13px] text-ink tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-muted">
                  Alert if below target
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {PROTEIN_THRESHOLDS.map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => updatePrefs({ protein_checkin_min_percent: pct }, true)}
                      className={`min-h-9 px-3 rounded-lg border text-[12px] tabular-nums transition-colors ${
                        prefs.protein_checkin_min_percent === pct
                          ? 'bg-accent text-on-accent border-accent font-semibold'
                          : 'bg-elevated border-line text-muted hover:text-ink'
                      }`}
                    >
                      &lt;{pct}%
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 6. Active Phase Review */}
        <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Calendar className="w-4 h-4 text-accent shrink-0" />
              <div className="min-w-0">
                <h3 className="text-[13px] font-semibold text-ink">
                  Active Phase Review
                </h3>
                <p className="text-[11px] text-muted truncate">
                  {activePhase
                    ? `Active: ${activePhase.name}`
                    : 'Sent only while a nutrition phase is active'}
                </p>
              </div>
            </div>
            <ToggleSwitch
              checked={prefs.phase_review_enabled}
              label="Enable active phase review"
              onChange={(next) => updatePrefs({ phase_review_enabled: next }, true)}
            />
          </div>

          {prefs.phase_review_enabled && (
            <div className="space-y-2.5 pt-2 border-t border-line">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex gap-1.5">
                  {(['weekly', 'biweekly'] as const).map((cad) => (
                    <button
                      key={cad}
                      type="button"
                      onClick={() => updatePrefs({ phase_review_cadence: cad }, true)}
                      className={`min-h-9 px-3 rounded-lg border text-[12px] font-medium transition-colors ${
                        prefs.phase_review_cadence === cad
                          ? 'bg-accent text-on-accent border-accent font-semibold'
                          : 'bg-elevated border-line text-muted hover:text-ink'
                      }`}
                    >
                      {cad === 'weekly' ? 'Weekly' : 'Every 2 weeks'}
                    </button>
                  ))}
                </div>

                <input
                  type="time"
                  aria-label="Phase review time"
                  value={prefs.phase_review_time}
                  onChange={(e) => updatePrefs({ phase_review_time: e.target.value })}
                  className="min-h-10 rounded-xl bg-elevated border border-line px-3 text-[13px] text-ink tabular-nums"
                />
              </div>

              <div className="grid grid-cols-7 gap-1">
                {WEEKDAY_ORDER.map((w) => (
                  <button
                    key={w.day}
                    type="button"
                    onClick={() => updatePrefs({ phase_review_weekday: w.day }, true)}
                    className={`min-h-9 rounded-lg border text-[11px] font-medium transition-colors ${
                      prefs.phase_review_weekday === w.day
                        ? 'bg-accent text-on-accent border-accent font-semibold'
                        : 'bg-elevated border-line text-muted hover:text-ink'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 7. Hydration Nudges */}
        <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Droplets className="w-4 h-4 text-accent shrink-0" />
              <div className="min-w-0">
                <h3 className="text-[13px] font-semibold text-ink">
                  Hydration Nudges
                </h3>
                <p className="text-[11px] text-muted tabular-nums">
                  Every {prefs.hydration_interval_minutes}m · {prefs.hydration_window_start}–
                  {prefs.hydration_window_end}
                  {prefs.hydration_daily_target_ml
                    ? ` · ${(prefs.hydration_daily_target_ml / 1000).toFixed(1)}L`
                    : ''}
                </p>
              </div>
            </div>
            <ToggleSwitch
              checked={prefs.hydration_enabled}
              label="Enable hydration nudges"
              onChange={(next) => updatePrefs({ hydration_enabled: next }, true)}
            />
          </div>

          {prefs.hydration_enabled && (
            <div className="space-y-3 pt-2 border-t border-line">
              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-muted">Interval</span>
                <div className="flex flex-wrap gap-1.5">
                  {HYDRATION_INTERVAL_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        updatePrefs({ hydration_interval_minutes: opt.value }, true)
                      }
                      className={`min-h-9 px-3 rounded-lg border text-[12px] tabular-nums transition-colors ${
                        prefs.hydration_interval_minutes === opt.value
                          ? 'bg-accent text-on-accent border-accent font-semibold'
                          : 'bg-elevated border-line text-muted hover:text-ink'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-muted">Window start</span>
                  <input
                    type="time"
                    value={prefs.hydration_window_start}
                    onChange={(e) =>
                      updatePrefs({ hydration_window_start: e.target.value })
                    }
                    className="w-full min-h-10 rounded-xl bg-elevated border border-line px-3 text-[13px] text-ink tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-muted">Window end</span>
                  <input
                    type="time"
                    value={prefs.hydration_window_end}
                    onChange={(e) =>
                      updatePrefs({ hydration_window_end: e.target.value })
                    }
                    className="w-full min-h-10 rounded-xl bg-elevated border border-line px-3 text-[13px] text-ink tabular-nums"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-muted">
                  Daily target reminder (optional)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {HYDRATION_TARGET_OPTIONS.map((opt) => (
                    <button
                      key={String(opt.value)}
                      type="button"
                      onClick={() =>
                        updatePrefs({ hydration_daily_target_ml: opt.value }, true)
                      }
                      className={`min-h-9 px-3 rounded-lg border text-[12px] tabular-nums transition-colors ${
                        prefs.hydration_daily_target_ml === opt.value
                          ? 'bg-accent text-on-accent border-accent font-semibold'
                          : 'bg-elevated border-line text-muted hover:text-ink'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
