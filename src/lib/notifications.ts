import type {
  NotificationPreferences,
  PhaseReviewCadence,
  PushPlatform,
} from '../types/database';

export const NOTIFICATION_ICON_URL = '/icons/icon-192.png?v=8';
export const NOTIFICATION_BADGE_URL = '/icons/badge-72.png';

export const COMMON_TIMEZONES: Array<{ value: string; label: string }> = [
  { value: 'Australia/Sydney', label: 'Sydney (AEST/AEDT)' },
  { value: 'Australia/Melbourne', label: 'Melbourne (AEST/AEDT)' },
  { value: 'Australia/Brisbane', label: 'Brisbane (AEST)' },
  { value: 'Australia/Adelaide', label: 'Adelaide (ACST/ACDT)' },
  { value: 'Australia/Perth', label: 'Perth (AWST)' },
  { value: 'Pacific/Auckland', label: 'Auckland (NZST/NZDT)' },
  { value: 'Asia/Singapore', label: 'Singapore (SGT)' },
  { value: 'Asia/Tokyo', label: 'Tokyo (JST)' },
  { value: 'Asia/Kolkata', label: 'India (IST)' },
  { value: 'Asia/Dubai', label: 'Dubai (GST)' },
  { value: 'Europe/London', label: 'London (GMT/BST)' },
  { value: 'Europe/Berlin', label: 'Central Europe (CET/CEST)' },
  { value: 'America/New_York', label: 'US Eastern (ET)' },
  { value: 'America/Chicago', label: 'US Central (CT)' },
  { value: 'America/Denver', label: 'US Mountain (MT)' },
  { value: 'America/Los_Angeles', label: 'US Pacific (PT)' },
  { value: 'UTC', label: 'UTC' },
];

export function isValidTimeHHMM(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(value.trim());
}

export function isValidIanaTimezone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || !tz.trim()) return false;
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz.trim() }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function detectBrowserTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (isValidIanaTimezone(tz)) return tz;
  } catch {
    // fallback
  }
  return 'UTC';
}

export function createDefaultNotificationPreferences(
  userId: string,
  timezone = 'UTC'
): NotificationPreferences {
  const safeTz = isValidIanaTimezone(timezone) ? timezone : 'UTC';
  return {
    user_id: userId,
    enabled: false,
    timezone: safeTz,
    quiet_hours_enabled: false,
    quiet_hours_start: '22:00',
    quiet_hours_end: '07:00',

    meal_reminders_enabled: false,
    meal_reminder_offset_minutes: 0,
    meal_skip_if_logged: true,
    muted_meal_ids: [],

    split_reminder_enabled: false,
    split_reminder_time: '08:00',
    split_include_rest_days: true,

    rest_timer_enabled: false,
    rest_timer_respect_quiet_hours: false,

    eod_nudge_enabled: false,
    eod_nudge_time: '20:30',
    eod_nudge_min_kcal_percent: 70,

    protein_checkin_enabled: false,
    protein_checkin_time: '18:00',
    protein_checkin_min_percent: 65,

    phase_review_enabled: false,
    phase_review_cadence: 'weekly',
    phase_review_weekday: 0,
    phase_review_time: '09:30',

    hydration_enabled: false,
    hydration_interval_minutes: 120,
    hydration_window_start: '08:00',
    hydration_window_end: '20:00',
    hydration_daily_target_ml: null,
  };
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function normalizeNotificationPreferences(
  raw: Partial<NotificationPreferences> | null | undefined,
  userId: string,
  fallbackTimezone = 'UTC'
): NotificationPreferences {
  const defaults = createDefaultNotificationPreferences(userId, fallbackTimezone);
  if (!raw) return defaults;

  const cadence: PhaseReviewCadence =
    raw.phase_review_cadence === 'biweekly' ? 'biweekly' : 'weekly';

  const mutedMeals = Array.isArray(raw.muted_meal_ids)
    ? Array.from(
        new Set(
          raw.muted_meal_ids.filter(
            (id): id is string => typeof id === 'string' && id.trim().length > 0
          )
        )
      )
    : [];

  const rawHydrationTarget =
    raw.hydration_daily_target_ml === null || raw.hydration_daily_target_ml === undefined
      ? null
      : clampInt(raw.hydration_daily_target_ml, 500, 10000, 3000);

  return {
    user_id: raw.user_id ?? userId,
    enabled: Boolean(raw.enabled),
    timezone: isValidIanaTimezone(raw.timezone) ? raw.timezone.trim() : defaults.timezone,
    quiet_hours_enabled: Boolean(raw.quiet_hours_enabled),
    quiet_hours_start: isValidTimeHHMM(raw.quiet_hours_start)
      ? raw.quiet_hours_start.trim()
      : defaults.quiet_hours_start,
    quiet_hours_end: isValidTimeHHMM(raw.quiet_hours_end)
      ? raw.quiet_hours_end.trim()
      : defaults.quiet_hours_end,

    meal_reminders_enabled: Boolean(raw.meal_reminders_enabled),
    meal_reminder_offset_minutes: clampInt(raw.meal_reminder_offset_minutes, -60, 60, 0),
    meal_skip_if_logged:
      raw.meal_skip_if_logged === undefined ? true : Boolean(raw.meal_skip_if_logged),
    muted_meal_ids: mutedMeals,

    split_reminder_enabled: Boolean(raw.split_reminder_enabled),
    split_reminder_time: isValidTimeHHMM(raw.split_reminder_time)
      ? raw.split_reminder_time.trim()
      : defaults.split_reminder_time,
    split_include_rest_days:
      raw.split_include_rest_days === undefined
        ? true
        : Boolean(raw.split_include_rest_days),

    rest_timer_enabled: Boolean(raw.rest_timer_enabled),
    rest_timer_respect_quiet_hours: Boolean(raw.rest_timer_respect_quiet_hours),

    eod_nudge_enabled: Boolean(raw.eod_nudge_enabled),
    eod_nudge_time: isValidTimeHHMM(raw.eod_nudge_time)
      ? raw.eod_nudge_time.trim()
      : defaults.eod_nudge_time,
    eod_nudge_min_kcal_percent: clampInt(raw.eod_nudge_min_kcal_percent, 10, 100, 70),

    protein_checkin_enabled: Boolean(raw.protein_checkin_enabled),
    protein_checkin_time: isValidTimeHHMM(raw.protein_checkin_time)
      ? raw.protein_checkin_time.trim()
      : defaults.protein_checkin_time,
    protein_checkin_min_percent: clampInt(raw.protein_checkin_min_percent, 10, 100, 65),

    phase_review_enabled: Boolean(raw.phase_review_enabled),
    phase_review_cadence: cadence,
    phase_review_weekday: clampInt(raw.phase_review_weekday, 0, 6, 0),
    phase_review_time: isValidTimeHHMM(raw.phase_review_time)
      ? raw.phase_review_time.trim()
      : defaults.phase_review_time,

    hydration_enabled: Boolean(raw.hydration_enabled),
    hydration_interval_minutes: clampInt(raw.hydration_interval_minutes, 30, 480, 120),
    hydration_window_start: isValidTimeHHMM(raw.hydration_window_start)
      ? raw.hydration_window_start.trim()
      : defaults.hydration_window_start,
    hydration_window_end: isValidTimeHHMM(raw.hydration_window_end)
      ? raw.hydration_window_end.trim()
      : defaults.hydration_window_end,
    hydration_daily_target_ml: rawHydrationTarget,

    created_at: raw.created_at,
    updated_at: raw.updated_at,
  };
}

export const MAX_PUSH_ENDPOINT_LENGTH = 2048;
export const MAX_PUSH_P256DH_LENGTH = 256;
export const MAX_PUSH_AUTH_LENGTH = 128;

export const NOTIFICATION_PREF_KEYS = [
  'enabled',
  'timezone',
  'quiet_hours_enabled',
  'quiet_hours_start',
  'quiet_hours_end',
  'meal_reminders_enabled',
  'meal_reminder_offset_minutes',
  'meal_skip_if_logged',
  'muted_meal_ids',
  'split_reminder_enabled',
  'split_reminder_time',
  'split_include_rest_days',
  'rest_timer_enabled',
  'rest_timer_respect_quiet_hours',
  'eod_nudge_enabled',
  'eod_nudge_time',
  'eod_nudge_min_kcal_percent',
  'protein_checkin_enabled',
  'protein_checkin_time',
  'protein_checkin_min_percent',
  'phase_review_enabled',
  'phase_review_cadence',
  'phase_review_weekday',
  'phase_review_time',
  'hydration_enabled',
  'hydration_interval_minutes',
  'hydration_window_start',
  'hydration_window_end',
  'hydration_daily_target_ml',
] as const satisfies ReadonlyArray<keyof NotificationPreferences>;

type NotificationPrefKey = (typeof NOTIFICATION_PREF_KEYS)[number];

/**
 * Normalizes ONLY the preference fields explicitly supplied in `body` so
 * concurrent partial PUT requests can update Postgres columns atomically
 * without read-modify-write overwrites.
 */
export function buildNotificationPreferencesPatch(
  body: Record<string, unknown>,
  userId: string,
  fallbackTimezone = 'UTC'
): Partial<Pick<NotificationPreferences, NotificationPrefKey>> {
  const normalized = normalizeNotificationPreferences(
    body as Partial<NotificationPreferences>,
    userId,
    fallbackTimezone
  );
  const patch: Record<string, unknown> = {};
  for (const key of NOTIFICATION_PREF_KEYS) {
    if (Object.prototype.hasOwnProperty.call(body, key) && body[key] !== undefined) {
      patch[key] = normalized[key];
    }
  }
  return patch as Partial<Pick<NotificationPreferences, NotificationPrefKey>>;
}

export function isValidPushEndpoint(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_PUSH_ENDPOINT_LENGTH) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validatePushSubscriptionInput(body: unknown):
  | {
      ok: true;
      endpoint: string;
      p256dh: string;
      auth: string;
    }
  | { ok: false; error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Invalid subscription payload.' };
  }
  const obj = body as Record<string, unknown>;
  const endpoint = typeof obj.endpoint === 'string' ? obj.endpoint.trim() : '';
  const p256dh = typeof obj.p256dh === 'string' ? obj.p256dh.trim() : '';
  const auth = typeof obj.auth === 'string' ? obj.auth.trim() : '';

  if (!isValidPushEndpoint(endpoint)) {
    return { ok: false, error: 'Invalid Web Push endpoint URL.' };
  }
  if (!p256dh || p256dh.length > MAX_PUSH_P256DH_LENGTH) {
    return { ok: false, error: 'Invalid Web Push p256dh key.' };
  }
  if (!auth || auth.length > MAX_PUSH_AUTH_LENGTH) {
    return { ok: false, error: 'Invalid Web Push auth secret.' };
  }

  return { ok: true, endpoint, p256dh, auth };
}

export function validateUnsubscribeInput(body: unknown):
  | { ok: true; mode: 'single'; endpoint: string }
  | { ok: true; mode: 'by_id'; id: string }
  | { ok: true; mode: 'others'; keepEndpoint: string }
  | { ok: true; mode: 'all' }
  | { ok: false; error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      ok: false,
      error: 'Provide a subscription endpoint or set all: true to remove all devices.',
    };
  }
  const obj = body as Record<string, unknown>;
  if (obj.all === true) {
    return { ok: true, mode: 'all' };
  }
  if (obj.others === true) {
    const keepEndpoint =
      typeof obj.keepEndpoint === 'string' ? obj.keepEndpoint.trim() : '';
    if (!isValidPushEndpoint(keepEndpoint)) {
      return {
        ok: false,
        error: 'Provide a valid keepEndpoint to remove other devices.',
      };
    }
    return { ok: true, mode: 'others', keepEndpoint };
  }
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  if (id) {
    if (id.length > 128) {
      return { ok: false, error: 'Invalid subscription id.' };
    }
    return { ok: true, mode: 'by_id', id };
  }
  const endpoint = typeof obj.endpoint === 'string' ? obj.endpoint.trim() : '';
  if (!endpoint) {
    return {
      ok: false,
      error: 'Provide a subscription endpoint or set all: true to remove all devices.',
    };
  }
  if (!isValidPushEndpoint(endpoint)) {
    return { ok: false, error: 'Invalid Web Push endpoint URL.' };
  }
  return { ok: true, mode: 'single', endpoint };
}

/* ------------------------------------------------------------------ */
/* Browser capability & iOS 16.4+ PWA standalone detection            */
/* ------------------------------------------------------------------ */

export interface BrowserPushCapabilities {
  isIos: boolean;
  isStandalone: boolean;
  needsIosHomeScreenInstall: boolean;
  supported: boolean;
  platform: PushPlatform;
  permission: NotificationPermission | 'unsupported';
}

export function detectBrowserPushCapabilities(env?: {
  userAgent?: string;
  maxTouchPoints?: number;
  standalone?: boolean;
  hasNotification?: boolean;
  hasServiceWorker?: boolean;
  hasPushManager?: boolean;
  permission?: NotificationPermission;
}): BrowserPushCapabilities {
  if (typeof window === 'undefined' && !env) {
    return {
      isIos: false,
      isStandalone: false,
      needsIosHomeScreenInstall: false,
      supported: false,
      platform: 'web',
      permission: 'unsupported',
    };
  }

  const ua = env?.userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const maxTouchPoints =
    env?.maxTouchPoints ?? (typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0);

  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);

  const isStandalone =
    env?.standalone !== undefined
      ? env.standalone
      : (typeof window !== 'undefined' &&
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(display-mode: standalone)').matches) ||
        (typeof navigator !== 'undefined' &&
          Boolean((navigator as Navigator & { standalone?: boolean }).standalone));

  const needsIosHomeScreenInstall = isIos && !isStandalone;

  const hasNotification =
    env?.hasNotification ?? (typeof window !== 'undefined' && 'Notification' in window);
  const hasServiceWorker =
    env?.hasServiceWorker ??
    (typeof navigator !== 'undefined' && 'serviceWorker' in navigator);
  const hasPushManager =
    env?.hasPushManager ?? (typeof window !== 'undefined' && 'PushManager' in window);

  const supported =
    hasNotification && hasServiceWorker && hasPushManager && !needsIosHomeScreenInstall;

  const platform: PushPlatform = isIos
    ? 'ios_pwa'
    : isAndroid
      ? 'android'
      : ua
        ? 'desktop'
        : 'web';

  const permission: NotificationPermission | 'unsupported' = hasNotification
    ? env?.permission ?? (typeof Notification !== 'undefined' ? Notification.permission : 'default')
    : 'unsupported';

  return {
    isIos,
    isStandalone,
    needsIosHomeScreenInstall,
    supported,
    platform,
    permission,
  };
}

export function sanitizeVapidPublicKey(raw: string): string {
  return raw.replace(/[\s'"]/g, '');
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const cleaned = sanitizeVapidPublicKey(base64String).replace(/=+$/, '');
  const padding = '='.repeat((4 - (cleaned.length % 4)) % 4);
  const base64 = (cleaned + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData =
    typeof window !== 'undefined'
      ? window.atob(base64)
      : Buffer.from(base64, 'base64').toString('binary');
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function getReadableDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Browser';
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return 'iPhone Home Screen';
  if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) {
    return 'iPad Home Screen';
  }
  if (/Android/i.test(ua)) return 'Android Browser';
  if (/Mac/i.test(ua)) return 'Mac Browser';
  if (/Windows/i.test(ua)) return 'Windows Browser';
  if (/Linux/i.test(ua)) return 'Linux Browser';
  return 'Web Browser';
}

/* ------------------------------------------------------------------ */
/* Client-side Push Subscription & Rest Timer Helpers                 */
/* ------------------------------------------------------------------ */

export async function getActiveBrowserPushSubscription(): Promise<PushSubscription | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    const sw = navigator.serviceWorker;
    const regPromise =
      typeof sw.getRegistration === 'function' ? sw.getRegistration() : sw.ready;
    const reg = await Promise.race<ServiceWorkerRegistration | undefined>([
      regPromise,
      new Promise<undefined>((resolve) => {
        timer = setTimeout(() => resolve(undefined), 2500);
      }),
    ]);
    if (!reg || !reg.pushManager) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface ActivePushDevice {
  id: string;
  endpoint: string;
  platform: PushPlatform;
  device_label: string | null;
  last_success_at: string | null;
  created_at?: string;
}

/**
 * Must ONLY be called inside a direct user click/tap handler (required by iOS Safari & Chrome).
 */
export async function subscribeDeviceToPush(vapidPublicKey: string): Promise<{
  ok: boolean;
  error?: string;
  endpoint?: string;
  activeDeviceCount?: number;
  devices?: ActivePushDevice[];
}> {
  const caps = detectBrowserPushCapabilities();
  if (caps.needsIosHomeScreenInstall) {
    return {
      ok: false,
      error: 'Add COACH to your iPhone Home Screen first, then enable notifications from the installed app.',
    };
  }
  if (!caps.supported) {
    return {
      ok: false,
      error: 'Web Push notifications are not supported in this browser.',
    };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') {
    return {
      ok: false,
      error:
        permission === 'denied'
          ? 'Notifications are blocked for COACH. Allow them in your browser or device settings.'
          : 'Notification permission was not granted.',
    };
  }

  try {
    const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    const readyReg = await navigator.serviceWorker.ready;
    const targetReg = readyReg ?? registration;

    const rawKey = typeof vapidPublicKey === 'string' ? vapidPublicKey : '';
    const cleanedKey = sanitizeVapidPublicKey(rawKey);
    const keyPreview =
      cleanedKey.length > 12
        ? `${cleanedKey.slice(0, 6)}...${cleanedKey.slice(-6)}`
        : cleanedKey || '(empty)';

    let applicationServerKey: Uint8Array<ArrayBuffer>;
    try {
      applicationServerKey = urlBase64ToUint8Array(cleanedKey);
    } catch {
      return {
        ok: false,
        error: `Invalid VAPID public key encoding (${keyPreview}, rawLen=${rawKey.length}, len=${cleanedKey.length}).`,
      };
    }

    const firstByte =
      applicationServerKey.length > 0
        ? `0x${applicationServerKey[0].toString(16).padStart(2, '0')}`
        : 'none';

    if (
      applicationServerKey.byteOffset !== 0 ||
      applicationServerKey.byteLength !== 65 ||
      applicationServerKey[0] !== 0x04
    ) {
      return {
        ok: false,
        error: `Invalid P-256 VAPID public key (${keyPreview}, len=${cleanedKey.length}, byteLength=${applicationServerKey.byteLength}, byteOffset=${applicationServerKey.byteOffset}, firstByte=${firstByte}; expected 65 bytes starting with 0x04).`,
      };
    }

    let importKeySucceeded = false;
    if (typeof crypto !== 'undefined' && crypto.subtle?.importKey) {
      try {
        await crypto.subtle.importKey(
          'raw',
          applicationServerKey,
          { name: 'ECDSA', namedCurve: 'P-256' },
          false,
          []
        );
        importKeySucceeded = true;
      } catch (cryptoErr) {
        const msg =
          cryptoErr instanceof Error ? cryptoErr.message : String(cryptoErr);
        return {
          ok: false,
          error: `Web Crypto P-256 importKey failed: ${msg} (${keyPreview}, len=${cleanedKey.length}, byteLength=${applicationServerKey.byteLength}, firstByte=${firstByte}).`,
        };
      }
    }

    const keyTypeLabel =
      applicationServerKey instanceof Uint8Array
        ? 'Uint8Array'
        : typeof applicationServerKey;

    let sub = await targetReg.pushManager.getSubscription();
    if (!sub) {
      try {
        sub = await targetReg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey,
        });
      } catch (subErr) {
        const subMsg =
          subErr instanceof Error ? subErr.message : 'pushManager.subscribe failed';
        return {
          ok: false,
          error: `${subMsg} [key=${keyPreview}, len=${cleanedKey.length}, byteLength=${applicationServerKey.byteLength}, byteOffset=${applicationServerKey.byteOffset}, firstByte=${firstByte}, importKey=${importKeySucceeded ? 'ok' : 'skipped'}, type=${keyTypeLabel}]`,
        };
      }
    }

    const json = sub.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
      return { ok: false, error: 'Browser returned an incomplete push subscription.' };
    }

    const res = await fetch('/api/notifications/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpoint: json.endpoint,
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
        platform: caps.platform,
        deviceLabel: getReadableDeviceLabel(),
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      activeDeviceCount?: number;
      devices?: ActivePushDevice[];
    };

    if (!res.ok) {
      return {
        ok: false,
        error: data.error || 'Could not save push subscription.',
      };
    }

    return {
      ok: true,
      endpoint: json.endpoint,
      activeDeviceCount: data.activeDeviceCount,
      devices: data.devices,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to enable push notifications.',
    };
  }
}

export async function unsubscribeDeviceFromPush(): Promise<{
  ok: boolean;
  error?: string;
  activeDeviceCount?: number;
  devices?: ActivePushDevice[];
}> {
  try {
    const sub = await getActiveBrowserPushSubscription();
    const endpoint = sub?.endpoint;
    if (sub) {
      await sub.unsubscribe().catch(() => {});
    }
    if (endpoint) {
      const res = await fetch('/api/notifications/subscribe', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        return {
          ok: false,
          error: data.error || 'Failed to unsubscribe device.',
        };
      }
      const data = (await res.json().catch(() => ({}))) as {
        activeDeviceCount?: number;
        devices?: ActivePushDevice[];
      };
      return {
        ok: true,
        activeDeviceCount: data.activeDeviceCount,
        devices: data.devices,
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to unsubscribe device.',
    };
  }
}

export async function scheduleRestTimerPush(params: {
  endsAtMs: number;
  exerciseName: string;
  nextSetLabel: string;
}): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    await fetch('/api/notifications/rest-timer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'schedule',
        endsAtMs: params.endsAtMs,
        exerciseName: params.exerciseName,
        nextSetLabel: params.nextSetLabel,
      }),
      keepalive: true,
    });
  } catch {
    // Non-fatal (offline or notifications disabled)
  }
}

export async function cancelRestTimerPush(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    await fetch('/api/notifications/rest-timer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'cancel' }),
      keepalive: true,
    });
  } catch {
    // Non-fatal
  }
}

export async function scheduleCardioTimerPush(params: {
  endsAtMs: number;
  summary: string;
}): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    await fetch('/api/notifications/cardio-timer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'schedule',
        endsAtMs: params.endsAtMs,
        summary: params.summary,
      }),
      keepalive: true,
    });
  } catch {
    // Non-fatal (offline or notifications disabled)
  }
}

export async function cancelCardioTimerPush(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    await fetch('/api/notifications/cardio-timer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'cancel' }),
      keepalive: true,
    });
  } catch {
    // Non-fatal
  }
}
