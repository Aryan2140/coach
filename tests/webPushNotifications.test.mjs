import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  createDefaultNotificationPreferences,
  detectBrowserPushCapabilities,
  normalizeNotificationPreferences,
} from '../src/lib/notifications.ts';
import {
  COMMON_HYDRATION_MESSAGES,
  FUNNY_HYDRATION_MESSAGES,
  computePushTtlSeconds,
  evaluateDueNotificationsForUser,
  formatSplitReminderTitle,
  getZonedClockParts,
  isTimeWindowHit,
  isWithinQuietHours,
  pickHydrationMessage,
  sanitizePushTopic,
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
    exercises: overrides.exercises,
    historyByExercise: overrides.historyByExercise,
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

  const foodItems = [
    {
      id: 'fi-1',
      user_id: 'u-1',
      name: 'Oats & Whey',
      brand: null,
      serving_size: 1,
      serving_unit: 'serving',
      energy_kcal: 550,
      protein_g: 42,
      carbs_g: 65,
      fat_g: 12,
      micros: {},
      barcode: null,
      is_archived: false,
      created_at: '',
      updated_at: '',
    },
  ];
  const mealIngredients = [
    {
      id: 'mi-1',
      user_id: 'u-1',
      meal_id: 'm-1',
      food_item_id: 'fi-1',
      quantity: 1,
      sort_order: 0,
      created_at: '',
    },
  ];

  // With -15m offset, 09:00 meal fires at 08:45 -> 08:50 is inside the 20-min window!
  const due = evaluateDueNotificationsForUser(
    makeBaseInput({
      now,
      meals,
      mealIngredients,
      foodItems,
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
  assert.equal(due[0].payload.title, 'Oats & Whey');
  assert.equal(due[0].payload.body, '550 kcal · 42P 65C 12F');
  assert.doesNotMatch(due[0].payload.body, /Tap to/i);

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
  assert.equal(withSplit[0].payload.title, 'Upper A Day');
  assert.equal(withSplit[0].payload.url, '/workout');

  assert.equal(formatSplitReminderTitle('Posterior'), 'Posterior Day');
  assert.equal(formatSplitReminderTitle('Leg Day'), 'Leg Day');

  // With exercise history, split reminder shows succinct Coach AI goal
  const withCoachGoal = evaluateDueNotificationsForUser(
    makeBaseInput({
      now,
      splits: [{ ...fridaySplit, id: 'sp-post', name: 'Posterior' }],
      splitExercises: [
        {
          id: 'se-1',
          user_id: 'u-1',
          split_id: 'sp-post',
          exercise_id: 'ex-lat',
          target_sets: 3,
          short_target_sets: 2,
          include_in_short: true,
          rep_min: 8,
          rep_max: 12,
          weight_step_kg: 2.5,
          sort_order: 0,
          is_active: true,
          created_at: '',
        },
      ],
      exercises: [
        {
          id: 'ex-lat',
          user_id: null,
          name: 'Lat Pulldown',
          primary_muscle: 'Back',
          secondary_muscles: ['Biceps'],
          equipment: 'Cable',
          movement_pattern: 'Pull',
          notes: null,
          created_at: '',
        },
      ],
      historyByExercise: {
        'ex-lat': [
          {
            workoutLogId: 'wl-1',
            startedAt: '2026-12-11T08:00:00Z',
            sets: [
              { setNumber: 1, weightKg: 60, reps: 10, isEstimated: false },
              { setNumber: 2, weightKg: 60, reps: 10, isEstimated: false },
              { setNumber: 3, weightKg: 60, reps: 10, isEstimated: false },
            ],
          },
        ],
      },
      notificationPrefs: {
        split_reminder_enabled: true,
        split_reminder_time: '08:00',
        split_include_rest_days: true,
      },
    })
  );
  assert.equal(withCoachGoal.length, 1);
  assert.equal(withCoachGoal[0].payload.title, 'Posterior Day');
  assert.equal(withCoachGoal[0].payload.body, 'Push for 1 extra rep on Lat Pulldown.');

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
  assert.equal(proteinDue[0].payload.title, 'Protein Check-In');
  assert.equal(proteinDue[0].payload.body, '100g left (80/180g).');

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
  assert.equal(eodDue[0].payload.title, 'Log Check');
  assert.equal(eodDue[0].payload.body, '900/2500 kcal logged.');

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
  assert.equal(withPhase[0].payload.title, 'Lean Bulk');
  assert.match(withPhase[0].payload.body, /^Week 3\/16: .+/);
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
  assert.equal(due[0].eventKey, 'hydration:2026-12-18:m600');
  assert.equal(due[0].ttlSeconds, 1800);
  assert.equal(due[0].payload.title, 'Hydration');
  assert.match(due[0].payload.body, / · 3L goal$/);

  // Verify variety and rare funny messages (~15% funny, ~85% common)
  let funnyCount = 0;
  let commonCount = 0;
  for (let i = 0; i < 300; i += 1) {
    const msg = pickHydrationMessage(`hydration:2026-12-19:s${i}`, 2500);
    assert.match(msg, / · 2\.5L goal$/);
    const bare = msg.replace(/ · 2\.5L goal$/, '');
    if (FUNNY_HYDRATION_MESSAGES.includes(bare)) funnyCount += 1;
    else if (COMMON_HYDRATION_MESSAGES.includes(bare)) commonCount += 1;
    else assert.fail(`Unexpected hydration message: ${msg}`);
  }
  assert.ok(funnyCount > 0 && funnyCount < commonCount, `Expected rare funny (${funnyCount}) vs common (${commonCount})`);
  assert.equal(
    pickHydrationMessage('hydration:2026-12-19:s0', null).includes('goal'),
    false
  );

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

test('isTimeWindowHit does not wrap across midnight and burn the next day eventKey', () => {
  // 23:55 (1435) should hit at 23:58 (1438), but NOT at 00:05 (5) the next morning
  assert.equal(isTimeWindowHit(1438, 1435, 20), true);
  assert.equal(isTimeWindowHit(5, 1435, 20), false);
  // 00:00 (0) should hit at 00:05 (5), not at 23:55 (1435)
  assert.equal(isTimeWindowHit(5, 0, 20), true);
  assert.equal(isTimeWindowHit(1435, 0, 20), false);
});

test('full 24-hour 5-minute cron sweep in Asia/Kolkata fires every meal, split, and 90m hydration alert exactly once', () => {
  // Simulate Saturday 2026-12-19 in Asia/Kolkata (UTC+05:30):
  // 2026-12-19 00:00 IST == 2026-12-18T18:30:00Z
  const startUtcMs = Date.parse('2026-12-18T18:30:00Z');
  const carbLoadProfileId = 'mp_carb';
  const restDayProfileId = 'mp_rest';

  const userPrefs = {
    user_id: 'u-1',
    show_kg: true,
    show_lbs: false,
    primary_mass_unit: 'kg',
    show_kcal: true,
    show_kj: false,
    primary_energy_unit: 'kcal',
    nutrition_mode: 'meal_plan',
    daily_energy_target_kcal: 2283,
    daily_protein_target_g: 142,
    daily_carbs_target_g: 303,
    daily_fat_target_g: 48,
    custom_nutrients: [],
    macro_schedule: {
      profiles: [
        {
          id: carbLoadProfileId,
          name: 'Carb Load',
          color: 'cyan',
          energy_kcal: 2283,
          protein_g: 142,
          carbs_g: 303,
          fat_g: 48,
          custom_targets: {},
        },
        {
          id: restDayProfileId,
          name: 'Rest Day',
          color: 'coral',
          energy_kcal: 1892,
          protein_g: 135,
          carbs_g: 209,
          fat_g: 50,
          custom_targets: {},
        },
      ],
      weekday_profile_ids: {
        '6': carbLoadProfileId, // Saturday -> Carb Load
      },
      date_profile_ids: {},
    },
    created_at: '',
    updated_at: '',
  };

  const meals = [
    {
      id: 'm-breakfast',
      user_id: 'u-1',
      name: 'Breakfast',
      meal_slot: 'breakfast',
      macro_profile_id: null,
      notes: null,
      is_archived: false,
      created_at: '',
      updated_at: '',
    },
    {
      id: 'm-lunch',
      user_id: 'u-1',
      name: 'Tuna Wrap',
      meal_slot: 'lunch',
      macro_profile_id: null,
      notes: null,
      is_archived: false,
      created_at: '',
      updated_at: '',
    },
    {
      id: 'm-pre',
      user_id: 'u-1',
      name: 'Rice Cakes',
      meal_slot: 'pre_workout',
      macro_profile_id: carbLoadProfileId,
      notes: null,
      is_archived: false,
      created_at: '',
      updated_at: '',
    },
    {
      id: 'm-rest-dinner',
      user_id: 'u-1',
      name: 'Eggs and Chicken',
      meal_slot: 'dinner',
      macro_profile_id: restDayProfileId, // Should NOT fire on Saturday (Carb Load)
      notes: null,
      is_archived: false,
      created_at: '',
      updated_at: '',
    },
  ];

  const mealSchedules = [
    {
      id: 'ms-1',
      user_id: 'u-1',
      meal_id: 'm-breakfast',
      recurrence_type: 'daily',
      weekdays: [],
      interval_value: 1,
      anchor_date: '2026-12-04',
      scheduled_time: '09:00:00',
      is_active: true,
      created_at: '',
      updated_at: '',
    },
    {
      id: 'ms-2',
      user_id: 'u-1',
      meal_id: 'm-lunch',
      recurrence_type: 'daily',
      weekdays: [],
      interval_value: 1,
      anchor_date: '2026-12-04',
      scheduled_time: '12:00:00',
      is_active: true,
      created_at: '',
      updated_at: '',
    },
    {
      id: 'ms-3',
      user_id: 'u-1',
      meal_id: 'm-pre',
      recurrence_type: 'daily',
      weekdays: [],
      interval_value: 1,
      anchor_date: '2026-12-04',
      scheduled_time: '17:00:00',
      is_active: true,
      created_at: '',
      updated_at: '',
    },
    {
      id: 'ms-4',
      user_id: 'u-1',
      meal_id: 'm-rest-dinner',
      recurrence_type: 'daily',
      weekdays: [],
      interval_value: 1,
      anchor_date: '2026-12-04',
      scheduled_time: '22:00:00',
      is_active: true,
      created_at: '',
      updated_at: '',
    },
  ];

  const splits = [
    {
      id: 'sp-sat',
      user_id: 'u-1',
      name: 'Posterior',
      accent_color: 'cyan',
      recurrence_type: 'weekdays',
      weekdays: [6], // Saturday
      interval_value: 1,
      anchor_date: '2026-12-04',
      short_enabled: false,
      is_active: true,
      sort_order: 0,
      created_at: '',
      updated_at: '',
    },
  ];

  const deliveredKeys = new Set();
  const firedEvents = [];

  // 288 ticks at 5-minute intervals covering 00:00 -> 23:55 IST
  for (let tick = 0; tick < 288; tick += 1) {
    const now = new Date(startUtcMs + tick * 5 * 60_000);
    const due = evaluateDueNotificationsForUser(
      makeBaseInput({
        now,
        userPrefs,
        meals,
        mealSchedules,
        splits,
        notificationPrefs: {
          timezone: 'Asia/Kolkata',
          quiet_hours_enabled: false,
          meal_reminders_enabled: true,
          meal_reminder_offset_minutes: 0,
          meal_skip_if_logged: true,
          split_reminder_enabled: true,
          split_reminder_time: '16:00',
          split_include_rest_days: false,
          hydration_enabled: true,
          hydration_interval_minutes: 90,
          hydration_window_start: '08:00',
          hydration_window_end: '20:00',
          hydration_daily_target_ml: 2500,
        },
      })
    );

    for (const candidate of due) {
      if (!deliveredKeys.has(candidate.eventKey)) {
        deliveredKeys.add(candidate.eventKey);
        const clock = getZonedClockParts(now, 'Asia/Kolkata');
        firedEvents.push({
          type: candidate.type,
          eventKey: candidate.eventKey,
          title: candidate.payload.title,
          body: candidate.payload.body,
          hhmm: `${String(clock.hour).padStart(2, '0')}:${String(clock.minute).padStart(2, '0')}`,
        });
      }
    }
  }

  const mealsFired = firedEvents.filter((e) => e.type === 'meal_reminder');
  assert.deepEqual(
    mealsFired.map((e) => [e.eventKey, e.hhmm]),
    [
      ['meal:m-breakfast:2026-12-19', '09:00'],
      ['meal:m-lunch:2026-12-19', '12:00'],
      ['meal:m-pre:2026-12-19', '17:00'],
    ]
  );

  const splitsFired = firedEvents.filter((e) => e.type === 'split_reminder');
  assert.equal(splitsFired.length, 1);
  assert.equal(splitsFired[0].hhmm, '16:00');
  assert.equal(splitsFired[0].title, 'Posterior Day');

  const hydrationFired = firedEvents.filter((e) => e.type === 'hydration');
  assert.deepEqual(
    hydrationFired.map((e) => e.hhmm),
    ['08:00', '09:30', '11:00', '12:30', '14:00', '15:30', '17:00', '18:30', '20:00']
  );

  for (const event of firedEvents) {
    assert.doesNotMatch(event.title, /COACH/i);
    assert.doesNotMatch(event.body, /Tap to/i);
  }
});

test('Supabase pg_cron notification dispatch migration schedules 5-minute Vault-backed HTTP POST', () => {
  const migrationPath = path.join(
    process.cwd(),
    'supabase/migrations/20261219000001_schedule_notification_dispatch.sql'
  );
  const sql = fs.readFileSync(migrationPath, 'utf8');
  assert.match(sql, /CREATE EXTENSION IF NOT EXISTS pg_cron/);
  assert.match(sql, /CREATE EXTENSION IF NOT EXISTS pg_net/);
  assert.match(sql, /vault\.decrypted_secrets/);
  assert.match(sql, /coach_dispatch_url/);
  assert.match(sql, /coach_cron_secret/);
  assert.match(sql, /'\*\/5 \* \* \* \*'/);
  assert.match(sql, /net\.http_post/);
  assert.match(sql, /'Bearer ' \|\| cron_secret/);

  const pushServerSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/lib/webPushServer.ts'),
    'utf8'
  );
  assert.match(
    pushServerSrc,
    /from\('push_delivery_logs'\)\.delete\(\)\.eq\('id', logId\)/
  );
  assert.match(
    pushServerSrc,
    /from\('push_subscriptions'\)\s*\.delete\(\)/
  );

  const testRouteSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/app/api/notifications/test/route.ts'),
    'utf8'
  );
  assert.match(testRouteSrc, /title: 'Test Alert'/);
  assert.doesNotMatch(testRouteSrc, /COACH Notifications Ready/);
  assert.doesNotMatch(testRouteSrc, /Tap to/i);

  const restRouteSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/app/api/notifications/rest-timer/route.ts'),
    'utf8'
  );
  assert.match(restRouteSrc, /title: 'Rest Complete'/);
  assert.match(restRouteSrc, /body: nextSetLabel/);
  assert.doesNotMatch(restRouteSrc, /Tap to/i);

  const swSrc = fs.readFileSync(path.join(process.cwd(), 'public/sw.js'), 'utf8');
  assert.doesNotMatch(swSrc, /title: 'COACH'/);
  assert.doesNotMatch(swSrc, /Open COACH/i);
});

test('hydration TTL expires before next slot, Topic header is RFC 8030 safe, and editing start time does not double-fire', () => {
  // 1. Hydration TTL is capped at <= 30m and <= half the interval so stale nudges expire on APNs/FCM
  assert.equal(computePushTtlSeconds('hydration', 120), 1800);
  assert.equal(computePushTtlSeconds('hydration', 60), 1800);
  assert.equal(computePushTtlSeconds('hydration', 30), 900);
  assert.equal(computePushTtlSeconds('meal_reminder'), 1800);
  assert.equal(computePushTtlSeconds('rest_timer'), 120);
  assert.equal(computePushTtlSeconds('cardio_timer'), 120);

  // 2. Topic header is <= 32 URL-safe chars so APNs/FCM collapses undelivered duplicates
  assert.equal(sanitizePushTopic('coach-hydration', 'hydration'), 'coach-hydration');
  const longMealTopic = sanitizePushTopic(
    'coach-meal-b2532a0f-8b98-419c-b75e-f55f71bae4da',
    'meal_reminder'
  );
  assert.ok(longMealTopic.length <= 32);
  assert.match(longMealTopic, /^[A-Za-z0-9_-]+$/);

  // 3. Changing hydration_window_start from 10:00 to 08:00 at 12:05 IST produces the exact same eventKey (m720)
  // so DB deduplication prevents an immediate duplicate reminder.
  const noonZeroFiveIst = new Date('2026-12-25T06:35:00Z'); // 12:05 IST
  const beforeEdit = evaluateDueNotificationsForUser(
    makeBaseInput({
      now: noonZeroFiveIst,
      notificationPrefs: {
        timezone: 'Asia/Kolkata',
        hydration_enabled: true,
        hydration_window_start: '10:00',
        hydration_window_end: '22:00',
        hydration_interval_minutes: 120,
      },
    })
  );
  const afterEdit = evaluateDueNotificationsForUser(
    makeBaseInput({
      now: noonZeroFiveIst,
      notificationPrefs: {
        timezone: 'Asia/Kolkata',
        hydration_enabled: true,
        hydration_window_start: '08:00',
        hydration_window_end: '22:00',
        hydration_interval_minutes: 120,
      },
    })
  );
  assert.equal(beforeEdit.length, 1);
  assert.equal(afterEdit.length, 1);
  assert.equal(beforeEdit[0].eventKey, 'hydration:2026-12-25:m720');
  assert.equal(afterEdit[0].eventKey, beforeEdit[0].eventKey);

  // 4. Server wires Topic header and failed scheduled_push_jobs status
  const pushServerSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/lib/webPushServer.ts'),
    'utf8'
  );
  assert.match(pushServerSrc, /topic:\s*sanitizePushTopic\(/);
  assert.match(pushServerSrc, /notificationType === 'cardio_timer'/);

  const dispatchSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/app/api/notifications/dispatch/route.ts'),
    'utf8'
  );
  assert.match(dispatchSrc, /ttlSeconds:\s*candidate\.ttlSeconds/);
  assert.match(dispatchSrc, /error:\s*'all_subscriptions_failed'/);
});
