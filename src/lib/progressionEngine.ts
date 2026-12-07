import { formatMassString, type UnitPreferences } from './units';

export interface LoggedSetInput {
  setLogId?: string;
  setNumber: number;
  weightKg: number;
  reps: number;
  isEstimated: boolean;
  isWarmup?: boolean;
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
  | 'add_reps';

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

function getWorkingSets(session: ExerciseSessionHistory): LoggedSetInput[] {
  return [...session.sets]
    .filter((s) => !s.isWarmup)
    .sort((a, b) => a.setNumber - b.setNumber);
}

function getRepresentativeWeight(sets: LoggedSetInput[]): number {
  if (sets.length === 0) return 0;
  return Math.max(...sets.map((s) => Number(s.weightKg) || 0));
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
 * - Evaluates newest working session and last non-estimated session.
 * - Holds load & reps when the previous session was marked Estimated.
 * - Advances load by `weightStepKg` and resets reps to `repMin` when all working sets hit `repMax`.
 * - Otherwise holds load and targets +1 rep on each lagging set (< repMax).
 */
export function calculateNextSessionTarget(
  config: ExerciseProgressionConfig,
  sessions: ExerciseSessionHistory[]
): NextSessionTarget {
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
      rationale: `Set clean baseline for ${targetSets} x ${repMin}-${repMax} reps.`,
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

  const prevReps = Array.from({ length: targetSets }, (_, idx) => {
    const s = reference.workingSets[idx];
    return s ? s.reps : 0;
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
      rationale: 'Confirm clean reps at this weight before adding load.',
    };
  }

  // Latest session is clean (non-estimated)
  const baseWeight = roundWeight(reference.weightKg);
  const allSetsHitTop =
    reference.workingSets.length >= targetSets &&
    reference.workingSets.slice(0, targetSets).every((s) => s.reps >= repMax);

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
      rationale: `Hit ${repMax} reps on all sets. Step up load and reset to ${repMin} reps.`,
    };
  }

  // Hold weight, add +1 rep on lagging sets (< repMax)
  const targetRepsPerSet = prevReps.map((r) => {
    if (r <= 0) return repMin;
    if (r >= repMax) return repMax;
    return Math.min(repMax, r + 1);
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

  const stalledSessionsCount = countConsecutiveStalledSessions(
    cleanSessions,
    targetSets,
    repMax
  );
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

  // 4. Confirm estimated or add reps
  const activeRepPush = targets.find(
    (t) =>
      (t.target.action === 'add_reps' || t.target.action === 'confirm_estimated') &&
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
  const loadStr =
    target.targetWeightKg !== null ? formatMassString(target.targetWeightKg, unitPrefs, 1) : null;

  if (target.action === 'baseline' || loadStr === null) {
    return [
      { text: 'Match ' },
      { text: `${targetReps} clean reps`, bold: true },
      { text: ' to set baseline' },
    ];
  }

  if (target.action === 'increase_weight') {
    return [
      { text: 'Target: ' },
      { text: loadStr, bold: true },
      { text: ' x ' },
      { text: `${targetReps} clean reps`, bold: true },
    ];
  }

  if (target.action === 'confirm_estimated') {
    return [
      { text: 'Confirm: ' },
      { text: loadStr, bold: true },
      { text: ' x ' },
      { text: `${targetReps} reps`, bold: true },
    ];
  }

  if (target.isCloseToJump && target.targetWeightKg !== null) {
    const nextLoadStr = formatMassString(
      target.targetWeightKg + config.weightStepKg,
      unitPrefs,
      1
    );
    return [
      { text: 'Target: ' },
      { text: loadStr, bold: true },
      { text: ' x ' },
      { text: `${targetReps} reps`, bold: true },
      { text: ` (${target.repsRemainingToJump} to ${nextLoadStr})` },
    ];
  }

  if (target.isStalled) {
    return [
      { text: 'Target: ' },
      { text: loadStr, bold: true },
      { text: ' x ' },
      { text: `${targetReps} reps`, bold: true },
      { text: ' (plateau)' },
    ];
  }

  return [
    { text: 'Target: ' },
    { text: loadStr, bold: true },
    { text: ' x ' },
    { text: `${targetReps} reps`, bold: true },
  ];
}

