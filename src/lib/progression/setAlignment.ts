import type {
  AlignedSetSlot,
  ExerciseProgressionConfig,
  ExerciseSessionHistory,
  LoggedSetInput,
} from "./types";

export function daysSinceTimestamp(isoTimestamp: string, currentDateIso?: string): number | null {
  if (!currentDateIso) return null;
  const lastMs = new Date(isoTimestamp).getTime();
  const [y, m, d] = currentDateIso.split('-').map((n) => Number.parseInt(n, 10));
  if (!Number.isFinite(lastMs) || !Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return null;
  }
  const nowMs = Date.UTC(y, m - 1, d, 12, 0, 0);
  const diffDays = Math.floor((nowMs - lastMs) / 86_400_000);
  return diffDays >= 0 ? diffDays : 0;
}

export function roundWeight(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function roundToStep(value: number, stepKg: number): number {
  const safeStep = Math.max(0.25, stepKg);
  return roundWeight(Math.max(safeStep, Math.round(value / safeStep) * safeStep));
}

export function computeEpleyE1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

/**
 * Aligns non-warmup working sets of a session into 0-based working set slots (`0 .. targetSets - 1`).
 * Handles:
 * - Preceding warmup sets (e.g. warmup set 1, working sets 2,3,4 -> slots 0,1,2)
 * - Duplicate setNumber rows (keeps the latest loggedAt)
 * - Missing / skipped set numbers (e.g. sets 1 and 3 -> slot 0 and slot 2, slot 1 = null)
 * - Short vs. regular set counts
 * - Bodyweight exercises (`weightKg === 0`)
 */
export function alignWorkingSetsToSlots(
  sets: LoggedSetInput[],
  targetSets: number
): Array<AlignedSetSlot | null> {
  const safeTarget = Math.max(1, targetSets);
  const slots: Array<AlignedSetSlot | null> = Array(safeTarget).fill(null);
  if (!sets || sets.length === 0) return slots;

  const validOrdered = [...sets]
    .filter((s) => Number.isFinite(Number(s.weightKg)) && Number(s.weightKg) >= 0 && s.reps > 0)
    .sort((a, b) => {
      if (a.setNumber !== b.setNumber) return a.setNumber - b.setNumber;
      const ta = a.loggedAt ? new Date(a.loggedAt).getTime() : 0;
      const tb = b.loggedAt ? new Date(b.loggedAt).getTime() : 0;
      return ta - tb;
    });

  // Deduplicate by setNumber (keeping the latest entry for each setNumber)
  const dedupedWorkingByNum = new Map<number, LoggedSetInput>();
  const warmupNumbers: number[] = [];

  for (const s of validOrdered) {
    if (s.isWarmup) {
      warmupNumbers.push(s.setNumber);
      continue;
    }
    dedupedWorkingByNum.set(s.setNumber, s);
  }

  const working = Array.from(dedupedWorkingByNum.values()).sort(
    (a, b) => a.setNumber - b.setNumber
  );
  if (working.length === 0) return slots;

  const firstWorkingNum = working[0].setNumber;
  const precedingWarmups = warmupNumbers.filter((n) => n < firstWorkingNum).length;

  // If set numbers start beyond targetSets with no warmups (e.g. legacy/unscheduled numbering),
  // fall back to sequential 0-based indexing so sets are never dropped.
  const shiftedStart = firstWorkingNum - precedingWarmups;
  const useSequentialFallback = shiftedStart > safeTarget || shiftedStart < 1;

  for (let i = 0; i < working.length; i += 1) {
    const s = working[i];
    const slotIdx = useSequentialFallback
      ? i
      : Math.max(0, s.setNumber - precedingWarmups - 1);
    if (slotIdx >= 0 && slotIdx < safeTarget) {
      slots[slotIdx] = {
        setNumber: s.setNumber,
        weightKg: roundWeight(Number(s.weightKg)),
        reps: Math.round(s.reps),
        isEstimated: Boolean(s.isEstimated),
      };
    }
  }

  return slots;
}

export function getWorkingSetsRaw(session: ExerciseSessionHistory): LoggedSetInput[] {
  return [...session.sets]
    .filter(
      (s) =>
        !s.isWarmup &&
        Number.isFinite(Number(s.weightKg)) &&
        Number(s.weightKg) >= 0 &&
        s.reps > 0
    )
    .sort((a, b) => a.setNumber - b.setNumber);
}

/**
 * Checks whether a single logged working set genuinely beat its prior set baseline.
 */
export function didSetImprove(
  current: { weightKg: number; reps: number; isEstimated?: boolean },
  previousWeightKg: number | null,
  previousReps: number,
  repMin: number
): boolean {
  if (current.isEstimated) return false;
  if (previousWeightKg === null || previousReps <= 0) return false;

  const currW = roundWeight(Number(current.weightKg));
  const prevW = roundWeight(previousWeightKg);
  const currR = Math.round(current.reps);
  const prevR = Math.round(previousReps);

  // Clean load increase while staying at/above repMin
  if (currW > prevW + 0.001) {
    return currR >= Math.max(1, repMin);
  }
  // Clean rep increase at the same weight
  if (Math.abs(currW - prevW) <= 0.001 && currR > prevR) {
    return true;
  }
  return false;
}

/**
 * Compares two clean sessions (per-set aligned) to determine whether the lifter progressed.
 */
export function didSessionImprove(
  currentSlots: Array<AlignedSetSlot | null>,
  previousSlots: Array<AlignedSetSlot | null>,
  repMin: number
): boolean {
  let anyImproved = false;
  let significantRegression = false;
  let matchedCount = 0;

  const len = Math.min(currentSlots.length, previousSlots.length);
  for (let i = 0; i < len; i += 1) {
    const curr = currentSlots[i];
    const prev = previousSlots[i];
    if (!curr || !prev) continue;
    matchedCount += 1;

    if (didSetImprove(curr, prev.weightKg, prev.reps, repMin)) {
      anyImproved = true;
    } else if (
      curr.weightKg < prev.weightKg - 0.001 ||
      (Math.abs(curr.weightKg - prev.weightKg) <= 0.001 && curr.reps <= prev.reps - 2)
    ) {
      significantRegression = true;
    }
  }

  if (matchedCount === 0) return false;
  return anyImproved && !significantRegression;
}

export function didSessionRegressSignificantly(
  currentSlots: Array<AlignedSetSlot | null>,
  previousSlots: Array<AlignedSetSlot | null>
): boolean {
  const len = Math.min(currentSlots.length, previousSlots.length);
  let matched = 0;
  let repDelta = 0;
  let droppedWeight = false;

  for (let i = 0; i < len; i += 1) {
    const curr = currentSlots[i];
    const prev = previousSlots[i];
    if (!curr || !prev) continue;
    matched += 1;
    if (curr.weightKg < prev.weightKg - 0.001) {
      droppedWeight = true;
    } else if (Math.abs(curr.weightKg - prev.weightKg) <= 0.001) {
      repDelta += curr.reps - prev.reps;
    }
  }

  if (matched === 0) return false;
  return droppedWeight || repDelta <= -2;
}

export function hasMixedWeightsAcrossSlots(slots: Array<AlignedSetSlot | null>): boolean {
  const weights = slots
    .filter((s): s is AlignedSetSlot => Boolean(s))
    .map((s) => s.weightKg);
  if (weights.length <= 1) return false;
  const first = weights[0];
  return weights.some((w) => Math.abs(w - first) > 0.01);
}

/**
 * Counts consecutive clean sessions (standalone mode) where per-set performance failed to improve.
 */
export function countStandaloneConsecutiveStalls(
  cleanSessionsNewestFirst: Array<{
    startedAt: string;
    slots: Array<AlignedSetSlot | null>;
  }>,
  targetSets: number,
  repMin: number,
  repMax: number
): number {
  if (cleanSessionsNewestFirst.length < 2) return 0;

  const latest = cleanSessionsNewestFirst[0];
  const latestFilled = latest.slots.filter((s): s is AlignedSetSlot => Boolean(s));
  const alreadyToppedOut =
    latestFilled.length >= targetSets &&
    latestFilled.every((s) => s.reps >= repMax);
  if (alreadyToppedOut) return 0;

  let count = 1;
  for (let i = 1; i < cleanSessionsNewestFirst.length; i += 1) {
    const newer = cleanSessionsNewestFirst[i - 1];
    const older = cleanSessionsNewestFirst[i];
    if (didSessionImprove(newer.slots, older.slots, repMin)) {
      break;
    }
    // Check that weights weren't dramatically rescaled between sessions
    let comparable = false;
    for (let sIdx = 0; sIdx < targetSets; sIdx += 1) {
      const nSlot = newer.slots[sIdx];
      const oSlot = older.slots[sIdx];
      if (nSlot && oSlot && Math.abs(nSlot.weightKg - oSlot.weightKg) <= 0.01) {
        comparable = true;
      }
    }
    if (!comparable) break;
    count += 1;
  }

  return count >= 2 ? count : 0;
}

/**
 * Science-Based Per-Set Progression Engine.
 *
 * Key principles:
 * 1. Per-set independence: Every working set tracks its OWN weight & reps by working set slot.
 *    Never pairs Set 1's reps with Set 2's heavier weight or vice-versa.
 * 2. Focused overload: When an exercise is targeted, pushes only `maxSetsToPush` (default 1) set
 *    per session rather than pushing every set simultaneously.
 * 3. Live intra-session adaptation: If Set 1 improves today (e.g. 50x6 -> 50x7), Set 2 holds steady
 *    (55x7). If Set 1 does NOT improve (stays 50x6), the improvement opportunity dynamically shifts
 *    to Set 2 (55x8)!
 * 4. Respects split-level wave scheduling (`isTargeted`) and post-miss cooldowns (`cooldownRemainingSessions`).
 * 5. Handles straight-set mastery, ramping/back-off sets, warmups, skipped set numbers, short vs regular
 *    set counts, estimated sets, bodyweight (0 kg), rep-range rescaling, and fatigue deloads.
 */
