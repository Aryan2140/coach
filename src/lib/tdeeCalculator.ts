import { KCAL_TO_KJ, lbsToKg } from './units';
import type { NutritionPhaseType, UserPreferences } from '../types/database';

export type BiologicalSex = 'male' | 'female';
export type MuscleMassLevel = 'beginner' | 'average' | 'muscular' | 'advanced';
export type ActivityLevel = 'light' | 'moderate' | 'active' | 'very_active';
export type TdeeGoal = 'maintenance' | 'lean_bulk' | 'recomp' | 'cut' | 'mini_cut';

export const DEFAULT_SEX: BiologicalSex = 'male';
export const DEFAULT_HEIGHT_CM = 175;
export const DEFAULT_AGE_YEARS = 25;
export const DEFAULT_MUSCLE_MASS_LEVEL: MuscleMassLevel = 'average';
export const DEFAULT_ACTIVITY_LEVEL: ActivityLevel = 'moderate';
export const DEFAULT_TDEE_GOAL: TdeeGoal = 'maintenance';

export interface MuscleMassOption {
  id: MuscleMassLevel;
  shortLabel: string;
  label: string;
  helper: string;
  lbmFactor: number;
  proteinFactor: number;
}

export const MUSCLE_MASS_OPTIONS: MuscleMassOption[] = [
  {
    id: 'beginner',
    shortLabel: 'Beginner',
    label: 'Beginner / Lower Muscle',
    helper: 'New to lifting or returning after a long break.',
    lbmFactor: 0.72,
    proteinFactor: 1.8,
  },
  {
    id: 'average',
    shortLabel: 'Average',
    label: 'Average / Developing',
    helper: 'Consistent training with moderate muscle base.',
    lbmFactor: 0.78,
    proteinFactor: 2.0,
  },
  {
    id: 'muscular',
    shortLabel: 'Muscular',
    label: 'Muscular / Intermediate',
    helper: 'Noticeable muscle definition and solid strength.',
    lbmFactor: 0.83,
    proteinFactor: 2.1,
  },
  {
    id: 'advanced',
    shortLabel: 'Advanced',
    label: 'Very Muscular / Advanced',
    helper: 'High lean mass from years of structured training.',
    lbmFactor: 0.87,
    proteinFactor: 2.2,
  },
];

export interface ActivityLevelOption {
  id: ActivityLevel;
  label: string;
  helper: string;
  multiplier: number;
}

export const ACTIVITY_LEVEL_OPTIONS: ActivityLevelOption[] = [
  {
    id: 'light',
    label: 'Light',
    helper: '1-3 workouts/week, mostly desk work',
    multiplier: 1.375,
  },
  {
    id: 'moderate',
    label: 'Regular (Moderate)',
    helper: '3-5 workouts/week, daily movement',
    multiplier: 1.55,
  },
  {
    id: 'active',
    label: 'Active',
    helper: '5-6 hard sessions/week or active job',
    multiplier: 1.725,
  },
  {
    id: 'very_active',
    label: 'Very Active',
    helper: 'Daily intense training plus physical work',
    multiplier: 1.9,
  },
];

export interface TdeeGoalOption {
  id: TdeeGoal;
  label: string;
  deltaKcal: number;
  phaseType: NutritionPhaseType;
  defaultWeeks: number;
}

export const TDEE_GOAL_OPTIONS: TdeeGoalOption[] = [
  {
    id: 'maintenance',
    label: 'Maintenance',
    deltaKcal: 0,
    phaseType: 'maintenance',
    defaultWeeks: 6,
  },
  {
    id: 'lean_bulk',
    label: 'Lean Bulk',
    deltaKcal: 200,
    phaseType: 'lean_bulk',
    defaultWeeks: 12,
  },
  {
    id: 'recomp',
    label: 'Recomp',
    deltaKcal: -75,
    phaseType: 'recomp',
    defaultWeeks: 10,
  },
  {
    id: 'cut',
    label: 'Cut',
    deltaKcal: -350,
    phaseType: 'cut',
    defaultWeeks: 8,
  },
  {
    id: 'mini_cut',
    label: 'Mini Cut',
    deltaKcal: -500,
    phaseType: 'mini_cut',
    defaultWeeks: 4,
  },
];

export interface TdeeInput {
  weightKg: number;
  heightCm?: number;
  ageYears?: number;
  sex?: BiologicalSex;
  muscleMassLevel?: MuscleMassLevel;
  activityLevel?: ActivityLevel;
  goal?: TdeeGoal;
}

export interface TdeeResult {
  weightKg: number;
  heightCm: number;
  ageYears: number;
  sex: BiologicalSex;
  lbmKg: number;
  rmrKcal: number;
  tdeeKcal: number;
  kcal: number;
  kj: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fibre_g: number;
  muscleMassLevel: MuscleMassLevel;
  activityLevel: ActivityLevel;
  goal: TdeeGoal;
}

export function normalizeWeightToKg(weight: number, unit: 'kg' | 'lbs'): number {
  const safe = Number.isFinite(weight) && weight > 0 ? weight : 75;
  return unit === 'lbs' ? lbsToKg(safe) : safe;
}

export function feetInchesToCm(feet: number, inches: number): number {
  const safeFeet = Number.isFinite(feet) ? Math.max(0, feet) : 0;
  const safeInches = Number.isFinite(inches) ? Math.max(0, inches) : 0;
  const totalInches = safeFeet * 12 + safeInches;
  if (totalInches <= 0) return DEFAULT_HEIGHT_CM;
  return totalInches * 2.54;
}

export function calculateTdeeMacros(input: TdeeInput): TdeeResult {
  const weightKg = Math.max(30, Math.min(300, Number(input.weightKg) || 75));
  const heightCm = Math.max(
    120,
    Math.min(250, Number(input.heightCm) || DEFAULT_HEIGHT_CM)
  );
  const ageYears = Math.max(
    13,
    Math.min(100, Math.round(Number(input.ageYears) || DEFAULT_AGE_YEARS))
  );
  const sex: BiologicalSex = input.sex === 'female' ? 'female' : DEFAULT_SEX;
  const muscleMassLevel = input.muscleMassLevel ?? DEFAULT_MUSCLE_MASS_LEVEL;
  const activityLevel = input.activityLevel ?? DEFAULT_ACTIVITY_LEVEL;
  const goal = input.goal ?? DEFAULT_TDEE_GOAL;

  const muscleOpt =
    MUSCLE_MASS_OPTIONS.find((m) => m.id === muscleMassLevel) ??
    MUSCLE_MASS_OPTIONS[1];
  const activityOpt =
    ACTIVITY_LEVEL_OPTIONS.find((a) => a.id === activityLevel) ??
    ACTIVITY_LEVEL_OPTIONS[1];
  const goalOpt =
    TDEE_GOAL_OPTIONS.find((g) => g.id === goal) ?? TDEE_GOAL_OPTIONS[0];

  const rawLbm = weightKg * muscleOpt.lbmFactor;
  // Mifflin-St Jeor equation for resting/basal metabolic rate
  const sexOffset = sex === 'female' ? -161 : 5;
  const rawBmr = 10 * weightKg + 6.25 * heightCm - 5 * ageYears + sexOffset;
  const rmrKcal = Math.round(rawBmr);
  const tdeeKcal = Math.round(rawBmr * activityOpt.multiplier);
  const kcal = Math.max(1200, Math.round(tdeeKcal + goalOpt.deltaKcal));
  const kj = Math.round(kcal * KCAL_TO_KJ);

  const protein_g = Math.round(weightKg * muscleOpt.proteinFactor);
  const fatFactor = goal === 'cut' || goal === 'mini_cut' ? 0.65 : 0.75;
  const fat_g = Math.max(50, Math.round(weightKg * fatFactor));
  const carbs_g = Math.max(50, Math.round((kcal - protein_g * 4 - fat_g * 9) / 4));
  const fibre_g = Math.round((kcal / 1000) * 14);

  return {
    weightKg: Math.round(weightKg * 10) / 10,
    heightCm: Math.round(heightCm * 10) / 10,
    ageYears,
    sex,
    lbmKg: Math.round(rawLbm * 10) / 10,
    rmrKcal,
    tdeeKcal,
    kcal,
    kj,
    protein_g,
    carbs_g,
    fat_g,
    fibre_g,
    muscleMassLevel: muscleOpt.id,
    activityLevel: activityOpt.id,
    goal: goalOpt.id,
  };
}

export function needsInitialMacroSetup(
  preferences: Pick<
    UserPreferences,
    | 'daily_energy_target_kcal'
    | 'daily_protein_target_g'
    | 'daily_carbs_target_g'
    | 'daily_fat_target_g'
    | 'macro_schedule'
  >
): boolean {
  const profiles = preferences.macro_schedule?.profiles ?? [];
  if (profiles.length > 0) return false;
  return (
    Math.round(Number(preferences.daily_energy_target_kcal) || 0) === 2400 &&
    Math.round(Number(preferences.daily_protein_target_g) || 0) === 180 &&
    Math.round(Number(preferences.daily_carbs_target_g) || 0) === 250 &&
    Math.round(Number(preferences.daily_fat_target_g) || 0) === 70
  );
}
