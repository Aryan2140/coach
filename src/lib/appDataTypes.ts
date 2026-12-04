import type { ExerciseSessionHistory } from '@/lib/progressionEngine';
import type {
  Exercise,
  FoodItem,
  Meal,
  MealIngredient,
  MealSchedule,
  NutritionLog,
  Split,
  SplitExercise,
} from '@/types/database';

export interface AppDataSnapshot {
  userId: string;
  splits: Split[];
  splitExercises: SplitExercise[];
  exercises: Exercise[];
  historyByExercise: Record<string, ExerciseSessionHistory[]>;
  foodItems: FoodItem[];
  meals: Meal[];
  mealIngredients: MealIngredient[];
  mealSchedules: MealSchedule[];
  nutritionLogs: NutritionLog[];
}
