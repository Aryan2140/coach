import { formatEnergyString, formatMassString, type UnitPreferences } from './units';
import type {
  FriendChallengeMetric,
  FriendComparisonMode,
  FriendReactionEmoji,
  FriendSettings,
  Meal,
  MealSchedule,
} from '../types/database';

export const RECENT_PR_WINDOW_HOURS = 48;
export const FRIENDS_SETTINGS_EVENT = 'coach:friends-settings-updated';

export const REACTION_EMOJI_DISPLAY: Record<FriendReactionEmoji, { glyph: string; label: string }> = {
  fire: { glyph: '🔥', label: 'Fire' },
  muscle: { glyph: '💪', label: 'Strong' },
  bolt: { glyph: '⚡', label: 'Clutch' },
};

export const CHALLENGE_METRIC_LABELS: Record<
  FriendChallengeMetric,
  { label: string; unit: string; shortUnit: string }
> = {
  sessions: { label: 'Workouts', unit: 'sessions', shortUnit: 'sess' },
  cardio_minutes: { label: 'Cardio', unit: 'min', shortUnit: 'min' },
  prs: { label: 'New PRs', unit: 'PRs', shortUnit: 'PRs' },
};

export function normalizeExerciseKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function computeFriendE1RM(weightKg: number, reps: number): number {
  const w = Number(weightKg);
  const r = Math.max(1, Math.round(Number(reps) || 1));
  if (!Number.isFinite(w) || w <= 0) return 0;
  if (r === 1) return Math.round(w * 100) / 100;
  return Math.round(w * (1 + r / 30) * 100) / 100;
}

export function createDefaultFriendSettings(userId: string): FriendSettings {
  return {
    user_id: userId,
    allow_friend_requests: true,
    show_prs: true,
    show_cardio: true,
    show_bodyweight: false,
    show_workout_completions: true,
    show_splits: true,
    show_diet: false,
    share_food_logs: false,
    view_friend_food_logs: false,
    home_friends_widget_enabled: true,
    workout_pr_pills_enabled: true,
    pr_beat_alerts_enabled: true,
    allow_reactions: true,
    default_comparison_mode: 'e1rm',
  };
}

const VALID_COMPARISON_MODES = new Set<FriendComparisonMode>([
  'e1rm',
  'progress_12w',
  'strength_ratio',
]);

export function normalizeFriendSettings(
  raw: Partial<FriendSettings> | null | undefined,
  userId: string
): FriendSettings {
  const base = createDefaultFriendSettings(userId);
  if (!raw || typeof raw !== 'object') return base;
  const mode =
    typeof raw.default_comparison_mode === 'string' &&
    VALID_COMPARISON_MODES.has(raw.default_comparison_mode as FriendComparisonMode)
      ? (raw.default_comparison_mode as FriendComparisonMode)
      : base.default_comparison_mode;

  return {
    user_id: userId,
    allow_friend_requests:
      typeof raw.allow_friend_requests === 'boolean'
        ? raw.allow_friend_requests
        : base.allow_friend_requests,
    show_prs: typeof raw.show_prs === 'boolean' ? raw.show_prs : base.show_prs,
    show_cardio: typeof raw.show_cardio === 'boolean' ? raw.show_cardio : base.show_cardio,
    show_bodyweight:
      typeof raw.show_bodyweight === 'boolean' ? raw.show_bodyweight : base.show_bodyweight,
    show_workout_completions:
      typeof raw.show_workout_completions === 'boolean'
        ? raw.show_workout_completions
        : base.show_workout_completions,
    show_splits:
      typeof raw.show_splits === 'boolean' ? raw.show_splits : base.show_splits,
    show_diet: typeof raw.show_diet === 'boolean' ? raw.show_diet : base.show_diet,
    share_food_logs:
      typeof raw.share_food_logs === 'boolean' ? raw.share_food_logs : base.share_food_logs,
    view_friend_food_logs:
      typeof raw.view_friend_food_logs === 'boolean'
        ? raw.view_friend_food_logs
        : base.view_friend_food_logs,
    home_friends_widget_enabled:
      typeof raw.home_friends_widget_enabled === 'boolean'
        ? raw.home_friends_widget_enabled
        : base.home_friends_widget_enabled,
    workout_pr_pills_enabled:
      typeof raw.workout_pr_pills_enabled === 'boolean'
        ? raw.workout_pr_pills_enabled
        : base.workout_pr_pills_enabled,
    pr_beat_alerts_enabled:
      typeof raw.pr_beat_alerts_enabled === 'boolean'
        ? raw.pr_beat_alerts_enabled
        : base.pr_beat_alerts_enabled,
    allow_reactions:
      typeof raw.allow_reactions === 'boolean' ? raw.allow_reactions : base.allow_reactions,
    default_comparison_mode: mode,
  };
}

export function isWithinRecentPrWindow(
  isoTimestamp: string,
  nowMs: number = Date.now(),
  windowHours: number = RECENT_PR_WINDOW_HOURS
): boolean {
  const ts = new Date(isoTimestamp).getTime();
  if (!Number.isFinite(ts)) return false;
  const diffMs = nowMs - ts;
  return diffMs >= -60_000 && diffMs <= windowHours * 3_600_000;
}

export function getMondayWeekStartIso(now: Date = new Date()): string {
  const copy = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = copy.getUTCDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const diff = day === 0 ? -6 : 1 - day;
  copy.setUTCDate(copy.getUTCDate() + diff);
  return copy.toISOString().slice(0, 10);
}

export interface FriendPublicProfile {
  id: string;
  username: string;
  displayName: string;
}

export interface FriendExerciseStat {
  userId: string;
  username: string;
  displayName: string;
  isSelf: boolean;
  bestWeightKg: number;
  bestReps: number;
  bestE1rmKg: number;
  progress12wPct: number | null;
  strengthRatio: number | null;
  lastLoggedAt: string;
}

export interface FriendPrFeedItem {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  isSelf: boolean;
  exerciseName: string;
  exerciseKey: string;
  weightKg: number;
  reps: number;
  e1rmKg: number;
  beatsUserId: string | null;
  beatsUsername: string | null;
  previousE1rmKg: number | null;
  createdAt: string;
  isWithin48h: boolean;
  reactions: Record<FriendReactionEmoji, number>;
  myReaction: FriendReactionEmoji | null;
  allowReactions: boolean;
}

export interface FriendTodayWorkoutItem {
  workoutLogId: string;
  userId: string;
  username: string;
  displayName: string;
  splitName: string;
  startedAt: string;
  setCount: number;
  reactions: Record<FriendReactionEmoji, number>;
  myReaction: FriendReactionEmoji | null;
  allowReactions: boolean;
}

export interface FriendChallengeView {
  id: string;
  metric: FriendChallengeMetric;
  weekStartIso: string;
  opponent: FriendPublicProfile;
  myScore: number;
  opponentScore: number;
}

export interface FriendRequestView {
  friendshipId: string;
  user: FriendPublicProfile;
  createdAt: string;
}

export interface FriendRivalryScore {
  myWins: number;
  friendWins: number;
}

export interface FriendSharedSplitExercise {
  exerciseName: string;
  primaryMuscle: string;
  targetSets: number;
  repMin: number;
  repMax: number;
}

export interface FriendSharedSplitSummary {
  id: string;
  name: string;
  accentColor: string;
  recurrenceType: string;
  weekdays: number[];
  intervalValue: number;
  shortEnabled: boolean;
  exerciseCount: number;
  exercises: FriendSharedSplitExercise[];
}

export interface FriendTodayMealLogItem {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  label: string;
  energyKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  loggedAt: string;
  reactions: Record<FriendReactionEmoji, number>;
  myReaction: FriendReactionEmoji | null;
  allowReactions: boolean;
}

export interface FriendSharedMealIngredient {
  foodItemId: string;
  name: string;
  brand: string | null;
  quantity: number;
  servingSize: number;
  servingUnit: string;
  energyKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface FriendSharedMealSummary {
  id: string;
  name: string;
  mealSlot: Meal['meal_slot'];
  notes: string | null;
  energyKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  scheduledTime: string | null;
  recurrenceType: MealSchedule['recurrence_type'];
  ingredientCount: number;
  ingredients: FriendSharedMealIngredient[];
}

export interface AcceptedFriendView {
  friendshipId: string;
  user: FriendPublicProfile;
  sharesPrs: boolean;
  sharesCardio: boolean;
  sharesBodyweight: boolean;
  sharesWorkouts: boolean;
  sharesSplits: boolean;
  sharesDiet: boolean;
  sharesFoodLogs: boolean;
  allowReactions: boolean;
  isMuted: boolean;
}

export interface FriendsOverviewPayload {
  me: FriendPublicProfile;
  settings: FriendSettings;
  friends: AcceptedFriendView[];
  mutedFriendIds: string[];
  incomingRequests: FriendRequestView[];
  outgoingRequests: FriendRequestView[];
  searchableExercises: Array<{
    exerciseKey: string;
    exerciseName: string;
    participantCount: number;
  }>;
  comparisonsByExerciseKey: Record<string, FriendExerciseStat[]>;
  rivalryByExerciseAndFriend: Record<string, Record<string, FriendRivalryScore>>;
  recentPrEvents: FriendPrFeedItem[];
  todayFriendWorkouts: FriendTodayWorkoutItem[];
  todayFriendMeals: FriendTodayMealLogItem[];
  userWorkedOutToday: boolean;
  challenges: FriendChallengeView[];
}

/**
 * Aggregates head-to-head PR "Crown History" wins per (exerciseKey, friendId)
 * from `friend_pr_events` where `beats_user_id` is set.
 */
export function computeCrownHistoryMap(
  events: Array<{
    user_id: string;
    beats_user_id: string | null;
    exercise_key: string;
  }>,
  currentUserId: string,
  allowedFriendIds: ReadonlySet<string>
): Record<string, Record<string, FriendRivalryScore>> {
  const result: Record<string, Record<string, FriendRivalryScore>> = {};

  for (const ev of events) {
    if (!ev.beats_user_id || !ev.exercise_key) continue;

    let friendId: string | null = null;
    let isMyWin = false;

    if (ev.user_id === currentUserId && allowedFriendIds.has(ev.beats_user_id)) {
      friendId = ev.beats_user_id;
      isMyWin = true;
    } else if (ev.beats_user_id === currentUserId && allowedFriendIds.has(ev.user_id)) {
      friendId = ev.user_id;
      isMyWin = false;
    }

    if (!friendId) continue;

    if (!result[ev.exercise_key]) {
      result[ev.exercise_key] = {};
    }
    if (!result[ev.exercise_key][friendId]) {
      result[ev.exercise_key][friendId] = { myWins: 0, friendWins: 0 };
    }

    if (isMyWin) {
      result[ev.exercise_key][friendId].myWins += 1;
    } else {
      result[ev.exercise_key][friendId].friendWins += 1;
    }
  }

  return result;
}

export function sortExerciseComparisonRows(
  rows: FriendExerciseStat[],
  mode: FriendComparisonMode
): FriendExerciseStat[] {
  return [...rows].sort((a, b) => {
    if (mode === 'progress_12w') {
      const av = a.progress12wPct ?? -Infinity;
      const bv = b.progress12wPct ?? -Infinity;
      if (bv !== av) return bv - av;
      return b.bestE1rmKg - a.bestE1rmKg;
    }
    if (mode === 'strength_ratio') {
      const av = a.strengthRatio ?? -Infinity;
      const bv = b.strengthRatio ?? -Infinity;
      if (bv !== av) return bv - av;
      return b.bestE1rmKg - a.bestE1rmKg;
    }
    if (b.bestE1rmKg !== a.bestE1rmKg) return b.bestE1rmKg - a.bestE1rmKg;
    return b.bestWeightKg - a.bestWeightKg;
  });
}

export function didSetBeatPrEvent(
  weightKg: number,
  reps: number,
  target: Pick<FriendPrFeedItem, 'weightKg' | 'reps' | 'e1rmKg'>
): boolean {
  const newE1rm = computeFriendE1RM(weightKg, reps);
  if (newE1rm <= 0) return false;
  if (newE1rm > target.e1rmKg + 0.05) return true;
  if (weightKg > target.weightKg && reps >= target.reps) return true;
  if (Math.abs(weightKg - target.weightKg) < 0.01 && reps > target.reps) return true;
  return false;
}

export interface WorkoutPrChasePill {
  eventId: string;
  friendUserId: string;
  friendUsername: string;
  exerciseName: string;
  targetWeightKg: number;
  targetReps: number;
  targetE1rmKg: number;
  isRevenge: boolean;
  rivalryScore: FriendRivalryScore | null;
  message: string;
}

function formatRelativeHoursShort(isoTimestamp: string, nowMs: number): string {
  const diffHours = Math.max(0, (nowMs - new Date(isoTimestamp).getTime()) / 3_600_000);
  if (diffHours < 1) return 'just now';
  if (diffHours < 24) return `${Math.round(diffHours)}h ago`;
  return 'yesterday';
}

export function selectWorkoutPrChasePill(params: {
  exerciseName: string;
  currentUserId: string;
  recentPrEvents: FriendPrFeedItem[];
  unitPrefs: Pick<UnitPreferences, 'show_kg' | 'show_lbs' | 'primary_mass_unit'>;
  mutedFriendIds?: readonly string[];
  rivalryByExerciseAndFriend?: Record<string, Record<string, FriendRivalryScore>>;
  nowMs?: number;
}): WorkoutPrChasePill | null {
  const nowMs = params.nowMs ?? Date.now();
  const key = normalizeExerciseKey(params.exerciseName);
  if (!key) return null;

  const mutedSet = new Set(params.mutedFriendIds ?? []);

  // Only consider non-muted accepted friends' PRs on the exact same exercise within 48 hours
  const matching = params.recentPrEvents.filter(
    (ev) =>
      !ev.isSelf &&
      ev.userId !== params.currentUserId &&
      !mutedSet.has(ev.userId) &&
      ev.exerciseKey === key &&
      isWithinRecentPrWindow(ev.createdAt, nowMs, RECENT_PR_WINDOW_HOURS)
  );
  if (matching.length === 0) return null;

  // Check if the current user ALREADY beat this friend's event more recently
  const myLatestOnExercise = params.recentPrEvents
    .filter((ev) => ev.isSelf && ev.exerciseKey === key)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

  const unbeaten = matching.filter((ev) => {
    if (!myLatestOnExercise) return true;
    const myTs = new Date(myLatestOnExercise.createdAt).getTime();
    const evTs = new Date(ev.createdAt).getTime();
    if (myTs > evTs && myLatestOnExercise.e1rmKg > ev.e1rmKg + 0.05) {
      return false;
    }
    return true;
  });
  if (unbeaten.length === 0) return null;

  // Prioritize when a friend explicitly beat YOUR PR (revenge rivalry), else highest recent e1RM
  const sorted = [...unbeaten].sort((a, b) => {
    const aRev = a.beatsUserId === params.currentUserId ? 1 : 0;
    const bRev = b.beatsUserId === params.currentUserId ? 1 : 0;
    if (bRev !== aRev) return bRev - aRev;
    if (b.e1rmKg !== a.e1rmKg) return b.e1rmKg - a.e1rmKg;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  const target = sorted[0];
  const isRevenge = target.beatsUserId === params.currentUserId;
  const setText = `${formatMassString(target.weightKg, params.unitPrefs, 1)} x ${target.reps}`;
  const whenText = formatRelativeHoursShort(target.createdAt, nowMs);

  const rawRivalry = params.rivalryByExerciseAndFriend?.[key]?.[target.userId] ?? null;
  const rivalryScore =
    rawRivalry && rawRivalry.myWins + rawRivalry.friendWins > 0 ? rawRivalry : null;

  const message = isRevenge
    ? `@${target.username} beat your PR (${setText}) ${whenText}. Take it back.`
    : `@${target.username} hit a ${setText} PR ${whenText}. Your turn.`;

  return {
    eventId: target.id,
    friendUserId: target.userId,
    friendUsername: target.username,
    exerciseName: target.exerciseName,
    targetWeightKg: target.weightKg,
    targetReps: target.reps,
    targetE1rmKg: target.e1rmKg,
    isRevenge,
    rivalryScore,
    message,
  };
}

export function formatFriendMealMacrosLine(
  meal: Pick<FriendTodayMealLogItem, 'energyKcal' | 'proteinG' | 'carbsG' | 'fatG'>,
  energyPrefs?: Partial<Pick<UnitPreferences, 'show_kcal' | 'show_kj' | 'primary_energy_unit'>>
): string {
  const resolved = {
    show_kcal: energyPrefs?.show_kcal ?? true,
    show_kj: energyPrefs?.show_kj ?? false,
    primary_energy_unit: energyPrefs?.primary_energy_unit ?? 'kcal',
  };
  return `${formatEnergyString(meal.energyKcal, resolved, 0)} · ${Math.round(meal.proteinG)}g P · ${Math.round(meal.carbsG)}g C · ${Math.round(meal.fatG)}g F`;
}

export function getVisibleFriendMeals(
  overview: Pick<FriendsOverviewPayload, 'settings' | 'mutedFriendIds' | 'todayFriendMeals'>
): FriendTodayMealLogItem[] {
  if (
    !overview.settings.home_friends_widget_enabled ||
    !overview.settings.view_friend_food_logs
  ) {
    return [];
  }
  const mutedSet = new Set(overview.mutedFriendIds ?? []);
  return (overview.todayFriendMeals ?? []).filter((m) => !mutedSet.has(m.userId));
}

export interface HomeFriendsCallout {
  kind: 'pr_taken' | 'pr_won' | 'friend_pr' | 'workout_ahead' | 'challenge' | 'friend_meal' | 'quiet';
  badge: string;
  headline: string;
  subline: string;
  ctaLabel: string;
  ctaHref: string;
  reactTarget?: {
    targetType: 'pr_event' | 'workout_log' | 'nutrition_log';
    targetId: string;
    recipientId: string;
    allowReactions: boolean;
    myReaction: FriendReactionEmoji | null;
    reactions: Record<FriendReactionEmoji, number>;
  };
}

export function buildHomeFriendsCallout(params: {
  overview: FriendsOverviewPayload;
  unitPrefs: Pick<UnitPreferences, 'show_kg' | 'show_lbs' | 'primary_mass_unit'> &
    Partial<Pick<UnitPreferences, 'show_kcal' | 'show_kj' | 'primary_energy_unit'>>;
  nowMs?: number;
}): HomeFriendsCallout {
  const { overview, unitPrefs } = params;
  const nowMs = params.nowMs ?? Date.now();
  const currentUserId = overview.me.id;
  const mutedSet = new Set(overview.mutedFriendIds ?? []);

  if (overview.friends.length === 0) {
    return {
      kind: 'quiet',
      badge: 'Squad',
      headline: 'Add a training partner to spark friendly PR chases.',
      subline: 'Compare lifts, react to PRs, and run weekly head-to-head challenges.',
      ctaLabel: 'Add Friend',
      ctaHref: '/progress?tab=friends',
    };
  }

  // 1. A non-muted friend beat YOUR PR within 48h
  if (overview.settings.pr_beat_alerts_enabled) {
    const taken = overview.recentPrEvents.find(
      (ev) =>
        !ev.isSelf &&
        !mutedSet.has(ev.userId) &&
        ev.beatsUserId === currentUserId &&
        isWithinRecentPrWindow(ev.createdAt, nowMs, RECENT_PR_WINDOW_HOURS)
    );
    if (taken) {
      const setText = `${formatMassString(taken.weightKg, unitPrefs, 1)} x ${taken.reps}`;
      return {
        kind: 'pr_taken',
        badge: 'PR Taken',
        headline: `@${taken.username} just topped your ${taken.exerciseName} PR (${setText}).`,
        subline: 'Step up and claim the crown back next session.',
        ctaLabel: 'Answer Back',
        ctaHref: '/workout',
        reactTarget: {
          targetType: 'pr_event',
          targetId: taken.id,
          recipientId: taken.userId,
          allowReactions: taken.allowReactions && overview.settings.allow_reactions,
          myReaction: taken.myReaction,
          reactions: taken.reactions,
        },
      };
    }
  }

  // 2. A non-muted friend hit a fresh PR within 48h
  const freshFriendPr = overview.recentPrEvents.find(
    (ev) =>
      !ev.isSelf &&
      !mutedSet.has(ev.userId) &&
      isWithinRecentPrWindow(ev.createdAt, nowMs, RECENT_PR_WINDOW_HOURS)
  );
  if (freshFriendPr) {
    const setText = `${formatMassString(freshFriendPr.weightKg, unitPrefs, 1)} x ${freshFriendPr.reps}`;
    return {
      kind: 'friend_pr',
      badge: 'New Friend PR',
      headline: `@${freshFriendPr.username} just hit ${setText} on ${freshFriendPr.exerciseName}.`,
      subline: 'Think you can top that before the 2-day window closes?',
      ctaLabel: 'Compare Lifts',
      ctaHref: '/progress?tab=friends',
      reactTarget: {
        targetType: 'pr_event',
        targetId: freshFriendPr.id,
        recipientId: freshFriendPr.userId,
        allowReactions: freshFriendPr.allowReactions && overview.settings.allow_reactions,
        myReaction: freshFriendPr.myReaction,
        reactions: freshFriendPr.reactions,
      },
    };
  }

  // 3. A non-muted friend completed a workout today before you
  const unmutedTodayWorkouts = overview.todayFriendWorkouts.filter(
    (w) => !mutedSet.has(w.userId)
  );
  if (!overview.userWorkedOutToday && unmutedTodayWorkouts.length > 0) {
    const firstDone = unmutedTodayWorkouts[0];
    return {
      kind: 'workout_ahead',
      badge: 'Pace Check',
      headline: `@${firstDone.username} already finished ${firstDone.splitName} today.`,
      subline: 'Clock in your session before they pull ahead.',
      ctaLabel: 'Open Workout',
      ctaHref: '/workout',
      reactTarget: {
        targetType: 'workout_log',
        targetId: firstDone.workoutLogId,
        recipientId: firstDone.userId,
        allowReactions: firstDone.allowReactions && overview.settings.allow_reactions,
        myReaction: firstDone.myReaction,
        reactions: firstDone.reactions,
      },
    };
  }

  // 4. You recently beat a non-muted friend's PR within 48h
  const myVictory = overview.recentPrEvents.find(
    (ev) =>
      ev.isSelf &&
      ev.beatsUsername &&
      (!ev.beatsUserId || !mutedSet.has(ev.beatsUserId)) &&
      isWithinRecentPrWindow(ev.createdAt, nowMs, RECENT_PR_WINDOW_HOURS)
  );
  if (myVictory) {
    return {
      kind: 'pr_won',
      badge: 'Crown Held',
      headline: `You topped @${myVictory.beatsUsername} on ${myVictory.exerciseName}.`,
      subline: 'They have 2 days to answer back. Keep pushing.',
      ctaLabel: 'View Friends',
      ctaHref: '/progress?tab=friends',
    };
  }

  // 5. Active weekly challenge update (skip muted opponents)
  const unmutedChallenges = overview.challenges.filter(
    (ch) => !mutedSet.has(ch.opponent.id)
  );
  if (unmutedChallenges.length > 0) {
    const ch = unmutedChallenges[0];
    const meta = CHALLENGE_METRIC_LABELS[ch.metric];
    const leadText =
      ch.myScore > ch.opponentScore
        ? `You lead @${ch.opponent.username} ${ch.myScore} to ${ch.opponentScore} ${meta.unit} this week.`
        : ch.myScore < ch.opponentScore
        ? `@${ch.opponent.username} leads ${ch.opponentScore} to ${ch.myScore} ${meta.unit} this week.`
        : `Tied ${ch.myScore} to ${ch.opponentScore} ${meta.unit} with @${ch.opponent.username} this week.`;
    return {
      kind: 'challenge',
      badge: `Weekly ${meta.label}`,
      headline: leadText,
      subline: 'Resets Monday. Every session counts.',
      ctaLabel: 'See Challenge',
      ctaHref: '/progress?tab=friends',
    };
  }

  // 6. Optional logged friend meal when user opted into viewing friends' meals
  const visibleMeals = getVisibleFriendMeals(overview);
  if (visibleMeals.length > 0) {
    const latestMeal = visibleMeals[0];
    const mealFriend = overview.friends.find((f) => f.user.id === latestMeal.userId);
    return {
      kind: 'friend_meal',
      badge: 'Meal Logged',
      headline: `@${latestMeal.username} ate ${latestMeal.label}`,
      subline: formatFriendMealMacrosLine(latestMeal, unitPrefs),
      ctaLabel: mealFriend?.sharesDiet ? 'Copy Diet' : 'Friends Tab',
      ctaHref: '/progress?tab=friends',
      reactTarget: {
        targetType: 'nutrition_log',
        targetId: latestMeal.id,
        recipientId: latestMeal.userId,
        allowReactions: latestMeal.allowReactions && overview.settings.allow_reactions,
        myReaction: latestMeal.myReaction,
        reactions: latestMeal.reactions,
      },
    };
  }

  // 7. Quiet fallback
  return {
    kind: 'quiet',
    badge: 'Squad',
    headline: overview.userWorkedOutToday
      ? 'You already put work in today. Your squad is on the clock.'
      : 'Quiet day in the squad. Be the first on the board.',
    subline: `${overview.friends.length} ${overview.friends.length === 1 ? 'friend' : 'friends'} connected.`,
    ctaLabel: 'Friends Tab',
    ctaHref: '/progress?tab=friends',
  };
}
