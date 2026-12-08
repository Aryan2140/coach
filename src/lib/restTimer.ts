export const DEFAULT_REST_SECONDS = 180; // 3 minutes
export const REST_STEP_SECONDS = 15;
export const MIN_REST_SECONDS = 15;
export const MAX_REST_SECONDS = 600; // 10 minutes

export interface RestTimerState {
  durationSeconds: number;
  startedAtMs: number | null;
}

export function clampRestSeconds(seconds: number): number {
  const rounded = Math.round(seconds / REST_STEP_SECONDS) * REST_STEP_SECONDS;
  return Math.max(MIN_REST_SECONDS, Math.min(MAX_REST_SECONDS, rounded));
}

export function createDefaultRestTimerState(): RestTimerState {
  return {
    durationSeconds: DEFAULT_REST_SECONDS,
    startedAtMs: null,
  };
}

export function computeRestRemainingMs(
  state: RestTimerState,
  nowMs: number
): number {
  if (state.startedAtMs === null) {
    return state.durationSeconds * 1000;
  }
  const endsAtMs = state.startedAtMs + state.durationSeconds * 1000;
  return Math.max(0, endsAtMs - nowMs);
}

export function computeRestRemainingSeconds(
  state: RestTimerState,
  nowMs: number
): number {
  return Math.ceil(computeRestRemainingMs(state, nowMs) / 1000);
}

export function isRestTimerRunning(
  state: RestTimerState,
  nowMs: number
): boolean {
  return state.startedAtMs !== null && computeRestRemainingMs(state, nowMs) > 0;
}

export function startRestTimer(
  state: RestTimerState,
  nowMs: number
): RestTimerState {
  return {
    durationSeconds: clampRestSeconds(state.durationSeconds),
    startedAtMs: nowMs,
  };
}

export function stopRestTimer(state: RestTimerState): RestTimerState {
  return {
    durationSeconds: clampRestSeconds(state.durationSeconds),
    startedAtMs: null,
  };
}

/**
 * Adjusts the rest duration by `deltaSeconds` whether idle or running.
 * While running, adjusting duration immediately shifts the wall-clock end time
 * by updating `durationSeconds` (and completing the timer if remaining <= 0).
 */
export function adjustRestDuration(
  state: RestTimerState,
  deltaSeconds: number,
  nowMs: number
): RestTimerState {
  if (state.startedAtMs === null) {
    return {
      durationSeconds: clampRestSeconds(state.durationSeconds + deltaSeconds),
      startedAtMs: null,
    };
  }

  const nextDuration = clampRestSeconds(state.durationSeconds + deltaSeconds);
  const nextEndsAt = state.startedAtMs + nextDuration * 1000;
  if (nextEndsAt <= nowMs) {
    return {
      durationSeconds: nextDuration,
      startedAtMs: null,
    };
  }
  return {
    durationSeconds: nextDuration,
    startedAtMs: state.startedAtMs,
  };
}

export function formatRestClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function getRestStorageKey(userId: string): string {
  return `coach_rest_timer_v1_${userId}`;
}

export function readRestTimerState(
  userId: string,
  nowMs = Date.now()
): RestTimerState {
  if (typeof window === 'undefined' || !userId) {
    return createDefaultRestTimerState();
  }
  try {
    const raw = window.localStorage.getItem(getRestStorageKey(userId));
    if (!raw) return createDefaultRestTimerState();
    const parsed = JSON.parse(raw) as Partial<RestTimerState>;
    const durationSeconds =
      typeof parsed.durationSeconds === 'number' && Number.isFinite(parsed.durationSeconds)
        ? clampRestSeconds(parsed.durationSeconds)
        : DEFAULT_REST_SECONDS;
    const startedAtMs =
      typeof parsed.startedAtMs === 'number' && Number.isFinite(parsed.startedAtMs)
        ? parsed.startedAtMs
        : null;

    const state: RestTimerState = { durationSeconds, startedAtMs };
    // If timer already finished while the app was closed, clear startedAtMs cleanly
    if (startedAtMs !== null && computeRestRemainingMs(state, nowMs) <= 0) {
      return { durationSeconds, startedAtMs: null };
    }
    return state;
  } catch {
    return createDefaultRestTimerState();
  }
}

export function writeRestTimerState(userId: string, state: RestTimerState): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.setItem(getRestStorageKey(userId), JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}
