import { formatMassString, formatPlateLevel, type UnitPreferences } from "../units";
import type { SplitProgressionPlan, WeightMode } from "../../types/database";
import type {
  CoachAdvicePart,
  DailyPriorityGoal,
  ExerciseProgressionConfig,
  ExerciseSessionHistory,
  LoggedSetInput,
  NextSessionTarget,
  SplitProgressionEvaluation,
} from "./types";
import { calculateNextSessionTarget } from "./exerciseTarget";
import { evaluateSplitProgression } from "./splitEvaluator";

function formatLoadForMode(
  load: number,
  weightMode: WeightMode | undefined,
  unitPrefs: Pick<UnitPreferences, 'show_kg' | 'show_lbs' | 'primary_mass_unit'>
): string {
  if (weightMode === 'plate') {
    return formatPlateLevel(load, 'long');
  }
  return formatMassString(load, unitPrefs, 1);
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
    const step = closeToJump.config.weightMode === 'plate' ? 1 : closeToJump.config.weightStepKg;
    const nextLoad = formatLoadForMode(
      closeToJump.target.targetWeightKg + step,
      closeToJump.config.weightMode,
      unitPrefs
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
    const currentLoad = formatLoadForMode(
      deloadOrStalled.target.targetWeightKg,
      deloadOrStalled.config.weightMode,
      unitPrefs
    );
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
    const newLoad = formatLoadForMode(
      weightJump.target.targetWeightKg,
      weightJump.config.weightMode,
      unitPrefs
    );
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
    const loadStr = formatLoadForMode(
      setTarget?.targetWeightKg ?? activeRepPush.target.targetWeightKg,
      activeRepPush.config.weightMode,
      unitPrefs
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
    const loadStr = formatLoadForMode(
      needsCleanConfirm.target.targetWeightKg,
      needsCleanConfirm.config.weightMode,
      unitPrefs
    );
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


export function buildCoachAdviceSentence(
  target: NextSessionTarget,
  config: Pick<ExerciseProgressionConfig, 'repMin' | 'repMax' | 'weightStepKg' | 'weightMode'>,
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
    setWeight !== null ? formatLoadForMode(setWeight, config.weightMode, unitPrefs) : null;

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
