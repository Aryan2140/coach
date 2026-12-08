import type {
  NutritionPhase,
  NutritionPhaseType,
  QueuedNextPhase,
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
    kcalDeltaFromMaintenance: 250,
    summary: 'Slow surplus to build lean mass',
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
    kcalDeltaFromMaintenance: -450,
    summary: 'Steady deficit for sustained fat loss',
  },
  {
    id: 'mini_cut',
    name: 'Mini Cut',
    defaultWeeks: 4,
    kcalDeltaFromMaintenance: -650,
    summary: 'Short, focused deficit block',
  },
  {
    id: 'maintenance',
    name: 'Maintenance',
    defaultWeeks: 8,
    kcalDeltaFromMaintenance: 0,
    summary: 'Hold weight and recover training capacity',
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
  return `${phase.name} · ${p.remainingDays}d left (Wk ${p.currentWeek}/${p.totalWeeks})`;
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
