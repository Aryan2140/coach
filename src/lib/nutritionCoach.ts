import {
  calculateNextSessionTarget,
  type ExerciseSessionHistory,
  type NextSessionTarget,
} from './progressionEngine';
import type {
  Exercise,
  NutritionLog,
  NutritionPhase,
  NutritionPhaseType,
  QueuedNextPhase,
  SplitExercise,
} from '../types/database';

export interface NutritionPhasePreset {
  id: NutritionPhaseType;
  name: string;
  defaultWeeks: number;
  kcalDeltaFromMaintenance: number;
  summary: string;
}

export const NUTRITION_PHASE_PRESETS: NutritionPhasePreset[] = [
  {
    id: 'lean_bulk',
    name: 'Lean Bulk',
    defaultWeeks: 16,
    kcalDeltaFromMaintenance: 200,
    summary: 'Modest surplus focused on training carbs',
  },
  {
    id: 'recomp',
    name: 'Recomp',
    defaultWeeks: 12,
    kcalDeltaFromMaintenance: 0,
    summary: 'Around maintenance with high protein',
  },
  {
    id: 'cut',
    name: 'Cut',
    defaultWeeks: 10,
    kcalDeltaFromMaintenance: -350,
    summary: 'Steady deficit protecting protein and carbs',
  },
  {
    id: 'mini_cut',
    name: 'Mini Cut',
    defaultWeeks: 4,
    kcalDeltaFromMaintenance: -500,
    summary: 'Short, focused deficit block',
  },
  {
    id: 'maintenance',
    name: 'Maintenance',
    defaultWeeks: 8,
    kcalDeltaFromMaintenance: 0,
    summary: 'Hold weight and recover training capacity',
  },
  {
    id: 'deload',
    name: 'Deload Week',
    defaultWeeks: 1,
    kcalDeltaFromMaintenance: 0,
    summary: 'Maintenance calories + auto-scales workout weights to 85% & trims sets',
  },
];

function parseIsoUtcMs(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map((n) => Number.parseInt(n, 10));
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return Date.UTC(2026, 0, 1);
  }
  return Date.UTC(y, m - 1, d);
}

export function addDaysIso(isoDate: string, days: number): string {
  const ms = parseIsoUtcMs(isoDate) + Math.round(days) * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

export function diffDaysIso(startIso: string, endIso: string): number {
  const ms = parseIsoUtcMs(endIso) - parseIsoUtcMs(startIso);
  return Math.round(ms / 86_400_000);
}

export function computeEndDate(startDateIso: string, durationWeeks: number): string {
  const weeks = Math.max(1, Math.min(52, Math.round(durationWeeks)));
  return addDaysIso(startDateIso, weeks * 7);
}

export interface PhaseProgress {
  totalDays: number;
  elapsedDays: number;
  remainingDays: number;
  currentWeek: number;
  totalWeeks: number;
  percentComplete: number;
  isEnded: boolean;
}

export function computePhaseProgress(
  phase: Pick<NutritionPhase, 'start_date' | 'end_date' | 'duration_weeks' | 'status' | 'paused_at'>,
  todayIso: string
): PhaseProgress {
  const totalWeeks = Math.max(1, Math.round(phase.duration_weeks));
  const totalDays = Math.max(7, diffDaysIso(phase.start_date, phase.end_date));
  const effectiveToday =
    phase.status === 'paused' && phase.paused_at
      ? phase.paused_at.slice(0, 10)
      : todayIso;

  const rawElapsed = Math.max(0, diffDaysIso(phase.start_date, effectiveToday));
  const elapsedDays = Math.min(totalDays, rawElapsed);
  const remainingDays = Math.max(0, totalDays - rawElapsed);
  const currentWeek = Math.min(totalWeeks, Math.floor(rawElapsed / 7) + 1);
  const percentComplete = Math.max(
    0,
    Math.min(100, Math.round((elapsedDays / totalDays) * 100))
  );
  const isEnded = phase.status === 'active' && effectiveToday >= phase.end_date;

  return {
    totalDays,
    elapsedDays,
    remainingDays,
    currentWeek,
    totalWeeks,
    percentComplete,
    isEnded,
  };
}

export interface MacroTargetsTuple {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

/**
 * Adjusts carbs and fats cleanly for a calorie delta while keeping protein steady.
 * Allocates ~70% of the calorie change to carbohydrates and ~30% to fats (floored >= 35g fat, >= 40g carbs).
 */
export function adjustMacrosForKcalDelta(
  base: MacroTargetsTuple,
  deltaKcal: number
): MacroTargetsTuple {
  const nextKcal = Math.max(800, Math.min(10000, Math.round(base.kcal + deltaKcal)));
  const effectiveDelta = nextKcal - base.kcal;
  if (effectiveDelta === 0) {
    return {
      kcal: base.kcal,
      protein_g: Math.round(base.protein_g),
      carbs_g: Math.round(base.carbs_g),
      fat_g: Math.round(base.fat_g),
    };
  }

  const proteinG = Math.max(0, Math.round(base.protein_g));
  const fatDeltaG = Math.round((effectiveDelta * 0.3) / 9);
  const nextFatG = Math.max(35, Math.round(base.fat_g + fatDeltaG));
  const actualFatKcalDelta = (nextFatG - Math.round(base.fat_g)) * 9;
  const remainingDeltaKcal = effectiveDelta - actualFatKcalDelta;
  const nextCarbsG = Math.max(40, Math.round(base.carbs_g + remainingDeltaKcal / 4));

  return {
    kcal: nextKcal,
    protein_g: proteinG,
    carbs_g: nextCarbsG,
    fat_g: nextFatG,
  };
}

export function buildPresetTargets(
  preset: NutritionPhasePreset,
  baseMaintenance: MacroTargetsTuple
): MacroTargetsTuple {
  return adjustMacrosForKcalDelta(baseMaintenance, preset.kcalDeltaFromMaintenance);
}

export interface MaintenanceRampWeek {
  week: number;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  deltaFromStartKcal: number;
}

export interface MaintenanceRampPlan {
  stepKcal: number;
  durationWeeks: number;
  startKcal: number;
  targetMaintenanceKcal: number;
  weeks: MaintenanceRampWeek[];
}

export function buildMaintenanceRampPlan(input: {
  currentKcal: number;
  maintenanceKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  stepKcal?: number;
  durationWeeks?: number;
}): MaintenanceRampPlan {
  const startKcal = Math.max(800, Math.round(input.currentKcal));
  const targetKcal = Math.max(800, Math.round(input.maintenanceKcal));
  const diff = targetKcal - startKcal;
  const direction = diff === 0 ? 1 : diff > 0 ? 1 : -1;

  const rawMagnitude =
    input.stepKcal !== undefined && Number.isFinite(input.stepKcal)
      ? Math.max(25, Math.min(300, Math.abs(Math.round(input.stepKcal))))
      : 100;
  const signedStep = diff === 0 ? 0 : direction * rawMagnitude;

  const autoWeeks =
    diff === 0 || rawMagnitude === 0
      ? 2
      : Math.max(2, Math.min(8, Math.ceil(Math.abs(diff) / rawMagnitude)));

  const durationWeeks =
    input.durationWeeks !== undefined && Number.isFinite(input.durationWeeks)
      ? Math.max(1, Math.min(16, Math.round(input.durationWeeks)))
      : autoWeeks;

  const base: MacroTargetsTuple = {
    kcal: startKcal,
    protein_g: Math.round(input.proteinG),
    carbs_g: Math.round(input.carbsG),
    fat_g: Math.round(input.fatG),
  };

  const weeks: MaintenanceRampWeek[] = [];
  for (let w = 1; w <= durationWeeks; w++) {
    let weekKcal = startKcal + signedStep * w;
    if (direction > 0) {
      weekKcal = Math.min(targetKcal, weekKcal);
    } else if (direction < 0) {
      weekKcal = Math.max(targetKcal, weekKcal);
    }
    if (w === durationWeeks) {
      weekKcal = targetKcal;
    }
    const delta = weekKcal - startKcal;
    const adjusted = adjustMacrosForKcalDelta(base, delta);
    weeks.push({
      week: w,
      kcal: adjusted.kcal,
      protein_g: adjusted.protein_g,
      carbs_g: adjusted.carbs_g,
      fat_g: adjusted.fat_g,
      deltaFromStartKcal: delta,
    });
  }

  return {
    stepKcal: signedStep,
    durationWeeks,
    startKcal,
    targetMaintenanceKcal: targetKcal,
    weeks,
  };
}

export interface EffectivePhaseTargets extends MacroTargetsTuple {
  weekNumber: number;
  weeklyStepKcal: number;
}

/**
 * Resolves the active calorie/macro targets for `todayIso`.
 * For a `maintenance_ramp` phase, automatically steps calories each elapsed week
 * from `target_kcal` toward `ramp_target_kcal` by `ramp_step_kcal`, holding protein steady.
 */
export function getEffectivePhaseTargets(
  phase: Pick<
    NutritionPhase,
    | 'phase_type'
    | 'start_date'
    | 'end_date'
    | 'duration_weeks'
    | 'status'
    | 'paused_at'
    | 'target_kcal'
    | 'target_protein_g'
    | 'target_carbs_g'
    | 'target_fat_g'
    | 'ramp_step_kcal'
    | 'ramp_target_kcal'
  >,
  todayIso: string
): EffectivePhaseTargets {
  const progress = computePhaseProgress(phase, todayIso);

  if (
    phase.phase_type !== 'maintenance_ramp' ||
    phase.ramp_target_kcal == null ||
    phase.ramp_step_kcal == null
  ) {
    return {
      kcal: phase.target_kcal,
      protein_g: phase.target_protein_g,
      carbs_g: phase.target_carbs_g,
      fat_g: phase.target_fat_g,
      weekNumber: progress.currentWeek,
      weeklyStepKcal: 0,
    };
  }

  const plan = buildMaintenanceRampPlan({
    currentKcal: phase.target_kcal,
    maintenanceKcal: phase.ramp_target_kcal,
    proteinG: phase.target_protein_g,
    carbsG: phase.target_carbs_g,
    fatG: phase.target_fat_g,
    stepKcal: Math.abs(phase.ramp_step_kcal),
    durationWeeks: phase.duration_weeks,
  });

  const idx = Math.max(0, Math.min(plan.weeks.length - 1, progress.currentWeek - 1));
  const current = plan.weeks[idx];

  return {
    kcal: current.kcal,
    protein_g: current.protein_g,
    carbs_g: current.carbs_g,
    fat_g: current.fat_g,
    weekNumber: progress.currentWeek,
    weeklyStepKcal: plan.stepKcal,
  };
}

export function formatPhasePillText(
  phase: Pick<
    NutritionPhase,
    | 'name'
    | 'phase_type'
    | 'start_date'
    | 'end_date'
    | 'duration_weeks'
    | 'status'
    | 'paused_at'
    | 'ramp_step_kcal'
  >,
  todayIso: string
): string {
  const p = computePhaseProgress(phase, todayIso);
  if (phase.status === 'paused') {
    return `${phase.name} · Paused (Wk ${p.currentWeek}/${p.totalWeeks})`;
  }
  if (p.isEnded) {
    return `${phase.name} · Complete`;
  }
  if (phase.phase_type === 'maintenance_ramp') {
    const step = phase.ramp_step_kcal ?? 0;
    const sign = step >= 0 ? '+' : '';
    return `Ramp · Wk ${p.currentWeek}/${p.totalWeeks} · ${sign}${step} kcal`;
  }
  if (phase.phase_type === 'deload') {
    return `Deload · 85% Load (${p.remainingDays}d left)`;
  }
  return `${phase.name} · ${p.remainingDays}d left (Wk ${p.currentWeek}/${p.totalWeeks})`;
}

export const DEFAULT_DELOAD_LOAD_FACTOR = 0.85;

/**
 * Returns true when an active, non-paused, non-ended 'deload' nutrition phase
 * is running on `todayIso`.
 */
export function isActiveDeloadPhase(
  phase: Pick<
    NutritionPhase,
    'phase_type' | 'start_date' | 'end_date' | 'duration_weeks' | 'status' | 'paused_at'
  > | null | undefined,
  todayIso: string
): boolean {
  if (!phase || phase.phase_type !== 'deload' || phase.status !== 'active') {
    return false;
  }
  return !computePhaseProgress(phase, todayIso).isEnded;
}

/**
 * Reduces working sets by ~40% during a deload week (e.g. 4→2, 3→2, 5→3, min 1).
 */
export function getDeloadTargetSets(baseSets: number): number {
  const safeBase = Math.max(1, Math.round(baseSets));
  if (safeBase <= 1) return 1;
  return Math.max(1, Math.round(safeBase * 0.6));
}

function roundWeightDownToStep(weightKg: number, stepKg: number): number {
  const step = Number.isFinite(stepKg) && stepKg > 0 ? stepKg : 2.5;
  const scaled = Math.floor(weightKg / step + 1e-6) * step;
  return Math.max(0, Math.round(scaled * 1000) / 1000);
}

/**
 * Scales an exercise's NextSessionTarget weights to `loadFactor` (default 85%),
 * rounded cleanly to `weightStepKg`, without mutating historical progression data.
 */
export function applyDeloadToExerciseTarget(
  target: NextSessionTarget,
  weightStepKg: number,
  loadFactor = DEFAULT_DELOAD_LOAD_FACTOR
): NextSessionTarget {
  const factor = Math.max(0.5, Math.min(0.95, loadFactor));
  const pctLabel = Math.round(factor * 100);
  const scaleWeight = (w: number | null): number | null => {
    if (w == null || !Number.isFinite(w) || w <= 0) return w;
    return roundWeightDownToStep(w * factor, weightStepKg);
  };

  const nextTargetWeightKg = scaleWeight(target.targetWeightKg);
  const nextTargetWeightsPerSet = target.targetWeightsPerSet.map((w) => scaleWeight(w));
  const nextSetTargets = target.setTargets.map((st) => ({
    ...st,
    targetWeightKg: scaleWeight(st.targetWeightKg),
    action: 'deload' as const,
    isTargetedSet: false,
    reason: `Deload · ${pctLabel}% load`,
  }));

  return {
    ...target,
    action: 'deload',
    targetWeightKg: nextTargetWeightKg,
    targetWeightsPerSet: nextTargetWeightsPerSet,
    setTargets: nextSetTargets,
    targetedSetIndices: [],
    isExerciseTargeted: false,
    rationale: `Deload week active — working weight scaled to ${pctLabel}% with reduced sets to clear fatigue.`,
  };
}

export function estimateMaintenanceFromPhase(
  phase: Pick<NutritionPhase, 'phase_type' | 'target_kcal' | 'ramp_target_kcal'>
): number {
  if (phase.ramp_target_kcal && phase.ramp_target_kcal >= 800) {
    return phase.ramp_target_kcal;
  }
  switch (phase.phase_type) {
    case 'mini_cut':
      return phase.target_kcal + 600;
    case 'cut':
      return phase.target_kcal + 450;
    case 'lean_bulk':
      return Math.max(1200, phase.target_kcal - 250);
    default:
      return phase.target_kcal;
  }
}

export function buildQueuedPhaseFromPreset(
  preset: NutritionPhasePreset,
  maintenanceBase: MacroTargetsTuple
): QueuedNextPhase {
  const t = buildPresetTargets(preset, maintenanceBase);
  return {
    name: preset.name,
    phase_type: preset.id,
    duration_weeks: preset.defaultWeeks,
    target_kcal: t.kcal,
    target_protein_g: t.protein_g,
    target_carbs_g: t.carbs_g,
    target_fat_g: t.fat_g,
  };
}

/* ------------------------------------------------------------------ */
/* Progression-Linked Stall Feedback & Adaptive Presets                */
/* ------------------------------------------------------------------ */

export interface RecentIntakeAverage {
  loggedDays: number;
  avgKcal: number;
  avgProteinG: number;
  avgCarbsG: number;
  avgFatG: number;
}

/**
 * Averages daily intake over the past `windowDays` days (inclusive of `todayIso`),
 * counting only days with at least one logged entry so unlogged days do not distort averages.
 */
export function computeRecentIntakeAverage(
  logs: Pick<NutritionLog, 'logged_date' | 'energy_kcal' | 'protein_g' | 'carbs_g' | 'fat_g'>[],
  todayIso: string,
  windowDays = 14
): RecentIntakeAverage {
  const startIso = addDaysIso(todayIso, -(Math.max(1, windowDays) - 1));
  const byDay = new Map<string, { kcal: number; p: number; c: number; f: number }>();

  for (const log of logs) {
    if (log.logged_date < startIso || log.logged_date > todayIso) continue;
    const prev = byDay.get(log.logged_date) ?? { kcal: 0, p: 0, c: 0, f: 0 };
    prev.kcal += Number(log.energy_kcal) || 0;
    prev.p += Number(log.protein_g) || 0;
    prev.c += Number(log.carbs_g) || 0;
    prev.f += Number(log.fat_g) || 0;
    byDay.set(log.logged_date, prev);
  }

  const validDays = [...byDay.values()].filter((d) => d.kcal > 0 || d.p > 0);
  if (validDays.length === 0) {
    return { loggedDays: 0, avgKcal: 0, avgProteinG: 0, avgCarbsG: 0, avgFatG: 0 };
  }

  const n = validDays.length;
  return {
    loggedDays: n,
    avgKcal: Math.round(validDays.reduce((s, d) => s + d.kcal, 0) / n),
    avgProteinG: Math.round(validDays.reduce((s, d) => s + d.p, 0) / n),
    avgCarbsG: Math.round(validDays.reduce((s, d) => s + d.c, 0) / n),
    avgFatG: Math.round(validDays.reduce((s, d) => s + d.f, 0) / n),
  };
}

export interface StallFuelFeedback {
  kind: 'increase_protein' | 'increase_carbs';
  stalledCount: number;
  stalledExerciseNames: string[];
  headline: string;
  detail: string;
  deltaProteinG: number;
  deltaCarbsG: number;
  deltaKcal: number;
}

/**
 * Counts exercises stalled across 3 or more consecutive clean sessions via `progressionEngine.ts`.
 */
export function detectStalledExercises(input: {
  exercises: Pick<Exercise, 'id' | 'name'>[];
  splitExercises: Pick<SplitExercise, 'exercise_id' | 'target_sets' | 'rep_min' | 'rep_max' | 'weight_step_kg'>[];
  historyByExercise: Record<string, ExerciseSessionHistory[]>;
}): { stalledCount: number; stalledExerciseNames: string[] } {
  const nameById = new Map(input.exercises.map((e) => [e.id, e.name]));
  const configById = new Map<
    string,
    { targetSets: number; repMin: number; repMax: number; weightStepKg: number }
  >();

  for (const se of input.splitExercises) {
    if (!configById.has(se.exercise_id)) {
      configById.set(se.exercise_id, {
        targetSets: se.target_sets,
        repMin: se.rep_min,
        repMax: se.rep_max,
        weightStepKg: Number(se.weight_step_kg) || 2.5,
      });
    }
  }

  const candidateIds = new Set<string>([
    ...configById.keys(),
    ...Object.keys(input.historyByExercise),
  ]);

  const stalledNames: string[] = [];
  for (const exerciseId of candidateIds) {
    const sessions = input.historyByExercise[exerciseId];
    if (!sessions || sessions.length < 3) continue;
    const cfg = configById.get(exerciseId) ?? {
      targetSets: 3,
      repMin: 6,
      repMax: 10,
      weightStepKg: 2.5,
    };
    const name = nameById.get(exerciseId) ?? 'Exercise';
    const target = calculateNextSessionTarget(
      {
        exerciseId,
        exerciseName: name,
        targetSets: cfg.targetSets,
        repMin: cfg.repMin,
        repMax: cfg.repMax,
        weightStepKg: cfg.weightStepKg,
      },
      sessions
    );
    if (target.stalledSessionsCount >= 3) {
      stalledNames.push(name);
    }
  }

  return { stalledCount: stalledNames.length, stalledExerciseNames: stalledNames };
}

/**
 * Cross-references multi-lift stalls (3+ consecutive sessions) against 14-day nutrition logs.
 */
export function evaluateStallFuelFeedback(input: {
  exercises: Pick<Exercise, 'id' | 'name'>[];
  splitExercises: Pick<SplitExercise, 'exercise_id' | 'target_sets' | 'rep_min' | 'rep_max' | 'weight_step_kg'>[];
  historyByExercise: Record<string, ExerciseSessionHistory[]>;
  nutritionLogs: Pick<NutritionLog, 'logged_date' | 'energy_kcal' | 'protein_g' | 'carbs_g' | 'fat_g'>[];
  targetKcal: number;
  targetProteinG: number;
  todayIso: string;
}): StallFuelFeedback | null {
  const { stalledCount, stalledExerciseNames } = detectStalledExercises({
    exercises: input.exercises,
    splitExercises: input.splitExercises,
    historyByExercise: input.historyByExercise,
  });

  if (stalledCount < 2) return null;

  const intake = computeRecentIntakeAverage(input.nutritionLogs, input.todayIso, 14);
  if (intake.loggedDays < 4) return null;

  const proteinGap = Math.round(input.targetProteinG - intake.avgProteinG);
  if (proteinGap >= 10) {
    const deltaProteinG = Math.min(40, Math.max(15, Math.round(proteinGap / 5) * 5));
    return {
      kind: 'increase_protein',
      stalledCount,
      stalledExerciseNames,
      headline: `${stalledCount} lifts stalled: consider +${deltaProteinG}g protein/day`,
      detail: `14-day average protein is ${intake.avgProteinG}g vs ${Math.round(input.targetProteinG)}g target.`,
      deltaProteinG,
      deltaCarbsG: 0,
      deltaKcal: deltaProteinG * 4,
    };
  }

  if (intake.avgKcal <= input.targetKcal + 50) {
    const deltaCarbsG = 35;
    const deltaKcal = deltaCarbsG * 4;
    return {
      kind: 'increase_carbs',
      stalledCount,
      stalledExerciseNames,
      headline: `Stall detected: try +${deltaCarbsG}g carbs (+${deltaKcal} kcal/day)`,
      detail: `Protein averaged ${intake.avgProteinG}g over ${intake.loggedDays}d while ${stalledCount} lifts stalled across 3+ sessions.`,
      deltaProteinG: 0,
      deltaCarbsG,
      deltaKcal,
    };
  }

  return null;
}

export type PresetFeedbackOption = 'keep_carbs' | 'make_gentler' | 'higher_protein';

export interface AdaptivePresetResult {
  baseline: MacroTargetsTuple;
  proposed: MacroTargetsTuple;
  source: 'recent_logs' | 'active_profile';
  loggedDays: number;
  reason: string;
}

const HORMONAL_FAT_FLOOR_G = 50;

/**
 * Science-based dynamic preset calculator:
 * - Uses 7 to 14 day average intake when >= 4 logged days exist; otherwise active profile targets.
 * - Always protects protein first.
 * - In cuts (-300 to -400 kcal) and mini cuts (-450 to -550 kcal), trims dietary fats first
 *   down to the 50g hormonal floor before reducing training carbs.
 * - In lean bulk (+150 to +250 kcal), allocates the majority (~80%) of the surplus to carbs.
 * - Supports interactive user feedback pills (`keep_carbs`, `make_gentler`, `higher_protein`).
 */
export function calculateAdaptivePreset(input: {
  preset: NutritionPhasePreset;
  recentIntake: RecentIntakeAverage;
  fallbackTargets: MacroTargetsTuple;
  stalledCount?: number;
  feedback?: PresetFeedbackOption[];
}): AdaptivePresetResult {
  const feedbackSet = new Set(input.feedback ?? []);
  const useLogs = input.recentIntake.loggedDays >= 4 && input.recentIntake.avgKcal >= 900;

  const baseline: MacroTargetsTuple = useLogs
    ? {
        kcal: input.recentIntake.avgKcal,
        protein_g: Math.max(input.recentIntake.avgProteinG, Math.round(input.fallbackTargets.protein_g * 0.9)),
        carbs_g: Math.max(40, input.recentIntake.avgCarbsG),
        fat_g: Math.max(HORMONAL_FAT_FLOOR_G, input.recentIntake.avgFatG),
      }
    : {
        kcal: Math.round(input.fallbackTargets.kcal),
        protein_g: Math.round(input.fallbackTargets.protein_g),
        carbs_g: Math.round(input.fallbackTargets.carbs_g),
        fat_g: Math.round(input.fallbackTargets.fat_g),
      };

  // Protect current protein target at minimum
  const protectedProtein = Math.max(
    baseline.protein_g,
    Math.round(input.fallbackTargets.protein_g)
  );

  let deltaKcal = input.preset.kcalDeltaFromMaintenance;
  const stalled = (input.stalledCount ?? 0) >= 2;

  if (input.preset.id === 'lean_bulk') {
    deltaKcal = stalled ? 250 : 200;
  } else if (input.preset.id === 'cut') {
    deltaKcal = stalled ? -300 : -350;
  } else if (input.preset.id === 'mini_cut') {
    deltaKcal = stalled ? -450 : -500;
  } else if (input.preset.id === 'maintenance' && stalled) {
    deltaKcal = 100;
  }

  if (feedbackSet.has('make_gentler') && deltaKcal !== 0) {
    deltaKcal = Math.round((deltaKcal * 0.7) / 25) * 25;
  }

  let nextKcal = Math.max(1000, Math.min(10000, Math.round(baseline.kcal + deltaKcal)));
  let nextProteinG = protectedProtein;
  let nextCarbsG = baseline.carbs_g;
  let nextFatG = baseline.fat_g;

  if (deltaKcal < 0) {
    // Cut / Mini Cut: protect protein and training carbs; trim fats first down to 50g floor.
    const deficitNeeded = Math.abs(deltaKcal);
    const trimmableFatG = Math.max(0, baseline.fat_g - HORMONAL_FAT_FLOOR_G);
    const fatCutG = Math.min(trimmableFatG, Math.round(deficitNeeded / 9));
    nextFatG = baseline.fat_g - fatCutG;
    const remainingDeficit = Math.max(0, deficitNeeded - fatCutG * 9);
    const carbCutG = Math.round(remainingDeficit / 4);
    nextCarbsG = Math.max(50, baseline.carbs_g - carbCutG);
  } else if (deltaKcal > 0) {
    // Lean Bulk / Stall recovery: allocate ~80% of surplus to carbohydrates, ~20% to fats.
    const carbAddG = Math.round((deltaKcal * 0.8) / 4);
    const fatAddG = Math.round((deltaKcal * 0.2) / 9);
    nextCarbsG = baseline.carbs_g + carbAddG;
    nextFatG = baseline.fat_g + fatAddG;
  }

  if (feedbackSet.has('higher_protein')) {
    const bumpG = 20;
    nextProteinG += bumpG;
    const offsetKcal = bumpG * 4;
    const extraFatTrimG = Math.min(
      Math.max(0, nextFatG - HORMONAL_FAT_FLOOR_G),
      Math.round(offsetKcal / 9)
    );
    nextFatG -= extraFatTrimG;
    const remKcal = Math.max(0, offsetKcal - extraFatTrimG * 9);
    nextCarbsG = Math.max(50, nextCarbsG - Math.round(remKcal / 4));
  }

  if (feedbackSet.has('keep_carbs')) {
    const carbBoostG = 25;
    const fatSwapG = Math.min(
      Math.max(0, nextFatG - HORMONAL_FAT_FLOOR_G),
      Math.round((carbBoostG * 4) / 9)
    );
    nextCarbsG += carbBoostG;
    if (fatSwapG > 0) {
      nextFatG -= fatSwapG;
    } else {
      // Fat is already at hormonal floor; ease kcal slightly to preserve training carbs
      nextKcal += 75;
    }
  }

  // Build 1 concise science-backed reason line (no em dashes, no filler)
  const sourceLabel = useLogs
    ? `Based on your ${input.recentIntake.loggedDays}-day avg`
    : 'Based on your active macro profile';
  let detailClause = 'holding protein steady';
  if (deltaKcal < 0) {
    detailClause = `fats trimmed toward ${HORMONAL_FAT_FLOOR_G}g floor to protect training carbs`;
  } else if (deltaKcal > 0) {
    detailClause = stalled
      ? 'extra carbs added to break recent lift stalls'
      : 'surplus focused on carbohydrates to fuel training';
  }

  return {
    baseline,
    proposed: {
      kcal: nextKcal,
      protein_g: nextProteinG,
      carbs_g: nextCarbsG,
      fat_g: nextFatG,
    },
    source: useLogs ? 'recent_logs' : 'active_profile',
    loggedDays: input.recentIntake.loggedDays,
    reason: `${sourceLabel}, ${detailClause}.`,
  };
}
