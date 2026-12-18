'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import type { Meal, MealSchedule, NotificationPreferences } from '@/types/database';

export function useNotificationSettings(params: {
  userId: string;
  meals: Meal[];
  mealSchedules: MealSchedule[];
}) {
  const { userId, meals, mealSchedules } = params;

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

  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const requestIdRef = useRef(0);

  const reloadPreferences = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    setError(null);
    setReloadToken((n) => n + 1);
  }, []);

  useEffect(() => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10_000);

    const load = async () => {
      try {
        const [res, browserSub] = await Promise.all([
          fetch('/api/notifications/preferences', {
            cache: 'no-store',
            signal: controller.signal,
          }),
          getActiveBrowserPushSubscription().catch(() => null),
        ]);
        if (requestIdRef.current !== requestId) return;

        setCaps(detectBrowserPushCapabilities());
        setIsDeviceSubscribed(Boolean(browserSub));

        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          setLoadError(data.error || `Could not load notification preferences (${res.status}).`);
          return;
        }

        const data = (await res.json()) as {
          preferences: NotificationPreferences;
          hasSavedRow: boolean;
          activeDeviceCount: number;
          vapidPublicKey: string | null;
          webPushConfigured: boolean;
        };
        if (requestIdRef.current !== requestId) return;

        const detectedTz = detectBrowserTimezone();
        const loadedPrefs =
          !data.hasSavedRow && data.preferences.timezone === 'UTC' && detectedTz !== 'UTC'
            ? { ...data.preferences, timezone: detectedTz }
            : data.preferences;

        setPrefs(loadedPrefs);
        setActiveDeviceCount(data.activeDeviceCount ?? 0);
        setVapidPublicKey(data.vapidPublicKey ?? null);
        setWebPushConfigured(Boolean(data.webPushConfigured));
      } catch (err) {
        if (requestIdRef.current !== requestId) return;
        const isAbort = err instanceof Error && err.name === 'AbortError';
        setLoadError(
          isAbort
            ? 'Loading notification settings timed out. Check your connection and try again.'
            : 'Could not load notification preferences. Check your connection and try again.'
        );
      } finally {
        clearTimeout(timeoutId);
        if (requestIdRef.current === requestId) {
          setLoading(false);
        }
      }
    };

    void load();
    return () => {
      requestIdRef.current += 1;
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [reloadToken]);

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

  return {
    prefs,
    loading,
    loadError,
    saving,
    savedNotice,
    error,
    webPushConfigured,
    activeDeviceCount,
    isDeviceSubscribed,
    deviceBusy,
    testBusy,
    testFeedback,
    caps,
    timezoneOptions,
    scheduledMealsList,
    reloadPreferences,
    updatePrefs,
    handleEnableOnDevice,
    handleDisableOnDevice,
    handleMasterToggle,
    handleSendTest,
    toggleMutedMeal,
  };
}
