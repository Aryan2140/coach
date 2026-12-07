import { kgToLbs } from './units';
import type { Exercise, Split, SplitExercise } from '../types/database';

export interface ExerciseGoalAccent {
  bg: string;
  fg: string;
  border: string;
}

const GOAL_ACCENT_SLOTS: ExerciseGoalAccent[] = [
  { bg: 'var(--goal-0-bg)', fg: 'var(--goal-0-fg)', border: 'var(--goal-0-border)' },
  { bg: 'var(--goal-1-bg)', fg: 'var(--goal-1-fg)', border: 'var(--goal-1-border)' },
  { bg: 'var(--goal-2-bg)', fg: 'var(--goal-2-fg)', border: 'var(--goal-2-border)' },
  { bg: 'var(--goal-3-bg)', fg: 'var(--goal-3-fg)', border: 'var(--goal-3-border)' },
  { bg: 'var(--goal-4-bg)', fg: 'var(--goal-4-fg)', border: 'var(--goal-4-border)' },
];

export function getExerciseGoalAccent(index: number): ExerciseGoalAccent {
  const safeIdx = Number.isFinite(index) ? Math.trunc(index) : 0;
  const wrapped = ((safeIdx % GOAL_ACCENT_SLOTS.length) + GOAL_ACCENT_SLOTS.length) % GOAL_ACCENT_SLOTS.length;
  return GOAL_ACCENT_SLOTS[wrapped];
}

export function getTargetSetsForSplitExercise(
  se: Pick<SplitExercise, 'target_sets' | 'short_target_sets'>,
  sessionMode: 'regular' | 'short',
  shortEnabled = false
): number {
  if (sessionMode === 'short' && shortEnabled) {
    return se.short_target_sets ?? Math.max(1, se.target_sets - 1);
  }
  return se.target_sets;
}

export function getActiveSplitQueue(
  split: Pick<Split, 'id' | 'short_enabled'> | null,
  splitExercises: SplitExercise[],
  sessionMode: 'regular' | 'short'
): SplitExercise[] {
  if (!split) return [];
  return splitExercises
    .filter((se) => se.split_id === split.id && se.is_active)
    .sort((a, b) => a.sort_order - b.sort_order)
    .filter((se) => (sessionMode === 'short' && split.short_enabled ? se.include_in_short : true));
}

export function filterExercises(
  exercises: Exercise[],
  query: string,
  limit = 60
): Exercise[] {
  const q = query.trim().toLowerCase();
  if (!q) return exercises.slice(0, limit);
  return exercises
    .filter(
      (ex) =>
        ex.name.toLowerCase().includes(q) ||
        ex.primary_muscle.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q)
    )
    .slice(0, limit);
}

export function displayWeightStep(
  weightStepKg: number,
  primaryMassUnit: 'kg' | 'lbs'
): number {
  if (primaryMassUnit === 'lbs') {
    return Number(kgToLbs(weightStepKg).toFixed(1));
  }
  return Number(weightStepKg.toFixed(2));
}
