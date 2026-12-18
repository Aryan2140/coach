import {
  buildDeterministicSplitPlan,
  computeSplitPlanHash,
  type SplitPlanExerciseInput,
} from './splitProgressionPlanner';
import { formatMassString, type UnitPreferences } from './units';
import type {
  ProgressionModelStyle,
  SplitProgressionPlan,
} from '../types/database';

export interface LoggedSetInput {
  setLogId?: string;
  setNumber: number;
  weightKg: number;
  reps: number;
  isEstimated: boolean;
  isWarmup?: boolean;
  loggedAt?: string;
  splitExerciseId?: string | null;
}

export interface ExerciseSessionHistory {
  workoutLogId: string;
  startedAt: string;
  sets: LoggedSetInput[];
}

export interface ExerciseProgressionConfig {
  exerciseId: string;
  exerciseName: string;
  targetSets: number;
  repMin: number;
  repMax: number;
  weightStepKg: number;
}

export type ProgressionAction =
  | 'baseline'
  | 'confirm_estimated'
  | 'maintain'
  | 'cooldown'
  | 'increase_weight'
  | 'add_reps'
  | 'deload'
  | 'rescale';

export interface SetProgressionTarget {
  setIndex: number;
  targetWeightKg: number | null;
  previousWeightKg: number | null;
  targetReps: number;
  previousReps: number;
  hasPreviousSet: boolean;
  action: ProgressionAction;
  isTargetedSet: boolean;
  reason: string;
}

export interface NextSessionTarget {
  exerciseId: string;
  exerciseName: string;
  action: ProgressionAction;
  targetWeightKg: number | null;
  previousWeightKg: number | null;
  targetWeightsPerSet: (number | null)[];
  previousWeightsPerSet: (number | null)[];
  targetRepsPerSet: number[];
  previousRepsPerSet: number[];
  setTargets: SetProgressionTarget[];
  targetedSetIndices: number[];
  isExerciseTargeted: boolean;
  cooldownRemainingSessions: number;
  sessionImprovementAchieved: boolean;
  isCloseToJump: boolean;
  repsRemainingToJump: number;
  isStalled: boolean;
  stalledSessionsCount: number;
  lastCleanSessionAt: string | null;
  rationale: string;
}

export interface CalculateTargetOptions {
  /** Whether this exercise is selected to progress in today's session wave (defaults to true for standalone calls). */
  isTargeted?: boolean;
  /** Remaining sessions on cooldown after a missed progression attempt. */
  cooldownRemainingSessions?: number;
  /** Maximum number of sets to push in a single session for this exercise (defaults to 1). */
  maxSetsToPush?: number;
  /** Progression style from the split plan. */
  progressionStyle?: ProgressionModelStyle;
  /** Sets already logged today in the active session for live intra-session adaptation. */
  todayLoggedSets?: LoggedSetInput[];
  /** Consecutive missed targeted attempts tracked by split-level wave simulation. */
  missedAttemptCount?: number;
  /** Current local YYYY-MM-DD date; enables science-based detraining/layoff guards (14d+ hold, 28d+ re-acclimation). */
  currentDateIso?: string;
}

interface AlignedSetSlot {
  setNumber: number;
  weightKg: number;
  reps: number;
  isEstimated: boolean;
}

function daysSinceTimestamp(isoTimestamp: string, currentDateIso?: string): number | null {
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

function roundWeight(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function roundToStep(value: number, stepKg: number): number {
  const safeStep = Math.max(0.25, stepKg);
  return roundWeight(Math.max(safeStep, Math.round(value / safeStep) * safeStep));
}

function computeEpleyE1RM(weightKg: number, reps: number): number {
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

function getWorkingSetsRaw(session: ExerciseSessionHistory): LoggedSetInput[] {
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

function didSessionRegressSignificantly(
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

function hasMixedWeightsAcrossSlots(slots: Array<AlignedSetSlot | null>): boolean {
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
function countStandaloneConsecutiveStalls(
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
export function calculateNextSessionTarget(
  config: ExerciseProgressionConfig,
  sessions: ExerciseSessionHistory[],
  optionsOrActiveSetNumber?: number | CalculateTargetOptions
): NextSessionTarget {
  const options: CalculateTargetOptions =
    typeof optionsOrActiveSetNumber === 'object' && optionsOrActiveSetNumber !== null
      ? optionsOrActiveSetNumber
      : {};

  const targetSets = Math.max(1, Math.round(config.targetSets));
  const repMin = Math.max(1, Math.round(config.repMin));
  const repMax = Math.max(repMin, Math.round(config.repMax));
  const stepKg = Math.max(0.25, Number(config.weightStepKg) || 2.5);
  const isTargeted = options.isTargeted ?? true;
  const cooldownRemainingSessions = Math.max(
    0,
    Math.round(options.cooldownRemainingSessions ?? 0)
  );
  const maxSetsToPush = Math.max(1, Math.min(targetSets, Math.round(options.maxSetsToPush ?? 1)));

  const sortedWithWorking = [...sessions]
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
    .map((s) => ({
      ...s,
      workingRaw: getWorkingSetsRaw(s),
      slots: alignWorkingSetsToSlots(s.sets, targetSets),
    }))
    .filter((s) => s.workingRaw.length > 0);

  // 1. Baseline: no working history yet
  if (sortedWithWorking.length === 0) {
    const setTargets: SetProgressionTarget[] = Array.from({ length: targetSets }, (_, idx) => ({
      setIndex: idx,
      targetWeightKg: null,
      previousWeightKg: null,
      targetReps: repMin,
      previousReps: 0,
      hasPreviousSet: false,
      action: 'baseline',
      isTargetedSet: false,
      reason: `Set baseline (${repMin}-${repMax} reps).`,
    }));

    return {
      exerciseId: config.exerciseId,
      exerciseName: config.exerciseName,
      action: 'baseline',
      targetWeightKg: null,
      previousWeightKg: null,
      targetWeightsPerSet: Array(targetSets).fill(null),
      previousWeightsPerSet: Array(targetSets).fill(null),
      targetRepsPerSet: Array(targetSets).fill(repMin),
      previousRepsPerSet: [],
      setTargets,
      targetedSetIndices: [],
      isExerciseTargeted: false,
      cooldownRemainingSessions: 0,
      sessionImprovementAchieved: false,
      isCloseToJump: false,
      repsRemainingToJump: targetSets * repMax,
      isStalled: false,
      stalledSessionsCount: 0,
      lastCleanSessionAt: null,
      rationale: `Set baseline for ${targetSets} x ${repMin}-${repMax} reps.`,
    };
  }

  const latest = sortedWithWorking[0];
  const latestWasEstimated = latest.workingRaw.some((s) => s.isEstimated);

  const cleanSessions = sortedWithWorking.filter((s) =>
    s.workingRaw.every((set) => !set.isEstimated)
  );
  const lastClean = cleanSessions[0] ?? null;
  const reference = lastClean ?? latest;

  // Build per-set baseline arrays from the reference session (falling back cleanly for any missing set index)
  const prevWeightsPerSet: (number | null)[] = [];
  const prevRepsPerSet: number[] = [];
  const hasPrevForSlot: boolean[] = [];

  // Precompute fallback weight/reps from reference session in case a slot was skipped (e.g. short mode -> regular mode)
  let lastSeenSlot: AlignedSetSlot | null = null;
  const firstKnownSlot =
    reference.slots.find((s): s is AlignedSetSlot => Boolean(s)) ?? null;

  for (let idx = 0; idx < targetSets; idx += 1) {
    const direct = reference.slots[idx];
    if (direct) {
      prevWeightsPerSet.push(direct.weightKg);
      prevRepsPerSet.push(direct.reps);
      hasPrevForSlot.push(true);
      lastSeenSlot = direct;
    } else {
      // Check one earlier clean session for this exact set index before borrowing from adjacent slot
      const olderDirect =
        cleanSessions
          .slice(1, 3)
          .map((cs) => cs.slots[idx])
          .find((s): s is AlignedSetSlot => Boolean(s)) ?? null;

      if (olderDirect) {
        prevWeightsPerSet.push(olderDirect.weightKg);
        prevRepsPerSet.push(olderDirect.reps);
        hasPrevForSlot.push(false);
        lastSeenSlot = olderDirect;
      } else {
        const neighbor = lastSeenSlot ?? firstKnownSlot;
        prevWeightsPerSet.push(neighbor ? neighbor.weightKg : null);
        prevRepsPerSet.push(
          neighbor
            ? Math.max(repMin, Math.min(repMax, neighbor.reps - 1))
            : repMin
        );
        hasPrevForSlot.push(false);
      }
    }
  }

  // 2. Estimated latest session: confirm clean reps before any progression
  if (latestWasEstimated) {
    const setTargets: SetProgressionTarget[] = Array.from({ length: targetSets }, (_, idx) => ({
      setIndex: idx,
      targetWeightKg: prevWeightsPerSet[idx],
      previousWeightKg: prevWeightsPerSet[idx],
      targetReps: prevRepsPerSet[idx] > 0 ? prevRepsPerSet[idx] : repMin,
      previousReps: hasPrevForSlot[idx] ? prevRepsPerSet[idx] : 0,
      hasPreviousSet: hasPrevForSlot[idx],
      action: 'confirm_estimated',
      isTargetedSet: false,
      reason: 'Confirm clean reps before progressing.',
    }));

    return {
      exerciseId: config.exerciseId,
      exerciseName: config.exerciseName,
      action: 'confirm_estimated',
      targetWeightKg: setTargets[0]?.targetWeightKg ?? null,
      previousWeightKg: setTargets[0]?.previousWeightKg ?? null,
      targetWeightsPerSet: setTargets.map((s) => s.targetWeightKg),
      previousWeightsPerSet: setTargets.map((s) => s.previousWeightKg),
      targetRepsPerSet: setTargets.map((s) => s.targetReps),
      previousRepsPerSet: setTargets.map((s) => s.previousReps),
      setTargets,
      targetedSetIndices: [],
      isExerciseTargeted: false,
      cooldownRemainingSessions: 0,
      sessionImprovementAchieved: false,
      isCloseToJump: false,
      repsRemainingToJump: setTargets.reduce(
        (acc, s) => acc + Math.max(0, repMax - s.targetReps),
        0
      ),
      isStalled: false,
      stalledSessionsCount: 0,
      lastCleanSessionAt: lastClean?.startedAt ?? null,
      rationale: 'Confirm clean reps before adding load.',
    };
  }

  const filledRefSlots = reference.slots.filter((s): s is AlignedSetSlot => Boolean(s));
  const mixedWeights = hasMixedWeightsAcrossSlots(reference.slots);

  // 3. Smart rep-range rescaling if ALL logged clean sets in the reference session fall outside [repMin, repMax]
  const refSetsOutsideWindow =
    filledRefSlots.length > 0 &&
    filledRefSlots.every((s) => s.reps > repMax || s.reps < repMin) &&
    filledRefSlots.some((s) => s.weightKg > 0);

  if (refSetsOutsideWindow) {
    let bestOverallE1RM = 0;
    for (const sess of cleanSessions) {
      for (const s of sess.workingRaw) {
        const e1rm = computeEpleyE1RM(Number(s.weightKg) || 0, s.reps);
        if (e1rm > bestOverallE1RM) bestOverallE1RM = e1rm;
      }
    }

    const setTargets: SetProgressionTarget[] = Array.from({ length: targetSets }, (_, idx) => {
      const prevW = prevWeightsPerSet[idx];
      const prevR = prevRepsPerSet[idx];
      let rescaledW = prevW;
      if (mixedWeights && prevW !== null && prevW > 0 && prevR > 0) {
        const setE1RM = computeEpleyE1RM(prevW, prevR);
        rescaledW = roundToStep(setE1RM / (1 + repMin / 30), stepKg);
      } else if (bestOverallE1RM > 0) {
        rescaledW = roundToStep(bestOverallE1RM / (1 + repMin / 30), stepKg);
      }

      return {
        setIndex: idx,
        targetWeightKg: rescaledW,
        previousWeightKg: prevW,
        targetReps: repMin,
        previousReps: hasPrevForSlot[idx] ? prevR : 0,
        hasPreviousSet: hasPrevForSlot[idx],
        action: 'rescale',
        isTargetedSet: false,
        reason: `Rescaled for ${repMin}-${repMax} rep range.`,
      };
    });

    const primaryWeight = setTargets[0]?.targetWeightKg ?? null;
    return {
      exerciseId: config.exerciseId,
      exerciseName: config.exerciseName,
      action: 'rescale',
      targetWeightKg: primaryWeight,
      previousWeightKg: prevWeightsPerSet[0] ?? null,
      targetWeightsPerSet: setTargets.map((s) => s.targetWeightKg),
      previousWeightsPerSet: prevWeightsPerSet,
      targetRepsPerSet: setTargets.map((s) => s.targetReps),
      previousRepsPerSet: setTargets.map((s) => s.previousReps),
      setTargets,
      targetedSetIndices: [],
      isExerciseTargeted: false,
      cooldownRemainingSessions: 0,
      sessionImprovementAchieved: false,
      isCloseToJump: false,
      repsRemainingToJump: targetSets * Math.max(0, repMax - repMin),
      isStalled: false,
      stalledSessionsCount: 0,
      lastCleanSessionAt: reference.startedAt,
      rationale: `Rescaled load to ${primaryWeight ?? 0} kg x ${repMin} for ${repMin}-${repMax} range.`,
    };
  }

  // 3b. Science-based detraining / layoff guard (when currentDateIso is supplied)
  const layoffDays = daysSinceTimestamp(reference.startedAt, options.currentDateIso);
  if (layoffDays !== null && layoffDays >= 28) {
    const setTargets: SetProgressionTarget[] = Array.from({ length: targetSets }, (_, idx) => {
      const prevW = prevWeightsPerSet[idx];
      const reacclimateW =
        prevW !== null && prevW > 0 ? roundToStep(prevW * 0.9, stepKg) : prevW;
      return {
        setIndex: idx,
        targetWeightKg: reacclimateW,
        previousWeightKg: prevW,
        targetReps: repMin,
        previousReps: hasPrevForSlot[idx] ? prevRepsPerSet[idx] : 0,
        hasPreviousSet: hasPrevForSlot[idx],
        action: 'deload',
        isTargetedSet: false,
        reason: 'Re-acclimate at -10% load after a 4+ week break.',
      };
    });
    const primaryW = setTargets[0]?.targetWeightKg ?? null;
    return {
      exerciseId: config.exerciseId,
      exerciseName: config.exerciseName,
      action: 'deload',
      targetWeightKg: primaryW,
      previousWeightKg: prevWeightsPerSet[0] ?? null,
      targetWeightsPerSet: setTargets.map((s) => s.targetWeightKg),
      previousWeightsPerSet: prevWeightsPerSet,
      targetRepsPerSet: setTargets.map((s) => s.targetReps),
      previousRepsPerSet: setTargets.map((s) => s.previousReps),
      setTargets,
      targetedSetIndices: [],
      isExerciseTargeted: false,
      cooldownRemainingSessions: 0,
      sessionImprovementAchieved: false,
      isCloseToJump: false,
      repsRemainingToJump: targetSets * Math.max(0, repMax - repMin),
      isStalled: false,
      stalledSessionsCount: 0,
      lastCleanSessionAt: reference.startedAt,
      rationale: `Re-acclimate after a ${layoffDays}-day break (-10% load to limit DOMS).`,
    };
  }

  if (layoffDays !== null && layoffDays >= 14) {
    const setTargets: SetProgressionTarget[] = Array.from({ length: targetSets }, (_, idx) => ({
      setIndex: idx,
      targetWeightKg: prevWeightsPerSet[idx],
      previousWeightKg: prevWeightsPerSet[idx],
      targetReps: prevRepsPerSet[idx],
      previousReps: hasPrevForSlot[idx] ? prevRepsPerSet[idx] : 0,
      hasPreviousSet: hasPrevForSlot[idx],
      action: 'maintain',
      isTargetedSet: false,
      reason: 'Welcome back. Match prior sets cleanly before pushing.',
    }));
    return {
      exerciseId: config.exerciseId,
      exerciseName: config.exerciseName,
      action: 'maintain',
      targetWeightKg: prevWeightsPerSet[0] ?? null,
      previousWeightKg: prevWeightsPerSet[0] ?? null,
      targetWeightsPerSet: prevWeightsPerSet,
      previousWeightsPerSet: prevWeightsPerSet,
      targetRepsPerSet: [...prevRepsPerSet],
      previousRepsPerSet: setTargets.map((s) => s.previousReps),
      setTargets,
      targetedSetIndices: [],
      isExerciseTargeted: false,
      cooldownRemainingSessions: 0,
      sessionImprovementAchieved: false,
      isCloseToJump: false,
      repsRemainingToJump: Array.from({ length: targetSets }, (_, idx) =>
        hasPrevForSlot[idx] ? Math.max(0, repMax - prevRepsPerSet[idx]) : Math.max(0, repMax - repMin)
      ).reduce((sum, r) => sum + r, 0),
      isStalled: false,
      stalledSessionsCount: 0,
      lastCleanSessionAt: reference.startedAt,
      rationale: `Welcome back after ${layoffDays} days. Match prior sets cleanly before pushing.`,
    };
  }

  // Compute stall metrics (split-aware missed attempts when provided, otherwise standalone plateau counter)
  const standaloneStallCount = countStandaloneConsecutiveStalls(
    cleanSessions,
    targetSets,
    repMin,
    repMax
  );
  const effectiveMissedAttempts = options.missedAttemptCount;
  const shouldDeload =
    effectiveMissedAttempts !== undefined
      ? effectiveMissedAttempts >= 2
      : standaloneStallCount >= 3;
  const stalledSessionsCount =
    effectiveMissedAttempts !== undefined
      ? effectiveMissedAttempts >= 2
        ? 3
        : effectiveMissedAttempts
      : standaloneStallCount;
  const isStalled =
    effectiveMissedAttempts !== undefined
      ? effectiveMissedAttempts >= 2
      : standaloneStallCount >= 2;

  // 4. Deload after confirmed plateau
  if (shouldDeload) {
    const setTargets: SetProgressionTarget[] = Array.from({ length: targetSets }, (_, idx) => {
      const prevW = prevWeightsPerSet[idx];
      const deloadW =
        prevW !== null && prevW > 0 ? roundToStep(prevW * 0.9, stepKg) : prevW;
      return {
        setIndex: idx,
        targetWeightKg: deloadW,
        previousWeightKg: prevW,
        targetReps: repMin,
        previousReps: hasPrevForSlot[idx] ? prevRepsPerSet[idx] : 0,
        hasPreviousSet: hasPrevForSlot[idx],
        action: 'deload',
        isTargetedSet: false,
        reason: 'Deload 10% to clear accumulated fatigue.',
      };
    });

    const primaryDeload = setTargets[0]?.targetWeightKg ?? null;
    return {
      exerciseId: config.exerciseId,
      exerciseName: config.exerciseName,
      action: 'deload',
      targetWeightKg: primaryDeload,
      previousWeightKg: prevWeightsPerSet[0] ?? null,
      targetWeightsPerSet: setTargets.map((s) => s.targetWeightKg),
      previousWeightsPerSet: prevWeightsPerSet,
      targetRepsPerSet: setTargets.map((s) => s.targetReps),
      previousRepsPerSet: setTargets.map((s) => s.previousReps),
      setTargets,
      targetedSetIndices: [],
      isExerciseTargeted: false,
      cooldownRemainingSessions: 0,
      sessionImprovementAchieved: false,
      isCloseToJump: false,
      repsRemainingToJump: targetSets * Math.max(0, repMax - repMin),
      isStalled: true,
      stalledSessionsCount: Math.max(3, stalledSessionsCount),
      lastCleanSessionAt: reference.startedAt,
      rationale: `Plateau detected. Deload 10% to ${primaryDeload ?? 0} kg to reset fatigue.`,
    };
  }

  // Compute remaining reps to top-of-range across sets with prior history
  const repsRemainingToJump = Array.from({ length: targetSets }, (_, idx) =>
    hasPrevForSlot[idx] ? Math.max(0, repMax - prevRepsPerSet[idx]) : Math.max(0, repMax - repMin)
  ).reduce((sum, r) => sum + r, 0);

  const allSlotsPresentAndAtMax =
    hasPrevForSlot.every(Boolean) &&
    prevRepsPerSet.every((r) => r >= repMax);

  // Modern low-volume hypertrophy rule:
  // - If doing 2 straight working sets and Set 1 hit repMax while Set 2 hit repMax - 1 (e.g. 8, 7 in 6-8),
  //   both sets are at/near ceiling so step up weight on BOTH sets rather than waiting an extra week for 1 rep.
  // - Or on any set count, if Set 1 overshot repMax (> repMax) and every other set is >= repMax - 1, step up all sets.
  const nearCeilingDualSetJump =
    !mixedWeights &&
    hasPrevForSlot.every(Boolean) &&
    targetSets === 2 &&
    repMax - repMin >= 2 &&
    prevRepsPerSet[0] >= repMax &&
    prevRepsPerSet[1] >= repMax - 1;

  const overshootAllSetsJump =
    !mixedWeights &&
    hasPrevForSlot.every(Boolean) &&
    prevRepsPerSet[0] > repMax &&
    prevRepsPerSet.every((r) => r >= repMax - 1);

  // 5. Cooldown after a missed targeted attempt: hold steady, do not push
  if (cooldownRemainingSessions > 0) {
    const setTargets: SetProgressionTarget[] = Array.from({ length: targetSets }, (_, idx) => ({
      setIndex: idx,
      targetWeightKg: prevWeightsPerSet[idx],
      previousWeightKg: prevWeightsPerSet[idx],
      targetReps: prevRepsPerSet[idx],
      previousReps: hasPrevForSlot[idx] ? prevRepsPerSet[idx] : 0,
      hasPreviousSet: hasPrevForSlot[idx],
      action: 'cooldown',
      isTargetedSet: false,
      reason: 'Consolidate previous load and reps on cooldown.',
    }));

    return {
      exerciseId: config.exerciseId,
      exerciseName: config.exerciseName,
      action: 'cooldown',
      targetWeightKg: prevWeightsPerSet[0] ?? null,
      previousWeightKg: prevWeightsPerSet[0] ?? null,
      targetWeightsPerSet: prevWeightsPerSet,
      previousWeightsPerSet: prevWeightsPerSet,
      targetRepsPerSet: [...prevRepsPerSet],
      previousRepsPerSet: setTargets.map((s) => s.previousReps),
      setTargets,
      targetedSetIndices: [],
      isExerciseTargeted: false,
      cooldownRemainingSessions,
      sessionImprovementAchieved: false,
      isCloseToJump: false,
      repsRemainingToJump,
      isStalled,
      stalledSessionsCount,
      lastCleanSessionAt: reference.startedAt,
      rationale: `Cooldown (${cooldownRemainingSessions} session${
        cooldownRemainingSessions === 1 ? '' : 's'
      } left). Match prior sets to recover before pushing again.`,
    };
  }

  // 6. Not targeted in today's wave: maintain per-set weights & reps cleanly
  if (!isTargeted) {
    const setTargets: SetProgressionTarget[] = Array.from({ length: targetSets }, (_, idx) => ({
      setIndex: idx,
      targetWeightKg: prevWeightsPerSet[idx],
      previousWeightKg: prevWeightsPerSet[idx],
      targetReps: prevRepsPerSet[idx],
      previousReps: hasPrevForSlot[idx] ? prevRepsPerSet[idx] : 0,
      hasPreviousSet: hasPrevForSlot[idx],
      action: 'maintain',
      isTargetedSet: false,
      reason: 'Maintain weight and reps today.',
    }));

    return {
      exerciseId: config.exerciseId,
      exerciseName: config.exerciseName,
      action: 'maintain',
      targetWeightKg: prevWeightsPerSet[0] ?? null,
      previousWeightKg: prevWeightsPerSet[0] ?? null,
      targetWeightsPerSet: prevWeightsPerSet,
      previousWeightsPerSet: prevWeightsPerSet,
      targetRepsPerSet: [...prevRepsPerSet],
      previousRepsPerSet: setTargets.map((s) => s.previousReps),
      setTargets,
      targetedSetIndices: [],
      isExerciseTargeted: false,
      cooldownRemainingSessions: 0,
      sessionImprovementAchieved: false,
      isCloseToJump: false,
      repsRemainingToJump,
      isStalled,
      stalledSessionsCount,
      lastCleanSessionAt: reference.startedAt,
      rationale: 'Maintain current sets while other exercises progress today.',
    };
  }

  // 7. TARGETED EXERCISE: Straight-set full mastery, dual-set near-ceiling dominance, or overshoot -> step up load across all sets
  if (!mixedWeights && (allSlotsPresentAndAtMax || nearCeilingDualSetJump || overshootAllSetsJump)) {
    const baseWeight = prevWeightsPerSet[0] ?? 0;
    const nextWeight = roundWeight(baseWeight + stepKg);
    const jumpReason = allSlotsPresentAndAtMax
      ? `All ${targetSets} sets hit ${repMax} reps. Step up load and reset to ${repMin}.`
      : overshootAllSetsJump
      ? `Overshot ${repMax} reps cleanly. Step up load and reset to ${repMin}.`
      : `Both sets near top of ${repMin}-${repMax} range. Step up load together and reset to ${repMin}.`;

    const setTargets: SetProgressionTarget[] = Array.from({ length: targetSets }, (_, idx) => ({
      setIndex: idx,
      targetWeightKg: nextWeight,
      previousWeightKg: baseWeight,
      targetReps: repMin,
      previousReps: prevRepsPerSet[idx],
      hasPreviousSet: true,
      action: 'increase_weight',
      isTargetedSet: true,
      reason: jumpReason,
    }));

    return {
      exerciseId: config.exerciseId,
      exerciseName: config.exerciseName,
      action: 'increase_weight',
      targetWeightKg: nextWeight,
      previousWeightKg: baseWeight,
      targetWeightsPerSet: Array(targetSets).fill(nextWeight),
      previousWeightsPerSet: prevWeightsPerSet,
      targetRepsPerSet: Array(targetSets).fill(repMin),
      previousRepsPerSet: [...prevRepsPerSet],
      setTargets,
      targetedSetIndices: Array.from({ length: targetSets }, (_, idx) => idx),
      isExerciseTargeted: true,
      cooldownRemainingSessions: 0,
      sessionImprovementAchieved: false,
      isCloseToJump: false,
      repsRemainingToJump: 0,
      isStalled: false,
      stalledSessionsCount: 0,
      lastCleanSessionAt: reference.startedAt,
      rationale: jumpReason,
    };
  }

  // 8. TARGETED EXERCISE: Per-Set Focused Overload with Live Intra-Session Adaptation
  const todaySlots = options.todayLoggedSets
    ? alignWorkingSetsToSlots(options.todayLoggedSets, targetSets)
    : Array<AlignedSetSlot | null>(targetSets).fill(null);

  // Check how many sets logged TODAY already beat their own previous set baseline
  let improvementsAchievedToday = 0;
  for (let idx = 0; idx < targetSets; idx += 1) {
    const todaySet = todaySlots[idx];
    if (
      todaySet &&
      hasPrevForSlot[idx] &&
      didSetImprove(todaySet, prevWeightsPerSet[idx], prevRepsPerSet[idx], repMin)
    ) {
      improvementsAchievedToday += 1;
    }
  }

  const remainingPushes = Math.max(0, maxSetsToPush - improvementsAchievedToday);
  const targetedSetIndices: number[] = [];

  if (remainingPushes > 0) {
    for (let idx = 0; idx < targetSets; idx += 1) {
      if (targetedSetIndices.length >= remainingPushes) break;
      // Skip sets already logged today (if an earlier set failed to improve, the push shifts here!)
      if (todaySlots[idx] !== null) continue;
      if (!hasPrevForSlot[idx]) continue;

      if (!mixedWeights) {
        // Straight sets: push the first lagging set below repMax
        if (prevRepsPerSet[idx] < repMax) {
          targetedSetIndices.push(idx);
        }
      } else {
        // Mixed-weight / ramping / back-off sets: each set progresses independently
        // (adds +1 rep if below repMax, or steps up THAT set's weight if already at repMax)
        targetedSetIndices.push(idx);
      }
    }
  }

  const targetedIndexSet = new Set(targetedSetIndices);
  const setTargets: SetProgressionTarget[] = Array.from({ length: targetSets }, (_, idx) => {
    const prevW = prevWeightsPerSet[idx];
    const prevR = prevRepsPerSet[idx];
    const hasPrev = hasPrevForSlot[idx];

    // Auto-regulation for severely under-range sets (2+ reps below repMin -> load too heavy for hypertrophy zone)
    if (hasPrev && prevR <= repMin - 2 && prevW !== null && prevW > stepKg) {
      const easedW = roundWeight(Math.max(stepKg, prevW - stepKg));
      return {
        setIndex: idx,
        targetWeightKg: easedW,
        previousWeightKg: prevW,
        targetReps: repMin,
        previousReps: prevR,
        hasPreviousSet: true,
        action: 'rescale',
        isTargetedSet: false,
        reason: `Set ${idx + 1} fell below ${repMin} reps. Trim 1 step to ${easedW} kg x ${repMin}.`,
      };
    }

    if (!targetedIndexSet.has(idx)) {
      return {
        setIndex: idx,
        targetWeightKg: prevW,
        previousWeightKg: prevW,
        targetReps: prevR,
        previousReps: hasPrev ? prevR : 0,
        hasPreviousSet: hasPrev,
        action: 'maintain',
        isTargetedSet: false,
        reason:
          improvementsAchievedToday > 0
            ? 'Earlier set improved. Hold steady on this set.'
            : 'Hold steady on this set.',
      };
    }

    // This specific set IS selected to improve!
    if (prevR >= repMax && prevW !== null) {
      // Independent per-set load increase (e.g. Set 1 was 50x8 at repMax=8 while Set 2 is 55x6)
      const nextW = roundWeight(prevW + stepKg);
      return {
        setIndex: idx,
        targetWeightKg: nextW,
        previousWeightKg: prevW,
        targetReps: repMin,
        previousReps: prevR,
        hasPreviousSet: true,
        action: 'increase_weight',
        isTargetedSet: true,
        reason: `Set ${idx + 1} hit ${repMax} reps. Step up to ${nextW} kg x ${repMin}.`,
      };
    }

    const nextR = prevR < repMin ? repMin : Math.min(repMax, prevR + 1);
    return {
      setIndex: idx,
      targetWeightKg: prevW,
      previousWeightKg: prevW,
      targetReps: nextR,
      previousReps: prevR,
      hasPreviousSet: true,
      action: 'add_reps',
      isTargetedSet: true,
      reason: `Push +1 rep on Set ${idx + 1}.`,
    };
  });

  const primaryIdx = targetedSetIndices[0] ?? 0;
  const primarySet = setTargets[primaryIdx];
  const anyWeightStep = setTargets.some((s) => s.isTargetedSet && s.action === 'increase_weight');
  const anyRepPush = setTargets.some((s) => s.isTargetedSet && s.action === 'add_reps');

  const topAction: ProgressionAction = anyWeightStep
    ? 'increase_weight'
    : anyRepPush
    ? 'add_reps'
    : 'maintain';

  const isCloseToJump =
    !mixedWeights &&
    hasPrevForSlot.every(Boolean) &&
    repsRemainingToJump > 0 &&
    repsRemainingToJump === 1;

  let rationale = 'Maintain remaining sets.';
  if (improvementsAchievedToday > 0 && targetedSetIndices.length === 0) {
    rationale = 'Progression target achieved on an earlier set. Maintain remaining sets cleanly.';
  } else if (anyWeightStep && primarySet) {
    rationale = `Step up Set ${primarySet.setIndex + 1} load to ${primarySet.targetWeightKg ?? 0} kg x ${primarySet.targetReps} and maintain other sets.`;
  } else if (anyRepPush && primarySet) {
    rationale = `Focus on +1 rep for Set ${primarySet.setIndex + 1} (${primarySet.targetReps} reps) while keeping other sets steady.`;
  }

  return {
    exerciseId: config.exerciseId,
    exerciseName: config.exerciseName,
    action: topAction,
    targetWeightKg: primarySet?.targetWeightKg ?? null,
    previousWeightKg: primarySet?.previousWeightKg ?? null,
    targetWeightsPerSet: setTargets.map((s) => s.targetWeightKg),
    previousWeightsPerSet: prevWeightsPerSet,
    targetRepsPerSet: setTargets.map((s) => s.targetReps),
    previousRepsPerSet: setTargets.map((s) => s.previousReps),
    setTargets,
    targetedSetIndices,
    isExerciseTargeted: true,
    cooldownRemainingSessions: 0,
    sessionImprovementAchieved: improvementsAchievedToday > 0,
    isCloseToJump,
    repsRemainingToJump,
    isStalled,
    stalledSessionsCount,
    lastCleanSessionAt: reference.startedAt,
    rationale,
  };
}

/* ------------------------------------------------------------------ */
/* Split-Level Wave Rotation & Cooldown Engine                         */
/* ------------------------------------------------------------------ */

export interface SplitExerciseEvaluationInput {
  config: ExerciseProgressionConfig;
  primaryMuscle?: string;
  secondaryMuscles?: string[];
  equipment?: string;
  movementPattern?: string;
  sortOrder?: number;
  sessions: ExerciseSessionHistory[];
  todayLoggedSets?: LoggedSetInput[];
}

export interface SplitProgressionInput {
  splitId: string;
  splitName: string;
  plan?: SplitProgressionPlan | null;
  exercises: SplitExerciseEvaluationInput[];
  /** Current local YYYY-MM-DD date; enables detraining/layoff guards. */
  currentDateIso?: string;
}

export interface SplitProgressionEvaluation {
  plan: SplitProgressionPlan;
  activeWaveIndex: number;
  completedSplitSessionsCount: number;
  targetedExerciseIds: string[];
  cooldownExerciseIds: string[];
  targetsByExerciseId: Record<string, NextSessionTarget>;
  waveFocusNote: string;
}

function resolveEffectiveSplitPlan(input: SplitProgressionInput): SplitProgressionPlan {
  const planInputs: SplitPlanExerciseInput[] = input.exercises.map((item, idx) => ({
    exerciseId: item.config.exerciseId,
    name: item.config.exerciseName,
    primaryMuscle: item.primaryMuscle ?? 'Full Body',
    secondaryMuscles: item.secondaryMuscles ?? [],
    equipment: item.equipment ?? 'Machine',
    movementPattern: item.movementPattern ?? 'Compound',
    sortOrder: item.sortOrder ?? idx,
    targetSets: item.config.targetSets,
    repMin: item.config.repMin,
    repMax: item.config.repMax,
    weightStepKg: item.config.weightStepKg,
  }));

  const expectedHash = computeSplitPlanHash(planInputs);
  const validIdSet = new Set(planInputs.map((p) => p.exerciseId));

  if (
    input.plan &&
    input.plan.waves &&
    input.plan.waves.length > 0 &&
    input.plan.planHash === expectedHash
  ) {
    // Ensure every wave only references active exercises in this view (e.g. short mode subset)
    const filteredWaves = input.plan.waves
      .map((w) => ({
        ...w,
        exerciseIds: w.exerciseIds.filter((id) => validIdSet.has(id)),
      }))
      .filter((w) => w.exerciseIds.length > 0)
      .map((w, idx) => ({ ...w, waveIndex: idx }));

    if (filteredWaves.length > 0) {
      return {
        ...input.plan,
        waves: filteredWaves,
      };
    }
  }

  return buildDeterministicSplitPlan({
    splitId: input.splitId,
    splitName: input.splitName,
    exercises: planInputs,
  });
}

function selectWaveTargetsForStep(
  plan: SplitProgressionPlan,
  cycleStep: number,
  eligibleIds: Set<string>,
  cooldownRemaining: Map<string, number>,
  consecutiveMisses: Map<string, number>,
  muscleById: Map<string, string>
): { waveIndex: number; targetedIds: string[]; focusNote: string } {
  if (plan.waves.length === 0 || eligibleIds.size === 0) {
    return { waveIndex: 0, targetedIds: [], focusNote: '' };
  }

  const totalWaves = plan.waves.length;
  const primaryWaveIdx = ((cycleStep % totalWaves) + totalWaves) % totalWaves;
  const primaryWave = plan.waves[primaryWaveIdx];
  const desiredCount = Math.max(1, primaryWave.exerciseIds.length);

  const chosen: string[] = [];
  const chosenSet = new Set<string>();
  const chosenMuscles = new Set<string>();

  const isReady = (id: string) =>
    eligibleIds.has(id) &&
    (cooldownRemaining.get(id) ?? 0) === 0 &&
    (consecutiveMisses.get(id) ?? 0) < 2;

  // 1. Prefer exercises from the scheduled wave first
  for (const id of primaryWave.exerciseIds) {
    if (isReady(id) && !chosenSet.has(id)) {
      chosen.push(id);
      chosenSet.add(id);
      const m = muscleById.get(id)?.toLowerCase();
      if (m) chosenMuscles.add(m);
    }
  }

  // 2. If any scheduled wave slots were blocked by cooldown/baseline/deload, backfill from subsequent waves
  //    preferring non-overlapping primary muscles so each session stays productive without fatigue clash.
  if (chosen.length < desiredCount) {
    const candidates: string[] = [];
    for (let offset = 1; offset < totalWaves; offset += 1) {
      const nextWave = plan.waves[(primaryWaveIdx + offset) % totalWaves];
      for (const id of nextWave.exerciseIds) {
        if (isReady(id) && !chosenSet.has(id)) {
          candidates.push(id);
        }
      }
    }

    // First pass: non-overlapping primary muscle
    for (const id of candidates) {
      if (chosen.length >= desiredCount) break;
      const m = muscleById.get(id)?.toLowerCase();
      if (!m || !chosenMuscles.has(m)) {
        chosen.push(id);
        chosenSet.add(id);
        if (m) chosenMuscles.add(m);
      }
    }

    // Second pass: any remaining ready exercise if still under desiredCount
    for (const id of candidates) {
      if (chosen.length >= desiredCount) break;
      if (!chosenSet.has(id)) {
        chosen.push(id);
        chosenSet.add(id);
      }
    }
  }

  return {
    waveIndex: primaryWaveIdx,
    targetedIds: chosen,
    focusNote: primaryWave.focusNote,
  };
}

/**
 * Evaluates an entire split's progression state for today's session:
 * - Uses the persisted Gemini SplitProgressionPlan (or deterministic muscle-aware fallback)
 * - Starts with ~20% of exercises in Wave 0, then rotates across waves each session
 * - Replays chronological split sessions to detect missed progression attempts and enforce a 2-session cooldown
 * - Returns per-exercise, per-set targets including live intra-session adaptation
 */
export function evaluateSplitProgression(
  input: SplitProgressionInput
): SplitProgressionEvaluation {
  const plan = resolveEffectiveSplitPlan(input);
  const byId = new Map(input.exercises.map((e) => [e.config.exerciseId, e]));
  const muscleById = new Map(
    input.exercises.map((e) => [e.config.exerciseId, e.primaryMuscle ?? 'Full Body'])
  );

  // Build chronological timeline of completed split sessions (by workoutLogId)
  const sessionStartById = new Map<string, number>();
  const exerciseSessionLookup = new Map<string, Map<string, ExerciseSessionHistory>>();

  for (const item of input.exercises) {
    const exMap = new Map<string, ExerciseSessionHistory>();
    for (const sess of item.sessions) {
      const working = getWorkingSetsRaw(sess);
      if (working.length === 0) continue;
      exMap.set(sess.workoutLogId, sess);
      const ts = new Date(sess.startedAt).getTime();
      const safeTs = Number.isFinite(ts) ? ts : 0;
      const prevTs = sessionStartById.get(sess.workoutLogId);
      if (prevTs === undefined || safeTs < prevTs) {
        sessionStartById.set(sess.workoutLogId, safeTs);
      }
    }
    exerciseSessionLookup.set(item.config.exerciseId, exMap);
  }

  const orderedWorkoutIds = Array.from(sessionStartById.entries())
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
    .map(([id]) => id);

  // Replay historical split sessions oldest -> newest
  const lastCleanSlots = new Map<string, Array<AlignedSetSlot | null>>();
  const cooldownRemaining = new Map<string, number>();
  const consecutiveMisses = new Map<string, number>();
  let progressionCycleStep = 0;

  for (const workoutId of orderedWorkoutIds) {
    // Which exercises already have a prior clean baseline BEFORE this workout?
    const eligibleBeforeWorkout = new Set<string>();
    for (const exId of byId.keys()) {
      if (lastCleanSlots.has(exId)) {
        eligibleBeforeWorkout.add(exId);
      }
    }

    let targetedInWorkout = new Set<string>();
    if (eligibleBeforeWorkout.size > 0) {
      const waveChoice = selectWaveTargetsForStep(
        plan,
        progressionCycleStep,
        eligibleBeforeWorkout,
        cooldownRemaining,
        consecutiveMisses,
        muscleById
      );
      targetedInWorkout = new Set(waveChoice.targetedIds);
      progressionCycleStep += 1;
    }

    // Process each exercise logged in this workout
    for (const [exId, item] of byId.entries()) {
      const sess = exerciseSessionLookup.get(exId)?.get(workoutId);
      if (!sess) continue;

      const workingRaw = getWorkingSetsRaw(sess);
      if (workingRaw.length === 0) continue;

      const wasEstimated = workingRaw.some((s) => s.isEstimated);
      const currSlots = alignWorkingSetsToSlots(sess.sets, item.config.targetSets);
      const prevSlots = lastCleanSlots.get(exId);

      if (wasEstimated) {
        // Estimated session doesn't advance or penalize; let cooldown tick gently
        const cd = cooldownRemaining.get(exId) ?? 0;
        if (cd > 0) cooldownRemaining.set(exId, cd - 1);
        continue;
      }

      if (!prevSlots) {
        // First clean baseline session for this exercise
        lastCleanSlots.set(exId, currSlots);
        continue;
      }

      const improved = didSessionImprove(currSlots, prevSlots, item.config.repMin);
      const regressed = didSessionRegressSignificantly(currSlots, prevSlots);

      if (targetedInWorkout.has(exId)) {
        if (improved) {
          consecutiveMisses.set(exId, 0);
          cooldownRemaining.set(exId, 0);
        } else {
          const misses = (consecutiveMisses.get(exId) ?? 0) + 1;
          consecutiveMisses.set(exId, misses);
          // SFR-aware cooldown: low-fatigue isolations recover faster (1 session), compounds need 2 sessions
          const fatigueCost = plan.exerciseMeta[exId]?.fatigueCost ?? 'moderate';
          cooldownRemaining.set(exId, fatigueCost === 'low' ? 1 : 2);
        }
      } else if (improved) {
        consecutiveMisses.set(exId, 0);
        cooldownRemaining.set(exId, 0);
      } else if (regressed) {
        const cd = cooldownRemaining.get(exId) ?? 0;
        cooldownRemaining.set(exId, Math.max(cd, 1));
      } else {
        // Clean maintenance session: tick down any active cooldown
        const cd = cooldownRemaining.get(exId) ?? 0;
        if (cd > 0) {
          cooldownRemaining.set(exId, cd - 1);
        }
      }

      // If this exercise just completed a deload (weight dropped >= 5% after 2+ misses), reset misses
      if ((consecutiveMisses.get(exId) ?? 0) >= 2 && regressed) {
        const prevW0 = prevSlots.find(Boolean)?.weightKg ?? 0;
        const currW0 = currSlots.find(Boolean)?.weightKg ?? 0;
        if (prevW0 > 0 && currW0 <= prevW0 * 0.94) {
          consecutiveMisses.set(exId, 0);
          cooldownRemaining.set(exId, 0);
        }
      }

      lastCleanSlots.set(exId, currSlots);
    }
  }

  // Determine which exercises are eligible to progress TODAY
  const eligibleToday = new Set<string>();
  for (const [exId, item] of byId.entries()) {
    if (!lastCleanSlots.has(exId)) continue;
    const latestSess = [...item.sessions]
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
      .find((s) => getWorkingSetsRaw(s).length > 0);
    if (!latestSess) continue;
    if (getWorkingSetsRaw(latestSess).some((s) => s.isEstimated)) continue;
    // Skip exercises returning from a 14+ day layoff from competing for today's progression wave
    const layoffDays = daysSinceTimestamp(latestSess.startedAt, input.currentDateIso);
    if (layoffDays !== null && layoffDays >= 14) continue;
    eligibleToday.add(exId);
  }

  const todayWave = selectWaveTargetsForStep(
    plan,
    progressionCycleStep,
    eligibleToday,
    cooldownRemaining,
    consecutiveMisses,
    muscleById
  );
  const targetedTodaySet = new Set(todayWave.targetedIds);

  const targetsByExerciseId: Record<string, NextSessionTarget> = {};
  const cooldownExerciseIds: string[] = [];

  for (const item of input.exercises) {
    const exId = item.config.exerciseId;
    const meta = plan.exerciseMeta[exId];
    const cd = cooldownRemaining.get(exId) ?? 0;
    const misses = consecutiveMisses.get(exId) ?? 0;
    const isTargeted = targetedTodaySet.has(exId);

    if (cd > 0 && misses < 2) {
      cooldownExerciseIds.push(exId);
    }

    targetsByExerciseId[exId] = calculateNextSessionTarget(item.config, item.sessions, {
      isTargeted,
      cooldownRemainingSessions: misses >= 2 ? 0 : cd,
      maxSetsToPush: meta?.maxSetsToPushPerSession ?? 1,
      progressionStyle: meta?.progressionStyle ?? 'double_progression',
      todayLoggedSets: item.todayLoggedSets,
      missedAttemptCount: misses,
      currentDateIso: input.currentDateIso,
    });
  }

  return {
    plan,
    activeWaveIndex: todayWave.waveIndex,
    completedSplitSessionsCount: orderedWorkoutIds.length,
    targetedExerciseIds: todayWave.targetedIds,
    cooldownExerciseIds,
    targetsByExerciseId,
    waveFocusNote: todayWave.focusNote,
  };
}

/* ------------------------------------------------------------------ */
/* Daily Priority Goal (Home "Today's Focus" Coaching Card)            */
/* ------------------------------------------------------------------ */

export interface DailyPriorityGoal {
  headline: string;
  focusExerciseId: string | null;
  focusExerciseName: string | null;
  category: 'close_to_jump' | 'stalled' | 'progression' | 'baseline' | 'rest';
  targetedExerciseNames?: string[];
  waveSummary?: string | null;
}

export function generateDailyPriorityGoal(
  scheduledItems: Array<{
    config: ExerciseProgressionConfig;
    sessions: ExerciseSessionHistory[];
    primaryMuscle?: string;
    secondaryMuscles?: string[];
    equipment?: string;
    movementPattern?: string;
    sortOrder?: number;
    todayLoggedSets?: LoggedSetInput[];
  }>,
  unitPrefs: Pick<UnitPreferences, 'show_kg' | 'show_lbs' | 'primary_mass_unit'>,
  options?: {
    splitId?: string;
    splitName?: string;
    plan?: SplitProgressionPlan | null;
    evaluation?: SplitProgressionEvaluation;
  }
): DailyPriorityGoal {
  if (scheduledItems.length === 0) {
    return {
      headline: 'No split scheduled today. Recover or log a quick set.',
      focusExerciseId: null,
      focusExerciseName: null,
      category: 'rest',
      targetedExerciseNames: [],
      waveSummary: null,
    };
  }

  const evaluation =
    options?.evaluation ??
    (scheduledItems.length > 1 || options?.plan
      ? evaluateSplitProgression({
          splitId: options?.splitId ?? 'split-eval',
          splitName: options?.splitName ?? 'Split',
          plan: options?.plan ?? null,
          exercises: scheduledItems,
        })
      : null);

  const targets = scheduledItems.map((item) => ({
    config: item.config,
    target:
      evaluation?.targetsByExerciseId[item.config.exerciseId] ??
      calculateNextSessionTarget(item.config, item.sessions, {
        todayLoggedSets: item.todayLoggedSets,
      }),
  }));

  const targetedEntries = targets.filter((t) => t.target.isExerciseTargeted);
  const targetedNames = targetedEntries.map((t) => t.config.exerciseName);
  const waveSummary = evaluation?.waveFocusNote ?? null;

  // 1. Prioritize an exercise targeted today that is 1 rep away from unlocking a weight jump
  const closeToJump = (targetedEntries.length > 0 ? targetedEntries : targets)
    .filter((t) => t.target.isCloseToJump && t.target.targetWeightKg !== null)
    .sort((a, b) => a.target.repsRemainingToJump - b.target.repsRemainingToJump)[0];

  if (closeToJump && closeToJump.target.targetWeightKg !== null) {
    const nextLoad = formatMassString(
      closeToJump.target.targetWeightKg + closeToJump.config.weightStepKg,
      unitPrefs,
      1
    );
    const setNum = (closeToJump.target.targetedSetIndices[0] ?? 0) + 1;
    return {
      headline: `Hit ${closeToJump.config.repMax} reps on ${closeToJump.config.exerciseName} Set ${setNum} to unlock ${nextLoad}.`,
      focusExerciseId: closeToJump.config.exerciseId,
      focusExerciseName: closeToJump.config.exerciseName,
      category: 'close_to_jump',
      targetedExerciseNames: targetedNames,
      waveSummary,
    };
  }

  // 2. Prioritize a deload or confirmed stall
  const deloadOrStalled = targets
    .filter(
      (t) =>
        (t.target.action === 'deload' ||
          (t.target.isStalled && t.target.isExerciseTargeted)) &&
        t.target.targetWeightKg !== null
    )
    .sort((a, b) => b.target.stalledSessionsCount - a.target.stalledSessionsCount)[0];

  if (deloadOrStalled && deloadOrStalled.target.targetWeightKg !== null) {
    const currentLoad = formatMassString(deloadOrStalled.target.targetWeightKg, unitPrefs, 1);
    if (deloadOrStalled.target.action === 'deload') {
      return {
        headline: `Deload ${deloadOrStalled.config.exerciseName} to ${currentLoad} to reset fatigue.`,
        focusExerciseId: deloadOrStalled.config.exerciseId,
        focusExerciseName: deloadOrStalled.config.exerciseName,
        category: 'stalled',
        targetedExerciseNames: targetedNames,
        waveSummary,
      };
    }
    return {
      headline: `Add 1 rep on ${deloadOrStalled.config.exerciseName} at ${currentLoad} to break plateau.`,
      focusExerciseId: deloadOrStalled.config.exerciseId,
      focusExerciseName: deloadOrStalled.config.exerciseName,
      category: 'stalled',
      targetedExerciseNames: targetedNames,
      waveSummary,
    };
  }

  // 3. Targeted exercise ready for a weight jump (straight-set or per-set step up)
  const weightJump = (targetedEntries.length > 0 ? targetedEntries : targets).find(
    (t) => t.target.action === 'increase_weight' && t.target.targetWeightKg !== null
  );
  if (weightJump && weightJump.target.targetWeightKg !== null) {
    const newLoad = formatMassString(weightJump.target.targetWeightKg, unitPrefs, 1);
    const setNum = (weightJump.target.targetedSetIndices[0] ?? 0) + 1;
    const isSingleSetJump =
      weightJump.target.targetedSetIndices.length === 1 &&
      weightJump.config.targetSets > 1;
    return {
      headline: isSingleSetJump
        ? `Step up ${weightJump.config.exerciseName} Set ${setNum} to ${newLoad} for ${weightJump.config.repMin} reps.`
        : `Step up to ${newLoad} for ${weightJump.config.repMin} reps on ${weightJump.config.exerciseName}.`,
      focusExerciseId: weightJump.config.exerciseId,
      focusExerciseName: weightJump.config.exerciseName,
      category: 'progression',
      targetedExerciseNames: targetedNames,
      waveSummary,
    };
  }

  // 4. Targeted exercise adding reps on a specific set
  const activeRepPush = (targetedEntries.length > 0 ? targetedEntries : targets).find(
    (t) => t.target.action === 'add_reps' && t.target.targetWeightKg !== null
  );
  if (activeRepPush && activeRepPush.target.targetWeightKg !== null) {
    const setIdx = activeRepPush.target.targetedSetIndices[0] ?? 0;
    const setTarget = activeRepPush.target.setTargets[setIdx];
    const loadStr = formatMassString(
      setTarget?.targetWeightKg ?? activeRepPush.target.targetWeightKg,
      unitPrefs,
      1
    );
    const targetReps = setTarget?.targetReps ?? activeRepPush.target.targetRepsPerSet[setIdx] ?? activeRepPush.config.repMin;
    const extraCount = targetedEntries.length - 1;
    const suffix = extraCount > 0 ? ` (+${extraCount} more focus lift${extraCount === 1 ? '' : 's'})` : '';
    return {
      headline: `Push Set ${setIdx + 1} of ${activeRepPush.config.exerciseName} to ${loadStr} x ${targetReps}${suffix}.`,
      focusExerciseId: activeRepPush.config.exerciseId,
      focusExerciseName: activeRepPush.config.exerciseName,
      category: 'progression',
      targetedExerciseNames: targetedNames,
      waveSummary,
    };
  }

  // 5. Confirm estimated or rescale
  const needsCleanConfirm = targets.find(
    (t) =>
      (t.target.action === 'confirm_estimated' || t.target.action === 'rescale') &&
      t.target.targetWeightKg !== null
  );
  if (needsCleanConfirm && needsCleanConfirm.target.targetWeightKg !== null) {
    const loadStr = formatMassString(needsCleanConfirm.target.targetWeightKg, unitPrefs, 1);
    if (needsCleanConfirm.target.action === 'confirm_estimated') {
      return {
        headline: `Confirm ${needsCleanConfirm.config.exerciseName} at ${loadStr} today.`,
        focusExerciseId: needsCleanConfirm.config.exerciseId,
        focusExerciseName: needsCleanConfirm.config.exerciseName,
        category: 'progression',
        targetedExerciseNames: targetedNames,
        waveSummary,
      };
    }
    return {
      headline: `Start ${needsCleanConfirm.config.exerciseName} at ${loadStr} for ${needsCleanConfirm.config.repMin} reps.`,
      focusExerciseId: needsCleanConfirm.config.exerciseId,
      focusExerciseName: needsCleanConfirm.config.exerciseName,
      category: 'progression',
      targetedExerciseNames: targetedNames,
      waveSummary,
    };
  }

  // 6. All exercises maintaining / on cooldown (e.g. today's wave already achieved or cooling down)
  const maintainOrCooldown = targets.find(
    (t) => t.target.action === 'maintain' || t.target.action === 'cooldown'
  );
  if (maintainOrCooldown) {
    const achieved = targets.some((t) => t.target.sessionImprovementAchieved);
    return {
      headline: achieved
        ? `Session progression hit. Lock in clean sets across the rest of your workout.`
        : `Consolidation session: match your previous loads cleanly on ${maintainOrCooldown.config.exerciseName}.`,
      focusExerciseId: maintainOrCooldown.config.exerciseId,
      focusExerciseName: maintainOrCooldown.config.exerciseName,
      category: 'progression',
      targetedExerciseNames: targetedNames,
      waveSummary,
    };
  }

  // 7. Baseline first session (prefer Wave 0's lead exercise if plan exists)
  const wave0FirstId = evaluation?.plan.waves[0]?.exerciseIds[0];
  const first =
    (wave0FirstId && targets.find((t) => t.config.exerciseId === wave0FirstId)) ||
    targets[0];
  return {
    headline: `Set baseline on ${first.config.exerciseName} (${first.config.repMin} to ${first.config.repMax} reps).`,
    focusExerciseId: first.config.exerciseId,
    focusExerciseName: first.config.exerciseName,
    category: 'baseline',
    targetedExerciseNames: [],
    waveSummary,
  };
}

/* ------------------------------------------------------------------ */
/* Per-Set Coaching Banner Sentence (WorkoutView)                      */
/* ------------------------------------------------------------------ */

export interface CoachAdvicePart {
  text: string;
  bold?: boolean;
}

/**
 * Generates a compact single-line coaching target rendered directly beneath
 * the exercise title in WorkoutView for the active set index.
 */
export function buildCoachAdviceSentence(
  target: NextSessionTarget,
  config: Pick<ExerciseProgressionConfig, 'repMin' | 'repMax' | 'weightStepKg'>,
  setIndex: number,
  unitPrefs: Pick<UnitPreferences, 'show_kg' | 'show_lbs' | 'primary_mass_unit'>
): CoachAdvicePart[] {
  const safeIdx = Math.max(
    0,
    Math.min(setIndex, Math.max(0, target.setTargets.length - 1))
  );
  const setTarget = target.setTargets[safeIdx];
  const targetReps = setTarget?.targetReps ?? target.targetRepsPerSet[safeIdx] ?? config.repMin;
  const setWeight = setTarget?.targetWeightKg ?? target.targetWeightKg;
  const setAction = setTarget?.action ?? target.action;

  const loadStr =
    setWeight !== null ? formatMassString(setWeight, unitPrefs, 1) : null;

  if (setAction === 'baseline' || loadStr === null) {
    return [
      { text: 'Match ' },
      { text: `${targetReps} clean reps`, bold: true },
      { text: ' (Set baseline)' },
    ];
  }

  if (setAction === 'deload') {
    return [
      { text: 'Deload: ' },
      { text: loadStr, bold: true },
      { text: ' x ' },
      { text: `${targetReps}`, bold: true },
      { text: ' (Reset fatigue)' },
    ];
  }

  if (setAction === 'cooldown') {
    return [
      { text: 'Cooldown: ' },
      { text: loadStr, bold: true },
      { text: ' x ' },
      { text: `${targetReps}`, bold: true },
      { text: ' (Recover & hold)' },
    ];
  }

  if (setAction === 'increase_weight') {
    return [
      { text: 'Target: ' },
      { text: loadStr, bold: true },
      { text: ' x ' },
      { text: `${targetReps} clean reps`, bold: true },
      { text: ' (New load)' },
    ];
  }

  if (setAction === 'rescale') {
    return [
      { text: 'Target: ' },
      { text: loadStr, bold: true },
      { text: ' x ' },
      { text: `${targetReps}`, bold: true },
      { text: ' (Rescaled load)' },
    ];
  }

  if (setAction === 'confirm_estimated') {
    return [
      { text: 'Confirm: ' },
      { text: loadStr, bold: true },
      { text: ' x ' },
      { text: `${targetReps}`, bold: true },
      { text: ' (Clean reps)' },
    ];
  }

  if (setAction === 'add_reps' && setTarget?.isTargetedSet) {
    if (target.isCloseToJump) {
      return [
        { text: 'Target: ' },
        { text: loadStr, bold: true },
        { text: ' x ' },
        { text: `${targetReps}`, bold: true },
        { text: ' (+1 rep, unlocks jump)' },
      ];
    }
    return [
      { text: 'Target: ' },
      { text: loadStr, bold: true },
      { text: ' x ' },
      { text: `${targetReps}`, bold: true },
      { text: ' (+1 rep)' },
    ];
  }

  if (setAction === 'maintain') {
    const suffix = target.sessionImprovementAchieved
      ? ' (Goal hit, hold steady)'
      : target.isExerciseTargeted
      ? ' (Hold steady)'
      : ' (Maintain today)';
    return [
      { text: 'Maintain: ' },
      { text: loadStr, bold: true },
      { text: ' x ' },
      { text: `${targetReps}`, bold: true },
      { text: suffix },
    ];
  }

  return [
    { text: 'Target: ' },
    { text: loadStr, bold: true },
    { text: ' x ' },
    { text: `${targetReps}`, bold: true },
  ];
}
