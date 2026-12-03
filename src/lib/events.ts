import type { NutritionLog, SetLog, Split, SplitExercise, WorkoutLog } from '@/types/database';

export type AppDataEventDetail =
  | {
      scope: 'nutrition';
      nutritionLog?: NutritionLog;
      updatedNutritionLog?: NutritionLog;
      deletedNutritionLogId?: string;
    }
  | {
      scope: 'workout';
      workoutLog?: WorkoutLog;
      setLog?: SetLog;
    }
  | {
      scope: 'splits';
      split?: Split;
      splitExercises?: SplitExercise[];
    }
  | {
      scope: 'all';
    };

const EVENT_NAME = 'kinetic:data-updated';

export function emitAppDataUpdated(detail: AppDataEventDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<AppDataEventDetail>(EVENT_NAME, { detail }));
}

export function subscribeAppDataUpdated(
  handler: (detail: AppDataEventDetail) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (evt: Event) => {
    const custom = evt as CustomEvent<AppDataEventDetail>;
    if (custom?.detail) {
      handler(custom.detail);
    }
  };
  window.addEventListener(EVENT_NAME, listener);
  return () => window.removeEventListener(EVENT_NAME, listener);
}
