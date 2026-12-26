import type { ProgressionModelStyle, SplitProgressionPlan, WeightMode } from "../../types/database";

export interface LoggedSetInput {
  setLogId?: string;
  setNumber: number;
  weightKg: number;
  weightMode?: WeightMode;
  plateLevel?: number | null;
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
  weightMode?: WeightMode;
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

export interface AlignedSetSlot {
  setNumber: number;
  weightKg: number;
  reps: number;
  isEstimated: boolean;
}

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


export interface DailyPriorityGoal {
  headline: string;
  focusExerciseId: string | null;
  focusExerciseName: string | null;
  category: 'close_to_jump' | 'stalled' | 'progression' | 'baseline' | 'rest';
  targetedExerciseNames?: string[];
  waveSummary?: string | null;
}


export interface CoachAdvicePart {
  text: string;
  bold?: boolean;
}

/**
 * Generates a compact single-line coaching target rendered directly beneath
 * the exercise title in WorkoutView for the active set index.
 */
