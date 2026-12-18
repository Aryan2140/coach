import {
  buildDeterministicSplitPlan,
  computeSplitPlanHash,
  type SplitPlanExerciseInput,
} from "../splitProgressionPlanner";
import type { SplitProgressionPlan } from "../../types/database";
import type {
  AlignedSetSlot,
  ExerciseSessionHistory,
  NextSessionTarget,
  SplitProgressionEvaluation,
  SplitProgressionInput,
} from "./types";
import {
  alignWorkingSetsToSlots,
  daysSinceTimestamp,
  didSessionImprove,
  didSessionRegressSignificantly,
  getWorkingSetsRaw,
} from "./setAlignment";
import { calculateNextSessionTarget } from "./exerciseTarget";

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

