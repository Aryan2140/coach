import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_REST_SECONDS,
  adjustRestDuration,
  computeRestRemainingSeconds,
  createDefaultRestTimerState,
  formatRestClock,
  isRestTimerRunning,
  startRestTimer,
  stopRestTimer,
} from '../src/lib/restTimer.ts';

test('restTimer defaults to 3 minutes and formats M:SS cleanly', () => {
  const state = createDefaultRestTimerState();
  assert.equal(state.durationSeconds, DEFAULT_REST_SECONDS);
  assert.equal(DEFAULT_REST_SECONDS, 180);
  assert.equal(state.startedAtMs, null);
  assert.equal(formatRestClock(180), '3:00');
  assert.equal(formatRestClock(65), '1:05');
  assert.equal(formatRestClock(9), '0:09');
});

test('restTimer continues via wall-clock timestamps across app close', () => {
  const t0 = 1_700_000_000_000;
  const started = startRestTimer(createDefaultRestTimerState(), t0);

  // 45 seconds later (e.g. app was closed & reopened)
  const t45 = t0 + 45_000;
  assert.equal(isRestTimerRunning(started, t45), true);
  assert.equal(computeRestRemainingSeconds(started, t45), 135);
  assert.equal(formatRestClock(computeRestRemainingSeconds(started, t45)), '2:15');

  // 181 seconds later -> finished
  const t181 = t0 + 181_000;
  assert.equal(isRestTimerRunning(started, t181), false);
  assert.equal(computeRestRemainingSeconds(started, t181), 0);
});

test('restTimer is customisable while idle and while running', () => {
  const t0 = 1_700_000_000_000;
  let state = createDefaultRestTimerState();

  // Idle adjustment
  state = adjustRestDuration(state, -15, t0);
  assert.equal(state.durationSeconds, 165);
  assert.equal(state.startedAtMs, null);

  // Start running
  state = startRestTimer(state, t0);
  const t60 = t0 + 60_000;
  assert.equal(computeRestRemainingSeconds(state, t60), 105);

  // Add +15s while running -> remaining immediately increases to 120s
  state = adjustRestDuration(state, 15, t60);
  assert.equal(state.durationSeconds, 180);
  assert.equal(computeRestRemainingSeconds(state, t60), 120);

  // Subtracting past remaining completes the timer cleanly
  const nearEnd = t0 + 170_000;
  const finished = adjustRestDuration(state, -15, nearEnd);
  assert.equal(finished.startedAtMs, null);
  assert.equal(isRestTimerRunning(finished, nearEnd), false);

  // Stopping preserves custom duration
  const stopped = stopRestTimer(state);
  assert.equal(stopped.startedAtMs, null);
  assert.equal(stopped.durationSeconds, 180);
});
