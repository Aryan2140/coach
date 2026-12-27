import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildHomeFriendsCallout,
  computeCrownHistoryMap,
  computeFriendE1RM,
  createDefaultFriendSettings,
  didSetBeatPrEvent,
  formatFriendMealMacrosLine,
  getMondayWeekStartIso,
  getVisibleFriendMeals,
  isWithinRecentPrWindow,
  normalizeExerciseKey,
  normalizeFriendSettings,
  selectWorkoutPrChasePill,
  sortExerciseComparisonRows,
} from '../src/lib/friends.ts';
import {
  createDefaultHomeLayout,
  DEFAULT_HOME_WIDGET_ORDER,
  moveHomeWidget,
  normalizeHomeLayout,
} from '../src/lib/homeLayout.ts';
import { FEATURE_TIPS, WELCOME_TOUR_SLIDES } from '../src/lib/onboardingTour.ts';

const KG_ONLY = { show_kg: true, show_lbs: false, primary_mass_unit: 'kg' };

test('friends: exercise key normalization, E1RM, and comparison sorting work across modes', () => {
  assert.equal(normalizeExerciseKey('  Barbell Bench Press! '), 'barbell bench press');
  assert.equal(computeFriendE1RM(100, 1), 100);
  assert.equal(computeFriendE1RM(100, 6), 120);

  const rows = [
    {
      userId: 'u1',
      username: 'aryan',
      displayName: 'Aryan',
      isSelf: true,
      bestWeightKg: 100,
      bestReps: 5,
      bestE1rmKg: 116.7,
      progress12wPct: 8.5,
      strengthRatio: 1.45,
      lastLoggedAt: '2026-12-25T10:00:00Z',
    },
    {
      userId: 'u2',
      username: 'alex',
      displayName: 'Alex',
      isSelf: false,
      bestWeightKg: 90,
      bestReps: 6,
      bestE1rmKg: 108,
      progress12wPct: 14.2,
      strengthRatio: 1.62,
      lastLoggedAt: '2026-12-25T10:00:00Z',
    },
  ];

  assert.equal(sortExerciseComparisonRows(rows, 'e1rm')[0].username, 'aryan');
  assert.equal(sortExerciseComparisonRows(rows, 'progress_12w')[0].username, 'alex');
  assert.equal(sortExerciseComparisonRows(rows, 'strength_ratio')[0].username, 'alex');
});

test('friends: 2-day Workout PR chase pill prioritizes revenge PRs, hides expired >48h PRs, and clears once beaten', () => {
  const nowMs = new Date('2026-12-26T12:00:00Z').getTime();

  assert.equal(isWithinRecentPrWindow('2026-12-25T12:00:00Z', nowMs), true);
  assert.equal(isWithinRecentPrWindow('2026-12-23T11:00:00Z', nowMs), false);

  const recentPrEvents = [
    {
      id: 'ev-old',
      userId: 'u-old',
      username: 'sam',
      displayName: 'Sam',
      isSelf: false,
      exerciseName: 'Bench Press',
      exerciseKey: 'bench press',
      weightKg: 120,
      reps: 5,
      e1rmKg: 140,
      beatsUserId: null,
      beatsUsername: null,
      previousE1rmKg: null,
      createdAt: '2026-12-22T12:00:00Z', // > 48h old
      isWithin48h: false,
      reactions: { fire: 0, muscle: 0, bolt: 0 },
      myReaction: null,
      allowReactions: true,
    },
    {
      id: 'ev-fresh',
      userId: 'u-alex',
      username: 'alex',
      displayName: 'Alex',
      isSelf: false,
      exerciseName: 'Bench Press',
      exerciseKey: 'bench press',
      weightKg: 100,
      reps: 6,
      e1rmKg: 120,
      beatsUserId: 'u-me',
      beatsUsername: 'aryan',
      previousE1rmKg: 116.7,
      createdAt: '2026-12-25T14:00:00Z',
      isWithin48h: true,
      reactions: { fire: 1, muscle: 0, bolt: 0 },
      myReaction: null,
      allowReactions: true,
    },
  ];

  const pill = selectWorkoutPrChasePill({
    exerciseName: 'Bench Press',
    currentUserId: 'u-me',
    recentPrEvents,
    unitPrefs: KG_ONLY,
    nowMs,
  });

  assert.ok(pill);
  assert.equal(pill.friendUsername, 'alex');
  assert.equal(pill.isRevenge, true);
  assert.match(pill.message, /@alex beat your PR/);
  assert.doesNotMatch(pill.message, /\u2014/);

  // Beating Alex's 100kg x 6 (120 e1RM) with 105kg x 6 (126 e1RM)
  assert.equal(
    didSetBeatPrEvent(105, 6, {
      weightKg: pill.targetWeightKg,
      reps: pill.targetReps,
      e1rmKg: pill.targetE1rmKg,
    }),
    true
  );
  assert.equal(
    didSetBeatPrEvent(95, 5, {
      weightKg: pill.targetWeightKg,
      reps: pill.targetReps,
      e1rmKg: pill.targetE1rmKg,
    }),
    false
  );

  // Once the user logs a stronger PR after Alex's event, the chase pill clears
  const cleared = selectWorkoutPrChasePill({
    exerciseName: 'Bench Press',
    currentUserId: 'u-me',
    recentPrEvents: [
      ...recentPrEvents,
      {
        ...recentPrEvents[1],
        id: 'ev-me-win',
        userId: 'u-me',
        username: 'aryan',
        displayName: 'Aryan',
        isSelf: true,
        weightKg: 105,
        reps: 6,
        e1rmKg: 126,
        beatsUserId: 'u-alex',
        beatsUsername: 'alex',
        createdAt: '2026-12-26T10:00:00Z',
      },
    ],
    unitPrefs: KG_ONLY,
    nowMs,
  });
  assert.equal(cleared, null);
});

test('friends: Home callout prioritizes PR taken > fresh friend PR > workout completed ahead > challenge', () => {
  const nowMs = new Date('2026-12-26T12:00:00Z').getTime();
  const baseOverview = {
    me: { id: 'u-me', username: 'aryan', displayName: 'Aryan' },
    settings: createDefaultFriendSettings('u-me'),
    friends: [
      {
        friendshipId: 'f1',
        user: { id: 'u-alex', username: 'alex', displayName: 'Alex' },
        sharesPrs: true,
        sharesCardio: true,
        sharesBodyweight: false,
        sharesWorkouts: true,
        sharesSplits: true,
        sharesDiet: false,
        sharesFoodLogs: false,
        allowReactions: true,
        isMuted: false,
      },
    ],
    incomingRequests: [],
    outgoingRequests: [],
    searchableExercises: [],
    comparisonsByExerciseKey: {},
    recentPrEvents: [],
    todayFriendWorkouts: [
      {
        workoutLogId: 'wl-1',
        userId: 'u-alex',
        username: 'alex',
        displayName: 'Alex',
        splitName: 'Push Day',
        startedAt: '2026-12-26T08:00:00Z',
        setCount: 14,
        reactions: { fire: 0, muscle: 0, bolt: 0 },
        myReaction: null,
        allowReactions: true,
      },
    ],
    todayFriendMeals: [],
    userWorkedOutToday: false,
    challenges: [],
    mutedFriendIds: [],
    rivalryByExerciseAndFriend: {},
  };

  const paceCallout = buildHomeFriendsCallout({
    overview: baseOverview,
    unitPrefs: KG_ONLY,
    nowMs,
  });
  assert.equal(paceCallout.kind, 'workout_ahead');
  assert.match(paceCallout.headline, /@alex already finished Push Day/);

  const prTakenCallout = buildHomeFriendsCallout({
    overview: {
      ...baseOverview,
      recentPrEvents: [
        {
          id: 'ev-1',
          userId: 'u-alex',
          username: 'alex',
          displayName: 'Alex',
          isSelf: false,
          exerciseName: 'Bench Press',
          exerciseKey: 'bench press',
          weightKg: 102.5,
          reps: 5,
          e1rmKg: 119.6,
          beatsUserId: 'u-me',
          beatsUsername: 'aryan',
          previousE1rmKg: 116.7,
          createdAt: '2026-12-26T09:00:00Z',
          isWithin48h: true,
          reactions: { fire: 0, muscle: 0, bolt: 0 },
          myReaction: null,
          allowReactions: true,
        },
      ],
    },
    unitPrefs: KG_ONLY,
    nowMs,
  });
  assert.equal(prTakenCallout.kind, 'pr_taken');
  assert.equal(prTakenCallout.badge, 'PR Taken');
  assert.equal(prTakenCallout.ctaHref, '/workout');
});

test('friends: Crown History counter tracks head-to-head wins per exercise and ignores non-allowed friends', () => {
  const rivalryMap = computeCrownHistoryMap(
    [
      { user_id: 'u-me', beats_user_id: 'u-alex', exercise_key: 'bench press' },
      { user_id: 'u-alex', beats_user_id: 'u-me', exercise_key: 'bench press' },
      { user_id: 'u-me', beats_user_id: 'u-alex', exercise_key: 'bench press' },
      { user_id: 'u-me', beats_user_id: 'u-alex', exercise_key: 'squat' },
      { user_id: 'u-stranger', beats_user_id: 'u-me', exercise_key: 'bench press' },
      { user_id: 'u-alex', beats_user_id: null, exercise_key: 'bench press' },
    ],
    'u-me',
    new Set(['u-alex'])
  );

  assert.deepEqual(rivalryMap['bench press']['u-alex'], { myWins: 2, friendWins: 1 });
  assert.deepEqual(rivalryMap['squat']['u-alex'], { myWins: 1, friendWins: 0 });
  assert.equal(rivalryMap['bench press']['u-stranger'], undefined);

  const nowMs = new Date('2026-12-26T12:00:00Z').getTime();
  const pill = selectWorkoutPrChasePill({
    exerciseName: 'Bench Press',
    currentUserId: 'u-me',
    recentPrEvents: [
      {
        id: 'ev-alex',
        userId: 'u-alex',
        username: 'alex',
        displayName: 'Alex',
        isSelf: false,
        exerciseName: 'Bench Press',
        exerciseKey: 'bench press',
        weightKg: 100,
        reps: 5,
        e1rmKg: 116.7,
        beatsUserId: 'u-me',
        beatsUsername: 'aryan',
        previousE1rmKg: 115,
        createdAt: '2026-12-26T10:00:00Z',
        isWithin48h: true,
        reactions: { fire: 0, muscle: 0, bolt: 0 },
        myReaction: null,
        allowReactions: true,
      },
    ],
    rivalryByExerciseAndFriend: rivalryMap,
    unitPrefs: KG_ONLY,
    nowMs,
  });

  assert.ok(pill);
  assert.deepEqual(pill.rivalryScore, { myWins: 2, friendWins: 1 });
});

test('friends: muting a friend suppresses their Workout PR chase pill and Home callouts cleanly', () => {
  const nowMs = new Date('2026-12-26T12:00:00Z').getTime();
  const prEvents = [
    {
      id: 'ev-alex-muted',
      userId: 'u-alex',
      username: 'alex',
      displayName: 'Alex',
      isSelf: false,
      exerciseName: 'Bench Press',
      exerciseKey: 'bench press',
      weightKg: 110,
      reps: 5,
      e1rmKg: 128.3,
      beatsUserId: 'u-me',
      beatsUsername: 'aryan',
      previousE1rmKg: 120,
      createdAt: '2026-12-26T09:00:00Z',
      isWithin48h: true,
      reactions: { fire: 0, muscle: 0, bolt: 0 },
      myReaction: null,
      allowReactions: true,
    },
  ];

  // Workout chase pill is suppressed for muted friend
  const suppressedPill = selectWorkoutPrChasePill({
    exerciseName: 'Bench Press',
    currentUserId: 'u-me',
    recentPrEvents: prEvents,
    mutedFriendIds: ['u-alex'],
    unitPrefs: KG_ONLY,
    nowMs,
  });
  assert.equal(suppressedPill, null);

  // Home callout suppresses muted friend across PR taken, workout ahead, and challenges
  const mutedHome = buildHomeFriendsCallout({
    overview: {
      me: { id: 'u-me', username: 'aryan', displayName: 'Aryan' },
      settings: createDefaultFriendSettings('u-me'),
      friends: [
        {
          friendshipId: 'f1',
          user: { id: 'u-alex', username: 'alex', displayName: 'Alex' },
          sharesPrs: true,
          sharesCardio: true,
          sharesBodyweight: false,
          sharesWorkouts: true,
          sharesSplits: true,
          sharesDiet: false,
          sharesFoodLogs: false,
          allowReactions: true,
          isMuted: true,
        },
      ],
      incomingRequests: [],
      outgoingRequests: [],
      searchableExercises: [],
      comparisonsByExerciseKey: {},
      recentPrEvents: prEvents,
      todayFriendWorkouts: [
        {
          workoutLogId: 'wl-1',
          userId: 'u-alex',
          username: 'alex',
          displayName: 'Alex',
          splitName: 'Push Day',
          startedAt: '2026-12-26T08:00:00Z',
          setCount: 12,
          reactions: { fire: 0, muscle: 0, bolt: 0 },
          myReaction: null,
          allowReactions: true,
        },
      ],
      todayFriendMeals: [],
      userWorkedOutToday: false,
      challenges: [
        {
          id: 'ch-1',
          metric: 'sessions',
          weekStartIso: '2026-12-21',
          opponent: { id: 'u-alex', username: 'alex', displayName: 'Alex' },
          myScore: 2,
          opponentScore: 3,
        },
      ],
      mutedFriendIds: ['u-alex'],
      rivalryByExerciseAndFriend: {},
    },
    unitPrefs: KG_ONLY,
    nowMs,
  });
  assert.equal(mutedHome.kind, 'quiet');
});

test('friends: settings normalization, Monday week start, home layout restructure/reset, and tour copy have no em dashes', () => {
  const settings = normalizeFriendSettings(
    { show_bodyweight: true, show_splits: false, default_comparison_mode: 'invalid' },
    'u-1'
  );
  assert.equal(settings.show_bodyweight, true);
  assert.equal(settings.show_splits, false);
  assert.equal(settings.show_diet, false);
  assert.equal(settings.share_food_logs, false);
  assert.equal(settings.view_friend_food_logs, false);
  assert.equal(settings.default_comparison_mode, 'e1rm');
  assert.equal(createDefaultFriendSettings('u-1').show_bodyweight, false);
  assert.equal(createDefaultFriendSettings('u-1').show_splits, true);
  assert.equal(createDefaultFriendSettings('u-1').show_diet, false);
  assert.equal(createDefaultFriendSettings('u-1').share_food_logs, false);
  assert.equal(createDefaultFriendSettings('u-1').view_friend_food_logs, false);

  const optedIn = normalizeFriendSettings(
    { show_diet: true, share_food_logs: true, view_friend_food_logs: true },
    'u-1'
  );
  assert.equal(optedIn.show_diet, true);
  assert.equal(optedIn.share_food_logs, true);
  assert.equal(optedIn.view_friend_food_logs, true);

  // Sunday Dec 27, 2026 -> Monday Dec 21, 2026
  assert.equal(getMondayWeekStartIso(new Date('2026-12-27T10:00:00Z')), '2026-12-21');
  // Monday Dec 21, 2026 -> Monday Dec 21, 2026
  assert.equal(getMondayWeekStartIso(new Date('2026-12-21T01:00:00Z')), '2026-12-21');

  assert.deepEqual(DEFAULT_HOME_WIDGET_ORDER, [
    'today_split',
    'next_meal',
    'macro_progress',
    'friends',
    'remaining_macros',
  ]);
  const defaultHome = createDefaultHomeLayout();
  assert.deepEqual(defaultHome.order, DEFAULT_HOME_WIDGET_ORDER);
  const movedNextMeal = moveHomeWidget(defaultHome.order, 1, -1);
  assert.equal(movedNextMeal[0], 'next_meal');
  const movedFriends = moveHomeWidget(defaultHome.order, 3, -1);
  assert.equal(movedFriends[2], 'friends');
  const normalizedHome = normalizeHomeLayout({
    order: ['macro_progress', 'unknown_id'],
    hidden: { friends: true },
  });
  assert.equal(normalizedHome.order[0], 'macro_progress');
  assert.equal(normalizedHome.order.length, DEFAULT_HOME_WIDGET_ORDER.length);
  assert.equal(normalizedHome.hidden.friends, true);

  assert.ok(WELCOME_TOUR_SLIDES.some((s) => s.id === 'friends'));
  assert.ok(FEATURE_TIPS.friends);
  for (const slide of WELCOME_TOUR_SLIDES) {
    assert.doesNotMatch(slide.title, /\u2014/);
    assert.doesNotMatch(slide.body, /\u2014/);
  }
  assert.doesNotMatch(FEATURE_TIPS.friends.body, /\u2014/);
});

test('friends: food meal visibility, Home callout, and energy formatting respect opt-in and mute rules', () => {
  const sampleMeals = [
    {
      id: 'nl-1',
      userId: 'u-alex',
      username: 'alex',
      displayName: 'Alex',
      label: 'Chicken & Rice',
      energyKcal: 620,
      proteinG: 52.4,
      carbsG: 68.1,
      fatG: 14.2,
      loggedAt: '2026-12-27T08:00:00Z',
      reactions: { fire: 0, muscle: 0, bolt: 0 },
      myReaction: null,
      allowReactions: true,
    },
    {
      id: 'nl-2',
      userId: 'u-muted',
      username: 'sam',
      displayName: 'Sam',
      label: 'Protein Shake',
      energyKcal: 180,
      proteinG: 30,
      carbsG: 5,
      fatG: 3,
      loggedAt: '2026-12-27T07:30:00Z',
      reactions: { fire: 0, muscle: 0, bolt: 0 },
      myReaction: null,
      allowReactions: true,
    },
  ];

  // Off by default
  const defaultSettings = createDefaultFriendSettings('u-me');
  assert.deepEqual(
    getVisibleFriendMeals({
      settings: defaultSettings,
      mutedFriendIds: [],
      todayFriendMeals: sampleMeals,
    }),
    []
  );

  // Hidden when Home Friends widget is disabled
  assert.deepEqual(
    getVisibleFriendMeals({
      settings: {
        ...defaultSettings,
        home_friends_widget_enabled: false,
        view_friend_food_logs: true,
      },
      mutedFriendIds: [],
      todayFriendMeals: sampleMeals,
    }),
    []
  );

  // Visible when both flags enabled, excluding muted friends
  const visible = getVisibleFriendMeals({
    settings: {
      ...defaultSettings,
      home_friends_widget_enabled: true,
      view_friend_food_logs: true,
    },
    mutedFriendIds: ['u-muted'],
    todayFriendMeals: sampleMeals,
  });
  assert.equal(visible.length, 1);
  assert.equal(visible[0].id, 'nl-1');

  // Energy formatting for kcal, kJ, and dual modes (no em dashes)
  const kcalLine = formatFriendMealMacrosLine(sampleMeals[0], {
    show_kcal: true,
    show_kj: false,
    primary_energy_unit: 'kcal',
  });
  assert.match(kcalLine, /620 kcal/);
  assert.match(kcalLine, /52g P/);
  assert.match(kcalLine, /68g C/);
  assert.match(kcalLine, /14g F/);
  assert.doesNotMatch(kcalLine, /\u2014/);

  const kjLine = formatFriendMealMacrosLine(sampleMeals[0], {
    show_kcal: false,
    show_kj: true,
    primary_energy_unit: 'kj',
  });
  assert.match(kjLine, /2,594 kJ/);
  assert.doesNotMatch(kjLine, /kcal/);

  const dualLine = formatFriendMealMacrosLine(sampleMeals[0], {
    show_kcal: true,
    show_kj: true,
    primary_energy_unit: 'kcal',
  });
  assert.match(dualLine, /620 kcal/);
  assert.match(dualLine, /2,594 kJ/);

  // buildHomeFriendsCallout returns friend_meal only when opted in
  const baseMealOverview = {
    me: { id: 'u-me', username: 'aryan', displayName: 'Aryan' },
    settings: defaultSettings,
    friends: [
      {
        friendshipId: 'f1',
        user: { id: 'u-alex', username: 'alex', displayName: 'Alex' },
        sharesPrs: true,
        sharesCardio: true,
        sharesBodyweight: false,
        sharesWorkouts: true,
        sharesSplits: true,
        sharesDiet: true,
        sharesFoodLogs: true,
        allowReactions: true,
        isMuted: false,
      },
    ],
    incomingRequests: [],
    outgoingRequests: [],
    searchableExercises: [],
    comparisonsByExerciseKey: {},
    recentPrEvents: [],
    todayFriendWorkouts: [],
    todayFriendMeals: [sampleMeals[0]],
    userWorkedOutToday: false,
    challenges: [],
    mutedFriendIds: [],
    rivalryByExerciseAndFriend: {},
  };

  assert.equal(
    buildHomeFriendsCallout({
      overview: baseMealOverview,
      unitPrefs: KG_ONLY,
    }).kind,
    'quiet'
  );

  const mealCallout = buildHomeFriendsCallout({
    overview: {
      ...baseMealOverview,
      settings: { ...defaultSettings, view_friend_food_logs: true },
    },
    unitPrefs: { ...KG_ONLY, show_kcal: true, show_kj: true, primary_energy_unit: 'kcal' },
  });
  assert.equal(mealCallout.kind, 'friend_meal');
  assert.equal(mealCallout.badge, 'Meal Logged');
  assert.equal(mealCallout.ctaLabel, 'Copy Diet');
  assert.match(mealCallout.headline, /@alex ate Chicken & Rice/);
  assert.match(mealCallout.subline, /620 kcal/);
  assert.match(mealCallout.subline, /2,594 kJ/);
  assert.equal(mealCallout.reactTarget?.targetType, 'nutrition_log');
  assert.doesNotMatch(mealCallout.headline, /\u2014/);
  assert.doesNotMatch(mealCallout.subline, /\u2014/);
});
