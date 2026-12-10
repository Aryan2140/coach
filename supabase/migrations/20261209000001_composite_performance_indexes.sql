-- Composite and partial indexes for high-volume user-scoped queries
-- Audited against prior migrations to avoid duplicating existing indexes
-- (e.g. workout_logs_user_id_started_idx, set_logs_user_id_logged_idx,
-- nutrition_logs_user_id_date_idx, idx_cardio_logs_user_logged_at,
-- idx_nutrition_phases_user_status).

-- Splits: active splits ordered by sort_order per user
CREATE INDEX IF NOT EXISTS idx_splits_user_active_sort
  ON public.splits (user_id, sort_order ASC)
  WHERE is_active = true;

-- Split exercises: ordered fetch per user and per split
CREATE INDEX IF NOT EXISTS idx_split_exercises_user_sort
  ON public.split_exercises (user_id, sort_order ASC);

CREATE INDEX IF NOT EXISTS idx_split_exercises_split_sort
  ON public.split_exercises (split_id, sort_order ASC);

-- Set logs: per-exercise progression history and per-workout set ordering
CREATE INDEX IF NOT EXISTS idx_set_logs_user_exercise_logged
  ON public.set_logs (user_id, exercise_id, logged_at DESC);

CREATE INDEX IF NOT EXISTS idx_set_logs_user_workout_set
  ON public.set_logs (user_id, workout_log_id, set_number ASC);

-- Nutrition logs: rolling window queries ordered by logged_at DESC
CREATE INDEX IF NOT EXISTS idx_nutrition_logs_user_date_logged_at
  ON public.nutrition_logs (user_id, logged_date DESC, logged_at DESC);

-- Food items: active ingredients ordered alphabetically per user
CREATE INDEX IF NOT EXISTS idx_food_items_user_active_name
  ON public.food_items (user_id, name ASC)
  WHERE is_archived = false;

-- Meals: active meals ordered by created_at per user
CREATE INDEX IF NOT EXISTS idx_meals_user_active_created
  ON public.meals (user_id, created_at ASC)
  WHERE is_archived = false;

-- Meal ingredients: ordered per user, per meal, and food_item cleanup lookups
CREATE INDEX IF NOT EXISTS idx_meal_ingredients_user_sort
  ON public.meal_ingredients (user_id, sort_order ASC);

CREATE INDEX IF NOT EXISTS idx_meal_ingredients_user_meal
  ON public.meal_ingredients (user_id, meal_id, sort_order ASC);

CREATE INDEX IF NOT EXISTS idx_meal_ingredients_user_food
  ON public.meal_ingredients (user_id, food_item_id);

-- Meal schedules: user + meal replacement/cleanup lookups
CREATE INDEX IF NOT EXISTS idx_meal_schedules_user_meal
  ON public.meal_schedules (user_id, meal_id);

-- Exercises: full catalogue sorted by primary_muscle, name
CREATE INDEX IF NOT EXISTS idx_exercises_muscle_name
  ON public.exercises (primary_muscle ASC, name ASC);
