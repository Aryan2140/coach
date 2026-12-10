import type { FoodItem, Meal, Split } from '../types/database';

export const DEFAULT_SPLIT_NAME_LIST = [
  'sharms',
  'legs',
  'shoulders/chest/back',
  'anterior',
  'posterior',
  'push',
  'pull',
] as const;

export const DEFAULT_FOOD_NAME_LIST = [
  'bread',
  'chicken breast (raw)',
  'chilli tuna',
  'hard boiled eggs',
  'honey (breakfast)',
  'honey (pre-workout)',
  'lite milk',
  'mission low gi wrap',
  'olive oil',
  'peanut oil',
  'rice cakes',
  'weet-bix',
  'white rice (cooked)',
] as const;

export const DEFAULT_MEAL_NAME_LIST = [
  'breakfast',
  'tuna wrap',
  'rice cakes',
  'dinner',
  'eggs and chicken',
  'rice',
] as const;

const DEFAULT_SPLIT_NAME_SET = new Set<string>(DEFAULT_SPLIT_NAME_LIST);
const DEFAULT_FOOD_NAME_SET = new Set<string>(DEFAULT_FOOD_NAME_LIST);
const DEFAULT_MEAL_NAME_SET = new Set<string>(DEFAULT_MEAL_NAME_LIST);

export function hasAnyDefaultSplits(splits: Pick<Split, 'name'>[]): boolean {
  return splits.some((s) => DEFAULT_SPLIT_NAME_SET.has(s.name.trim().toLowerCase()));
}

export function hasAnyDefaultNutrition(
  foodItems: Pick<FoodItem, 'name'>[],
  meals: Pick<Meal, 'name'>[]
): boolean {
  return (
    meals.some((m) => DEFAULT_MEAL_NAME_SET.has(m.name.trim().toLowerCase())) ||
    foodItems.some((f) => DEFAULT_FOOD_NAME_SET.has(f.name.trim().toLowerCase()))
  );
}
