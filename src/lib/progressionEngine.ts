import { formatMassString, type UnitPreferences } from './units';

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
  | 'increase_weight'
  | 'add_reps'
  | 'deload'
  | 'rescale';

export interface NextSessionTarget {
  exerciseId: string;
  exerciseName: string;
  action: ProgressionAction;
  targetWeightKg: number | null;
  previousWeightKg: number | null;
  targetRepsPerSet: number[];
  previousRepsPerSet: number[];
  isCloseToJump: boolean;
  repsRemainingToJump: number;
  isStalled: boolean;
  stalledSessionsCount: number;
  lastCleanSessionAt: string | null;
  rationale: string;
}

function roundWeight(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function roundToStep(value: number, stepKg: number): number {
  const safeStep = Math.max(0.25, stepKg);
  return roundWeight(Math.max(safeStep, Math.round(value / safeStep) * safeStep));
}

function getWorkingSets(session: ExerciseSessionHistory): LoggedSetInput[] {
  return [...session.sets]
    .filter((s) => !s.isWarmup)
    .sort((a, b) => a.setNumber - b.setNumber);
}

function getRepresentativeWeight(sets: LoggedSetInput[]): number {
  if (sets.length === 0) return 0;
  return Math.max(...sets.map((s) => Number(s.weightKg) || 0));
}

function computeEpleyE1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

function countConsecutiveStalledSessions(
  cleanSessionsNewestFirst: Array<{
    startedAt: string;
    workingSets: LoggedSetInput[];
    weightKg: number;
  }>,
  targetSets: number,
  repMax: number
): number {
  if (cleanSessionsNewestFirst.length < 2) return 0;

  const latest = cleanSessionsNewestFirst[0];
  const latestTotalReps = latest.workingSets
    .slice(0, targetSets)
    .reduce((sum, s) => sum + s.reps, 0);
  const alreadyToppedOut =
    latest.workingSets.length >= targetSets &&
    latest.workingSets.slice(0, targetSets).every((s) => s.reps >= repMax);

  if (alreadyToppedOut) return 0;

  let count = 1;
  for (let i = 1; i < cleanSessionsNewestFirst.length; i++) {
    const prev = cleanSessionsNewestFirst[i];
    const prevTotalReps = prev.workingSets
      .slice(0, targetSets)
      .reduce((sum, s) => sum + s.reps, 0);

    if (
      Math.abs(prev.weightKg - latest.weightKg) < 0.01 &&
      latestTotalReps <= prevTotalReps
    ) {
      count += 1;
    } else {
      break;
    }
  }

  return count >= 2 ? count : 0;
}

/**
 * Deterministic Double Progression engine.
 * - Requires all prescribed working sets (non-estimated) to hit `repMax` before adding load.
 * - Ignores `isEstimated` sets for load increases.
 * - Applies set-aware fatigue curve across working sets.
 * - Rescales load via Epley e1RM when previous clean sets fall outside `[repMin, repMax]`.
 * - Triggers a 10% deload after a 3-session plateau.
 */
export function calculateNextSessionTarget(
  config: ExerciseProgressionConfig,
  sessions: ExerciseSessionHistory[],
  activeSetNumber?: number
): NextSessionTarget {
  void activeSetNumber;
  const targetSets = Math.max(1, config.targetSets);
  const repMin = Math.max(1, config.repMin);
  const repMax = Math.max(repMin, config.repMax);
  const stepKg = Math.max(0.25, config.weightStepKg || 2.5);

  const sortedWithWorking = [...sessions]
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
    .map((s) => ({
      ...s,
      workingSets: getWorkingSets(s),
    }))
    .filter((s) => s.workingSets.length > 0);

  if (sortedWithWorking.length === 0) {
    return {
      exerciseId: config.exerciseId,
      exerciseName: config.exerciseName,
      action: 'baseline',
      targetWeightKg: null,
      previousWeightKg: null,
      targetRepsPerSet: Array(targetSets).fill(repMin),
      previousRepsPerSet: [],
      isCloseToJump: false,
      repsRemainingToJump: targetSets * repMax,
      isStalled: false,
      stalledSessionsCount: 0,
      lastCleanSessionAt: null,
      rationale: `Set baseline for ${targetSets} x ${repMin}-${repMax} reps.`,
    };
  }

  const latest = sortedWithWorking[0];
  const latestWasEstimated = latest.workingSets.some((s) => s.isEstimated);

  const cleanSessions = sortedWithWorking
    .filter((s) => s.workingSets.every((set) => !set.isEstimated))
    .map((s) => ({
      startedAt: s.startedAt,
      workingSets: s.workingSets,
      weightKg: getRepresentativeWeight(s.workingSets),
    }));

  const lastClean = cleanSessions[0] ?? null;
  const reference = lastClean ?? {
    startedAt: latest.startedAt,
    workingSets: latest.workingSets,
    weightKg: getRepresentativeWeight(latest.workingSets),
  };

  const repsAtBaseWeight = reference.workingSets
    .filter((s) => Math.abs((Number(s.weightKg) || 0) - reference.weightKg) < 0.01)
    .map((s) => s.reps);
  const fallbackRepsAtBase =
    repsAtBaseWeight.length > 0 ? Math.max(...repsAtBaseWeight) : repMin;

  const prevReps = Array.from({ length: targetSets }, (_, idx) => {
    const s = reference.workingSets[idx];
    if (!s) return 0;
    if ((Number(s.weightKg) || 0) < reference.weightKg - 0.01) {
      return fallbackRepsAtBase;
    }
    return s.reps;
  });

  if (latestWasEstimated) {
    const latestWeight = getRepresentativeWeight(latest.workingSets);
    const holdWeight = roundWeight(lastClean ? lastClean.weightKg : latestWeight);
    const holdReps = Array.from({ length: targetSets }, (_, idx) => {
      const s = reference.workingSets[idx];
      return s && s.reps > 0 ? s.reps : repMin;
    });

    return {
      exerciseId: config.exerciseId,
      exerciseName: config.exerciseName,
      action: 'confirm_estimated',
      targetWeightKg: holdWeight,
      previousWeightKg: holdWeight,
      targetRepsPerSet: holdReps,
      previousRepsPerSet: prevReps,
      isCloseToJump: false,
      repsRemainingToJump: holdReps.reduce((acc, r) => acc + Math.max(0, repMax - r), 0),
      isStalled: false,
      stalledSessionsCount: 0,
      lastCleanSessionAt: lastClean?.startedAt ?? null,
      rationale: 'Confirm clean reps before adding load.',
    };
  }

  // Smart rep-range rescaling if all clean sets in the reference session were outside [repMin, repMax]
  const refSetsOutsideWindow =
    reference.workingSets.length > 0 &&
    reference.workingSets.every((s) => s.reps > repMax || s.reps < repMin);

  if (refSetsOutsideWindow) {
    let bestE1RM = 0;
    for (const sess of cleanSessions) {
      for (const s of sess.workingSets) {
        const e1rm = computeEpleyE1RM(Number(s.weightKg) || 0, s.reps);
        if (e1rm > bestE1RM) bestE1RM = e1rm;
      }
    }
    const rawTarget = bestE1RM > 0 ? bestE1RM / (1 + repMin / 30) : reference.weightKg;
    const rescaledWeight = roundToStep(rawTarget, stepKg);

    return {
      exerciseId: config.exerciseId,
      exerciseName: config.exerciseName,
      action: 'rescale',
      targetWeightKg: rescaledWeight,
      previousWeightKg: roundWeight(reference.weightKg),
      targetRepsPerSet: Array(targetSets).fill(repMin),
      previousRepsPerSet: prevReps,
      isCloseToJump: false,
      repsRemainingToJump: targetSets * Math.max(0, repMax - repMin),
      isStalled: false,
      stalledSessionsCount: 0,
      lastCleanSessionAt: reference.startedAt,
      rationale: `Rescaled load to ${rescaledWeight} kg x ${repMin} for ${repMin}-${repMax} range.`,
    };
  }

  // Latest session is clean (non-estimated)
  const baseWeight = roundWeight(reference.weightKg);
  const allSetsHitTop =
    reference.workingSets.length >= targetSets &&
    reference.workingSets.slice(0, targetSets).every((s) => !s.isEstimated && s.reps >= repMax);

  if (allSetsHitTop) {
    const nextWeight = roundWeight(baseWeight + stepKg);
    return {
      exerciseId: config.exerciseId,
      exerciseName: config.exerciseName,
      action: 'increase_weight',
      targetWeightKg: nextWeight,
      previousWeightKg: baseWeight,
      targetRepsPerSet: Array(targetSets).fill(repMin),
      previousRepsPerSet: prevReps,
      isCloseToJump: false,
      repsRemainingToJump: 0,
      isStalled: false,
      stalledSessionsCount: 0,
      lastCleanSessionAt: reference.startedAt,
      rationale: `All ${targetSets} sets hit ${repMax} reps. Step up load and reset to ${repMin}.`,
    };
  }

  const stalledSessionsCount = countConsecutiveStalledSessions(
    cleanSessions,
    targetSets,
    repMax
  );

  // 3-session plateau triggers a 10% deload
  if (stalledSessionsCount >= 3) {
    const deloadWeight = roundToStep(baseWeight * 0.9, stepKg);
    return {
      exerciseId: config.exerciseId,
      exerciseName: config.exerciseName,
      action: 'deload',
      targetWeightKg: deloadWeight,
      previousWeightKg: baseWeight,
      targetRepsPerSet: Array(targetSets).fill(repMin),
      previousRepsPerSet: prevReps,
      isCloseToJump: false,
      repsRemainingToJump: targetSets * Math.max(0, repMax - repMin),
      isStalled: true,
      stalledSessionsCount,
      lastCleanSessionAt: reference.startedAt,
      rationale: `3-session plateau. Deload 10% to ${deloadWeight} kg to reset fatigue.`,
    };
  }

  // Set-aware fatigue curve:
  // Set 1 pushes +1 rep over previous Set 1 (capped at repMax).
  // Set 2+ compares against its own previous set index (+1 rep, capped at repMax),
  // or applies a -1 rep fatigue allowance from Set 1 when no prior set exists (floored at repMin).
  const set1Target =
    prevReps[0] > 0 ? Math.min(repMax, prevReps[0] + 1) : repMin;

  const targetRepsPerSet = prevReps.map((r, idx) => {
    if (idx === 0) return set1Target;
    if (r > 0) {
      return r >= repMax ? repMax : Math.min(repMax, r + 1);
    }
    if (repMax <= 8) {
      return Math.max(repMin, set1Target - idx);
    }
    return repMin;
  });

  const repsRemainingToJump = prevReps.reduce(
    (sum, r) => sum + Math.max(0, repMax - r),
    0
  );

  const isCloseToJump =
    reference.workingSets.length >= targetSets &&
    repsRemainingToJump > 0 &&
    repsRemainingToJump <= targetSets &&
    prevReps.every((r) => r >= repMax - 1);

  const isStalled = stalledSessionsCount >= 2;

  return {
    exerciseId: config.exerciseId,
    exerciseName: config.exerciseName,
    action: 'add_reps',
    targetWeightKg: baseWeight,
    previousWeightKg: baseWeight,
    targetRepsPerSet,
    previousRepsPerSet: prevReps,
    isCloseToJump,
    repsRemainingToJump,
    isStalled,
    stalledSessionsCount,
    lastCleanSessionAt: reference.startedAt,
    rationale: isStalled
      ? `Matched for ${stalledSessionsCount} sessions. Push +1 rep on lagging sets.`
      : 'Hold weight and add +1 rep on lagging sets.',
  };
}

export interface DailyPriorityGoal {
  headline: string;
  focusExerciseId: string | null;
  focusExerciseName: string | null;
  category: 'close_to_jump' | 'stalled' | 'progression' | 'baseline' | 'rest';
}

export function generateDailyPriorityGoal(
  scheduledItems: Array<{
    config: ExerciseProgressionConfig;
    sessions: ExerciseSessionHistory[];
  }>,
  unitPrefs: Pick<UnitPreferences, 'show_kg' | 'show_lbs' | 'primary_mass_unit'>
): DailyPriorityGoal {
  if (scheduledItems.length === 0) {
    return {
      headline: 'No split scheduled today. Recover or log a quick set.',
      focusExerciseId: null,
      focusExerciseName: null,
      category: 'rest',
    };
  }

  const targets = scheduledItems.map((item) => ({
    config: item.config,
    target: calculateNextSessionTarget(item.config, item.sessions),
  }));

  // 1. Prioritize an exercise close to unlocking a weight jump
  const closeToJump = targets
    .filter((t) => t.target.isCloseToJump && t.target.targetWeightKg !== null)
    .sort((a, b) => a.target.repsRemainingToJump - b.target.repsRemainingToJump)[0];

  if (closeToJump && closeToJump.target.targetWeightKg !== null) {
    const nextLoad = formatMassString(
      closeToJump.target.targetWeightKg + closeToJump.config.weightStepKg,
      unitPrefs,
      1
    );
    return {
      headline: `Hit ${closeToJump.config.repMax} reps on ${closeToJump.config.exerciseName} to unlock ${nextLoad}.`,
      focusExerciseId: closeToJump.config.exerciseId,
      focusExerciseName: closeToJump.config.exerciseName,
      category: 'close_to_jump',
    };
  }

  // 2. Next prioritize a stalled exercise (2+ sessions at same weight/reps)
  const stalled = targets
    .filter((t) => t.target.isStalled && t.target.targetWeightKg !== null)
    .sort((a, b) => b.target.stalledSessionsCount - a.target.stalledSessionsCount)[0];

  if (stalled && stalled.target.targetWeightKg !== null) {
    const currentLoad = formatMassString(stalled.target.targetWeightKg, unitPrefs, 1);
    if (stalled.target.action === 'deload') {
      return {
        headline: `Deload ${stalled.config.exerciseName} to ${currentLoad} to reset fatigue.`,
        focusExerciseId: stalled.config.exerciseId,
        focusExerciseName: stalled.config.exerciseName,
        category: 'stalled',
      };
    }
    return {
      headline: `Add 1 rep on ${stalled.config.exerciseName} at ${currentLoad} to break plateau.`,
      focusExerciseId: stalled.config.exerciseId,
      focusExerciseName: stalled.config.exerciseName,
      category: 'stalled',
    };
  }

  // 3. Ready for a weight jump right now
  const weightJump = targets.find(
    (t) => t.target.action === 'increase_weight' && t.target.targetWeightKg !== null
  );
  if (weightJump && weightJump.target.targetWeightKg !== null) {
    const newLoad = formatMassString(weightJump.target.targetWeightKg, unitPrefs, 1);
    return {
      headline: `Step up to ${newLoad} for ${weightJump.config.repMin} reps on ${weightJump.config.exerciseName}.`,
      focusExerciseId: weightJump.config.exerciseId,
      focusExerciseName: weightJump.config.exerciseName,
      category: 'progression',
    };
  }

  // 4. Confirm estimated, rescale, or add reps
  const activeRepPush = targets.find(
    (t) =>
      (t.target.action === 'add_reps' ||
        t.target.action === 'confirm_estimated' ||
        t.target.action === 'rescale') &&
      t.target.targetWeightKg !== null
  );
  if (activeRepPush && activeRepPush.target.targetWeightKg !== null) {
    const loadStr = formatMassString(activeRepPush.target.targetWeightKg, unitPrefs, 1);
    if (activeRepPush.target.action === 'confirm_estimated') {
      return {
        headline: `Confirm ${activeRepPush.config.exerciseName} at ${loadStr} today.`,
        focusExerciseId: activeRepPush.config.exerciseId,
        focusExerciseName: activeRepPush.config.exerciseName,
        category: 'progression',
      };
    }
    if (activeRepPush.target.action === 'rescale') {
      return {
        headline: `Start ${activeRepPush.config.exerciseName} at ${loadStr} for ${activeRepPush.config.repMin} reps.`,
        focusExerciseId: activeRepPush.config.exerciseId,
        focusExerciseName: activeRepPush.config.exerciseName,
        category: 'progression',
      };
    }
    return {
      headline: `Add 1 rep on ${activeRepPush.config.exerciseName} at ${loadStr}.`,
      focusExerciseId: activeRepPush.config.exerciseId,
      focusExerciseName: activeRepPush.config.exerciseName,
      category: 'progression',
    };
  }

  // 5. Baseline first session
  const first = targets[0];
  return {
    headline: `Set baseline on ${first.config.exerciseName} (${first.config.repMin} to ${first.config.repMax} reps).`,
    focusExerciseId: first.config.exerciseId,
    focusExerciseName: first.config.exerciseName,
    category: 'baseline',
  };
}

export interface CoachAdvicePart {
  text: string;
  bold?: boolean;
}

/**
 * Generates a compact single-line coaching target rendered directly beneath
 * the exercise title in WorkoutView.
 */
export function buildCoachAdviceSentence(
  target: NextSessionTarget,
  config: Pick<ExerciseProgressionConfig, 'repMin' | 'repMax' | 'weightStepKg'>,
  setIndex: number,
  unitPrefs: Pick<UnitPreferences, 'show_kg' | 'show_lbs' | 'primary_mass_unit'>
): CoachAdvicePart[] {
  const targetReps = target.targetRepsPerSet[setIndex] ?? config.repMin;
  const prevReps = target.previousRepsPerSet[setIndex] ?? 0;
  const loadStr =
    target.targetWeightKg !== null ? formatMassString(target.targetWeightKg, unitPrefs, 1) : null;

  if (target.action === 'baseline' || loadStr === null) {
    return [
      { text: 'Match ' },
      { text: `${targetReps} clean reps`, bold: true },
      { text: ' (Set baseline)' },
    ];
  }

  if (target.action === 'deload') {
    return [
      { text: 'Deload: ' },
      { text: loadStr, bold: true },
      { text: ' x ' },
      { text: `${targetReps}`, bold: true },
      { text: ' (Reset fatigue)' },
    ];
  }

  if (target.action === 'increase_weight') {
    return [
      { text: 'Target: ' },
      { text: loadStr, bold: true },
      { text: ' x ' },
      { text: `${targetReps} clean reps`, bold: true },
      { text: ' (New load)' },
    ];
  }

  if (target.action === 'rescale') {
    return [
      { text: 'Target: ' },
      { text: loadStr, bold: true },
      { text: ' x ' },
      { text: `${targetReps}`, bold: true },
      { text: ' (Rescaled load)' },
    ];
  }

  if (target.action === 'confirm_estimated') {
    return [
      { text: 'Confirm: ' },
      { text: loadStr, bold: true },
      { text: ' x ' },
      { text: `${targetReps}`, bold: true },
      { text: ' (Clean reps)' },
    ];
  }

  if (target.isCloseToJump) {
    return [
      { text: 'Target: ' },
      { text: loadStr, bold: true },
      { text: ' x ' },
      { text: `${targetReps}`, bold: true },
      { text: ' (Lock in all sets)' },
    ];
  }

  if (targetReps > prevReps && prevReps > 0) {
    return [
      { text: 'Target: ' },
      { text: loadStr, bold: true },
      { text: ' x ' },
      { text: `${targetReps}`, bold: true },
      { text: ' (+1 rep)' },
    ];
  }

  return [
    { text: 'Target: ' },
    { text: loadStr, bold: true },
    { text: ' x ' },
    { text: `${targetReps}`, bold: true },
  ];
}

