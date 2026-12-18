import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDefaultNotificationPreferences,
  detectBrowserPushCapabilities,
  normalizeNotificationPreferences,
} from '../src/lib/notifications.ts';
import {
  evaluateDueNotificationsForUser,
  getZonedClockParts,
  isWithinQuietHours,
} from '../src/lib/pushScheduler.ts';

function makeBaseInput(overrides = {}) {
  const userId = 'u-1';
  const prefs = {
    ...createDefaultNotificationPreferences(userId, 'Australia/Sydney'),
    enabled: true,
    ...(overrides.notificationPrefs ?? {}),
  };

  return {
    now: overrides.now ?? new Date('2026-12-18T00:05:00Z'), // 11:05 AEDT (Australia/Sydney, Friday)
    notificationPrefs: prefs,
    userPrefs: overrides.userPrefs ?? {
      user_id: userId,
      show_kg: true,
      show_lbs: false,
      primary_mass_unit: 'kg',
      show_kcal: true,
      show_kj: false,
      primary_energy_unit: 'kcal',
      nutrition_mode: 'meal_plan',
      daily_energy_target_kcal: 2500,
      daily_protein_target_g: 180,
      daily_carbs_target_g: 270,
      daily_fat_target_g: 75,
      custom_nutrients: [],
      created_at: '',
      updated_at: '',
    },
    splits: overrides.splits ?? [],
    splitExercises: overrides.splitExercises ?? [],
    meals: overrides.meals ?? [],
    mealIngredients: overrides.mealIngredients ?? [],
    foodItems: overrides.foodItems ?? [],
    mealSchedules: overrides.mealSchedules ?? [],
    nutritionLogs: overrides.nutritionLogs ?? [],
    activePhase: overrides.activePhase ?? null,
    windowMinutes: overrides.windowMinutes ?? 20,
  };
}

test('detectBrowserPushCapabilities detects iOS Safari outside standalone vs installed iOS PWA, Android, and desktop', () => {
  const iosSafari = detectBrowserPushCapabilities({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
    maxTouchPoints: 5,
    standalone: false,
    hasNotification: false,
    hasServiceWorker: true,
    hasPushManager: false,
  });
  assert.equal(iosSafari.isIos, true);
  assert.equal(iosSafari.isStandalone, false);
  assert.equal(iosSafari.needsIosHomeScreenInstall, true);
  assert.equal(iosSafari.supported, false);

  const iosPwa = detectBrowserPushCapabilities({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
    maxTouchPoints: 5,
    standalone: true,
    hasNotification: true,
    hasServiceWorker: true,
    hasPushManager: true,
    permission: 'default',
  });
  assert.equal(iosPwa.isIos, true);
  assert.equal(iosPwa.needsIosHomeScreenInstall, false);
  assert.equal(iosPwa.supported, true);
  assert.equal(iosPwa.platform, 'ios_pwa');

  const android = detectBrowserPushCapabilities({
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/125.0.0.0 Mobile Safari/537.36',
    maxTouchPoints: 5,
    standalone: false,
    hasNotification: true,
    hasServiceWorker: true,
    hasPushManager: true,
    permission: 'granted',
  });
  assert.equal(android.platform, 'android');
  assert.equal(android.supported, true);
  assert.equal(android.needsIosHomeScreenInstall, false);
});

test('getZonedClockParts and isWithinQuietHours handle Australia/Sydney DST and overnight quiet windows', () => {
  // 2026-12-17T21:10:00Z == 2026-12-18 08:10 AEDT (UTC+11, Friday = 5)
  const clock = getZonedClockParts(
    new Date('2026-12-17T21:10:00Z'),
    'Australia/Sydney'
  );
  assert.equal(clock.dateIso, '2026-12-18');
  assert.equal(clock.hour, 8);
  assert.equal(clock.minute, 10);
  assert.equal(clock.weekday, 5);

  // Overnight quiet hours 22:00 -> 07:00
  assert.equal(isWithinQuietHours(23 * 60 + 30, '22:00', '07:00'), true);
  assert.equal(isWithinQuietHours(6 * 60 + 15, '22:00', '07:00'), true);
  assert.equal(isWithinQuietHours(7 * 60, '22:00', '07:00'), false);
  assert.equal(isWithinQuietHours(21 * 60 + 59, '22:00', '07:00'), false);

  // Same-day quiet hours 13:00 -> 15:00
  assert.equal(isWithinQuietHours(13 * 60 + 30, '13:00', '15:00'), true);
  assert.equal(isWithinQuietHours(15 * 60, '13:00', '15:00'), false);
});

test('meal reminders honour meal scheduled_time, offset, muted_meal_ids, and skip_if_logged', () => {
  // 2026-12-17T21:50:00Z == 08:50 AEDT on 2026-12-18
  const now = new Date('2026-12-17T21:50:00Z');
  const meals = [
    {
      id: 'm-1',
      user_id: 'u-1',
      name: 'Oats & Whey',
      meal_slot: 'breakfast',
      notes: null,
      is_archived: false,
      created_at: '',
      updated_at: '',
    },
    {
      id: 'm-2',
      user_id: 'u-1',
      name: 'Muted Shake',
      meal_slot: 'breakfast',
      notes: null,
      is_archived: false,
      created_at: '',
      updated_at: '',
    },
  ];
  const schedules = [
    {
      id: 'ms-1',
      user_id: 'u-1',
      meal_id: 'm-1',
      recurrence_type: 'daily',
      weekdays: [],
      interval_value: 1,
      anchor_date: '2026-12-01',
      scheduled_time: '09:00:00',
      is_active: true,
      created_at: '',
      updated_at: '',
    },
    {
      id: 'ms-2',
      user_id: 'u-1',
      meal_id: 'm-2',
      recurrence_type: 'daily',
      weekdays: [],
      interval_value: 1,
      anchor_date: '2026-12-01',
      scheduled_time: '09:00:00',
      is_active: true,
      created_at: '',
      updated_at: '',
    },
  ];

  // With -15m offset, 09:00 meal fires at 08:45 -> 08:50 is inside the 20-min window!
  const due = evaluateDueNotificationsForUser(
    makeBaseInput({
      now,
      meals,
      mealSchedules: schedules,
      notificationPrefs: {
        meal_reminders_enabled: true,
        meal_reminder_offset_minutes: -15,
        meal_skip_if_logged: true,
        muted_meal_ids: ['m-2'],
      },
    })
  );

  assert.equal(due.length, 1);
  assert.equal(due[0].type, 'meal_reminder');
  assert.equal(due[0].eventKey, 'meal:m-1:2026-12-18');
  assert.equal(due[0].payload.url, '/nutrition');
  assert.match(due[0].payload.title, /Oats & Whey/);

  // Once m-1 is logged today, skip_if_logged suppresses the reminder
  const skipped = evaluateDueNotificationsForUser(
    makeBaseInput({
      now,
      meals,
      mealSchedules: schedules,
      nutritionLogs: [
        {
          id: 'nl-1',
          user_id: 'u-1',
          logged_date: '2026-12-18',
          logged_at: now.toISOString(),
          entry_type: 'meal_log',
          meal_id: 'm-1',
          food_item_id: null,
          label: 'Oats & Whey',
          servings: 1,
          energy_kcal: 550,
          protein_g: 42,
          carbs_g: 65,
          fat_g: 12,
          micros: {},
          is_estimated: false,
          notes: null,
          created_at: '',
        },
      ],
      notificationPrefs: {
        meal_reminders_enabled: true,
        meal_reminder_offset_minutes: -15,
        meal_skip_if_logged: true,
        muted_meal_ids: ['m-2'],
      },
    })
  );
  assert.equal(skipped.length, 0);
});

test('daily split reminder announces today split or rest day based on schedule and setting', () => {
  // 2026-12-17T21:05:00Z == 08:05 AEDT Friday (weekday 5)
  const now = new Date('2026-12-17T21:05:00Z');
  const fridaySplit = {
    id: 'sp-1',
    user_id: 'u-1',
    name: 'Upper A',
    accent_color: 'cyan',
    recurrence_type: 'weekdays',
    weekdays: [5],
    interval_value: 1,
    anchor_date: '2026-12-01',
    short_enabled: false,
    is_active: true,
    sort_order: 0,
    created_at: '',
    updated_at: '',
  };

  const withSplit = evaluateDueNotificationsForUser(
    makeBaseInput({
      now,
      splits: [fridaySplit],
      notificationPrefs: {
        split_reminder_enabled: true,
        split_reminder_time: '08:00',
        split_include_rest_days: true,
      },
    })
  );
  assert.equal(withSplit.length, 1);
  assert.equal(withSplit[0].type, 'split_reminder');
  assert.match(withSplit[0].payload.title, /Upper A/);
  assert.equal(withSplit[0].payload.url, '/workout');

  // Rest day when no split matches Friday
  const restDay = evaluateDueNotificationsForUser(
    makeBaseInput({
      now,
      splits: [{ ...fridaySplit, weekdays: [1, 3] }],
      notificationPrefs: {
        split_reminder_enabled: true,
        split_reminder_time: '08:00',
        split_include_rest_days: true,
      },
    })
  );
  assert.equal(restDay.length, 1);
  assert.equal(restDay[0].payload.title, 'Rest Day');
  assert.equal(restDay[0].payload.url, '/');

  // Rest day muted when split_include_rest_days = false
  const restMuted = evaluateDueNotificationsForUser(
    makeBaseInput({
      now,
      splits: [{ ...fridaySplit, weekdays: [1, 3] }],
      notificationPrefs: {
        split_reminder_enabled: true,
        split_reminder_time: '08:00',
        split_include_rest_days: false,
      },
    })
  );
  assert.equal(restMuted.length, 0);
});

test('protein check-in and end-of-day logging nudge only fire when behind target thresholds', () => {
  // 2026-12-18T07:05:00Z == 18:05 AEDT
  const sixPm = new Date('2026-12-18T07:05:00Z');
  const lowLog = [
    {
      id: 'nl-1',
      user_id: 'u-1',
      logged_date: '2026-12-18',
      logged_at: sixPm.toISOString(),
      entry_type: 'macro_log',
      meal_id: null,
      food_item_id: null,
      label: 'Lunch',
      servings: 1,
      energy_kcal: 900,
      protein_g: 80, // 44% of 180g target (< 65%)
      carbs_g: 90,
      fat_g: 25,
      micros: {},
      is_estimated: false,
      notes: null,
      created_at: '',
    },
  ];

  const proteinDue = evaluateDueNotificationsForUser(
    makeBaseInput({
      now: sixPm,
      nutritionLogs: lowLog,
      notificationPrefs: {
        protein_checkin_enabled: true,
        protein_checkin_time: '18:00',
        protein_checkin_min_percent: 65,
      },
    })
  );
  assert.equal(proteinDue.length, 1);
  assert.equal(proteinDue[0].type, 'protein_checkin');
  assert.match(proteinDue[0].payload.body, /100g protein left/);

  // Hit protein target -> no check-in alert
  const proteinMet = evaluateDueNotificationsForUser(
    makeBaseInput({
      now: sixPm,
      nutritionLogs: [{ ...lowLog[0], protein_g: 140 }], // 78% >= 65%
      notificationPrefs: {
        protein_checkin_enabled: true,
        protein_checkin_time: '18:00',
        protein_checkin_min_percent: 65,
      },
    })
  );
  assert.equal(proteinMet.length, 0);

  // End-of-day at 20:35 AEDT (09:35Z): 900/2500 kcal (36% < 70%) -> fires
  const eodTime = new Date('2026-12-18T09:35:00Z');
  const eodDue = evaluateDueNotificationsForUser(
    makeBaseInput({
      now: eodTime,
      nutritionLogs: lowLog,
      notificationPrefs: {
        eod_nudge_enabled: true,
        eod_nudge_time: '20:30',
        eod_nudge_min_kcal_percent: 70,
      },
    })
  );
  assert.equal(eodDue.length, 1);
  assert.equal(eodDue[0].type, 'eod_nudge');

  // If 2100/2500 kcal logged (84% >= 70%) -> stays silent
  const eodMet = evaluateDueNotificationsForUser(
    makeBaseInput({
      now: eodTime,
      nutritionLogs: [{ ...lowLog[0], energy_kcal: 2100 }],
      notificationPrefs: {
        eod_nudge_enabled: true,
        eod_nudge_time: '20:30',
        eod_nudge_min_kcal_percent: 70,
      },
    })
  );
  assert.equal(eodMet.length, 0);
});

test('active phase review fires ONLY when a nutrition phase is active and matches cadence', () => {
  // 2026-12-17T22:35:00Z == 09:35 AEDT Friday (weekday 5)
  const now = new Date('2026-12-17T22:35:00Z');
  const activePhase = {
    id: 'ph-1',
    user_id: 'u-1',
    name: 'Lean Bulk',
    phase_type: 'lean_bulk',
    start_date: '2026-12-04', // exactly 14 days earlier -> weekIndex = 2 (matches biweekly too)
    duration_weeks: 16,
    end_date: '2027-03-26',
    status: 'active',
    paused_at: null,
    target_kcal: 2800,
    target_protein_g: 185,
    target_carbs_g: 340,
    target_fat_g: 75,
    ramp_step_kcal: null,
    ramp_target_kcal: null,
    queued_next_phase: null,
    created_at: '',
  };

  // No active phase -> NEVER fires
  const noPhase = evaluateDueNotificationsForUser(
    makeBaseInput({
      now,
      activePhase: null,
      notificationPrefs: {
        phase_review_enabled: true,
        phase_review_weekday: 5,
        phase_review_time: '09:30',
      },
    })
  );
  assert.equal(noPhase.length, 0);

  // Active phase matching weekday & biweekly cadence -> fires
  const withPhase = evaluateDueNotificationsForUser(
    makeBaseInput({
      now,
      activePhase,
      notificationPrefs: {
        phase_review_enabled: true,
        phase_review_cadence: 'biweekly',
        phase_review_weekday: 5,
        phase_review_time: '09:30',
      },
    })
  );
  assert.equal(withPhase.length, 1);
  assert.equal(withPhase[0].type, 'phase_review');
  assert.match(withPhase[0].payload.title, /Lean Bulk Review/);
});

test('hydration nudges respect active window, interval slots, optional target, quiet hours, and master toggle', () => {
  // 2026-12-17T23:05:00Z == 10:05 AEDT (slot 1 for 08:00 start with 120m interval -> 10:00)
  const tenAm = new Date('2026-12-17T23:05:00Z');
  const due = evaluateDueNotificationsForUser(
    makeBaseInput({
      now: tenAm,
      notificationPrefs: {
        hydration_enabled: true,
        hydration_interval_minutes: 120,
        hydration_window_start: '08:00',
        hydration_window_end: '20:00',
        hydration_daily_target_ml: 3000,
      },
    })
  );
  assert.equal(due.length, 1);
  assert.equal(due[0].type, 'hydration');
  assert.equal(due[0].eventKey, 'hydration:2026-12-18:s1');
  assert.match(due[0].payload.body, /3L/);

  // Outside active window (22:05 AEDT) -> silent
  const tenPm = new Date('2026-12-18T11:05:00Z');
  const outside = evaluateDueNotificationsForUser(
    makeBaseInput({
      now: tenPm,
      notificationPrefs: {
        hydration_enabled: true,
        hydration_interval_minutes: 120,
        hydration_window_start: '08:00',
        hydration_window_end: '20:00',
      },
    })
  );
  assert.equal(outside.length, 0);

  // Master toggle disabled -> returns []
  const masterOff = evaluateDueNotificationsForUser(
    makeBaseInput({
      now: tenAm,
      notificationPrefs: {
        enabled: false,
        hydration_enabled: true,
      },
    })
  );
  assert.equal(masterOff.length, 0);
});

test('normalizeNotificationPreferences safely clamps out-of-range inputs and invalid timezones', () => {
  const normalized = normalizeNotificationPreferences(
    {
      timezone: 'Not/A_Real_Zone',
      meal_reminder_offset_minutes: 999,
      eod_nudge_min_kcal_percent: -50,
      protein_checkin_min_percent: 500,
      hydration_interval_minutes: 5,
      hydration_daily_target_ml: 999999,
      split_reminder_time: 'bad-time',
    },
    'u-1',
    'Australia/Sydney'
  );
  assert.equal(normalized.timezone, 'Australia/Sydney');
  assert.equal(normalized.meal_reminder_offset_minutes, 60);
  assert.equal(normalized.eod_nudge_min_kcal_percent, 10);
  assert.equal(normalized.protein_checkin_min_percent, 100);
  assert.equal(normalized.hydration_interval_minutes, 30);
  assert.equal(normalized.hydration_daily_target_ml, 10000);
  assert.equal(normalized.split_reminder_time, '08:00');
});
