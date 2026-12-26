import type {
  AlignedSetSlot,
  CalculateTargetOptions,
  ExerciseProgressionConfig,
  ExerciseSessionHistory,
  NextSessionTarget,
  ProgressionAction,
  SetProgressionTarget,
} from "./types";
import {
  alignWorkingSetsToSlots,
  computeEpleyE1RM,
  countStandaloneConsecutiveStalls,
  daysSinceTimestamp,
  didSetImprove,
  getWorkingSetsRaw,
  hasMixedWeightsAcrossSlots,
  roundToStep,
  roundWeight,
} from "./setAlignment";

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
  const isPlateMode = config.weightMode === 'plate';
  const stepKg = isPlateMode ? 1 : Math.max(0.25, Number(config.weightStepKg) || 2.5);
  const isTargeted = options.isTargeted ?? true;
  const cooldownRemainingSessions = Math.max(
    0,
    Math.round(options.cooldownRemainingSessions ?? 0)
  );
  const maxSetsToPush = Math.max(1, Math.min(targetSets, Math.round(options.maxSetsToPush ?? 1)));

  const projectSetForMode = <T extends { weightKg: number; weightMode?: 'mass' | 'plate'; plateLevel?: number | null }>(
    sets: T[]
  ): T[] =>
    sets
      .filter((s) => (s.weightMode === 'plate' ? 'plate' : 'mass') === (isPlateMode ? 'plate' : 'mass'))
      .map((s) =>
        isPlateMode
          ? {
              ...s,
              weightKg:
                s.plateLevel !== undefined && s.plateLevel !== null
                  ? Number(s.plateLevel)
                  : Number(s.weightKg) || 0,
            }
          : s
      );

  const modeSessions = sessions
    .map((s) => ({
      ...s,
      sets: projectSetForMode(s.sets),
    }))
    .filter((s) => s.sets.length > 0);

  const sortedWithWorking = [...modeSessions]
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
        prevW !== null && prevW > 0
          ? isPlateMode
            ? Math.max(1, Math.round(prevW) - 1)
            : roundToStep(prevW * 0.9, stepKg)
          : prevW;
      return {
        setIndex: idx,
        targetWeightKg: deloadW,
        previousWeightKg: prevW,
        targetReps: repMin,
        previousReps: hasPrevForSlot[idx] ? prevRepsPerSet[idx] : 0,
        hasPreviousSet: hasPrevForSlot[idx],
        action: 'deload',
        isTargetedSet: false,
        reason: isPlateMode
          ? 'Drop 1 plate to clear accumulated fatigue.'
          : 'Deload 10% to clear accumulated fatigue.',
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
    ? alignWorkingSetsToSlots(projectSetForMode(options.todayLoggedSets), targetSets)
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

