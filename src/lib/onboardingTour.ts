export type FeatureTipId =
  | 'workout'
  | 'nutrition'
  | 'cardio'
  | 'progress'
  | 'friends'
  | 'alerts';

export interface WelcomeTourSlide {
  id: string;
  title: string;
  body: string;
}

export interface FeatureTipContent {
  id: FeatureTipId;
  title: string;
  body: string;
}

export const WELCOME_TOUR_SLIDES: WelcomeTourSlide[] = [
  {
    id: 'progression',
    title: 'Auto Progression & Deloads',
    body: 'Set targets adapt from your past sessions. Use Short mode for faster workouts, or start a Deload Week in Nutrition to auto-scale weights to 85%.',
  },
  {
    id: 'nutrition',
    title: 'Adaptive Nutrition',
    body: 'Track daily macros or follow scheduled meal plans. Log weigh-ins under Progress to calculate your real maintenance calories with Adaptive TDEE.',
  },
  {
    id: 'friends',
    title: 'Friends & PR Rivalry',
    body: 'Add training partners by @handle under Progress -> Friends to compare lifts, run weekly challenges, and see 2-day PR chase callouts while lifting. Customize privacy or Home layout anytime in Settings.',
  },
  {
    id: 'timers',
    title: 'Background Timers & Alerts',
    body: 'Rest and cardio timers keep running across tabs and locked screens. Enable Alerts in Settings to get pinged the moment a timer finishes.',
  },
];

export const FEATURE_TIPS: Record<FeatureTipId, FeatureTipContent> = {
  workout: {
    id: 'workout',
    title: 'Workout Shortcuts',
    body: 'Press the right arrow to log a set. Tap the exercise title to switch lifts mid-session, or use Regular/Short in the top right for quicker sessions.',
  },
  nutrition: {
    id: 'nutrition',
    title: 'Phases & Tracking Modes',
    body: 'Start a Cut, Lean Bulk, Maintenance, or Deload Week phase to guide targets. Switch between Meal Plan and Macro Tracking anytime in Settings.',
  },
  cardio: {
    id: 'cardio',
    title: 'Background Cardio Timer',
    body: 'Countdowns keep running if you leave this tab and send a push alert when finished. You can attach a default cardio finisher to any split in Settings.',
  },
  progress: {
    id: 'progress',
    title: 'Custom Progress Cards',
    body: 'Tap Edit in the top right to hide or reorder cards. Log 4+ weigh-ins and 7+ full nutrition days in Bodyweight & Adaptive TDEE to estimate real maintenance.',
  },
  friends: {
    id: 'friends',
    title: 'Friends & PR Chase',
    body: 'Search any lift to compare e1RM, 12-week progress, or strength-to-bodyweight ratio. When a friend hits a PR, you will see a chase pill in Workout for 2 days. Beat it to alert them back.',
  },
  alerts: {
    id: 'alerts',
    title: 'Push Alerts Tip',
    body: 'On iPhone, add COACH to your Home Screen first so push alerts work. Turn on Rest & Cardio Timers to get notified on a locked screen.',
  },
};

const WELCOME_TOUR_PREFIX = 'coach_welcome_tour_v1:';
const FEATURE_TIPS_PREFIX = 'coach_feature_tips_v1:';
const CHECKLIST_DISMISSED_PREFIX = 'coach_setup_checklist_dismissed_v1:';

export const COACH_TOUR_EVENT = 'coach:onboarding-tour-updated';

function safeUserKey(userId: string): string {
  return userId || 'anon';
}

export function hasCompletedWelcomeTour(userId: string): boolean {
  if (typeof window === 'undefined' || !userId) return true;
  try {
    return window.localStorage.getItem(`${WELCOME_TOUR_PREFIX}${safeUserKey(userId)}`) === 'done';
  } catch {
    return true;
  }
}

export function markWelcomeTourCompleted(userId: string): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.setItem(`${WELCOME_TOUR_PREFIX}${safeUserKey(userId)}`, 'done');
    window.dispatchEvent(new CustomEvent(COACH_TOUR_EVENT, { detail: { openWelcome: false } }));
  } catch {
    // ignore storage errors
  }
}

function readSeenTipsMap(userId: string): Record<string, boolean> {
  if (typeof window === 'undefined' || !userId) return {};
  try {
    const raw = window.localStorage.getItem(`${FEATURE_TIPS_PREFIX}${safeUserKey(userId)}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

export function hasSeenFeatureTip(userId: string, tipId: FeatureTipId): boolean {
  if (typeof window === 'undefined' || !userId) return true;
  return Boolean(readSeenTipsMap(userId)[tipId]);
}

export function markFeatureTipSeen(userId: string, tipId: FeatureTipId): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    const current = readSeenTipsMap(userId);
    current[tipId] = true;
    window.localStorage.setItem(
      `${FEATURE_TIPS_PREFIX}${safeUserKey(userId)}`,
      JSON.stringify(current)
    );
    window.dispatchEvent(new CustomEvent(COACH_TOUR_EVENT, { detail: { tipId } }));
  } catch {
    // ignore storage errors
  }
}

export function isSetupChecklistDismissed(userId: string): boolean {
  if (typeof window === 'undefined' || !userId) return true;
  try {
    return (
      window.localStorage.getItem(`${CHECKLIST_DISMISSED_PREFIX}${safeUserKey(userId)}`) ===
      'dismissed'
    );
  } catch {
    return true;
  }
}

export function dismissSetupChecklist(userId: string): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.setItem(
      `${CHECKLIST_DISMISSED_PREFIX}${safeUserKey(userId)}`,
      'dismissed'
    );
    window.dispatchEvent(new CustomEvent(COACH_TOUR_EVENT, { detail: { checklist: 'dismissed' } }));
  } catch {
    // ignore storage errors
  }
}

/**
 * Resets the Welcome Tour and all per-tab feature tips so the user can replay
 * the guided walkthrough from the beginning.
 */
export function replayOnboardingTour(userId: string): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.removeItem(`${WELCOME_TOUR_PREFIX}${safeUserKey(userId)}`);
    window.localStorage.removeItem(`${FEATURE_TIPS_PREFIX}${safeUserKey(userId)}`);
    window.localStorage.removeItem(`${CHECKLIST_DISMISSED_PREFIX}${safeUserKey(userId)}`);
    window.dispatchEvent(new CustomEvent(COACH_TOUR_EVENT, { detail: { openWelcome: true } }));
  } catch {
    // ignore storage errors
  }
}
