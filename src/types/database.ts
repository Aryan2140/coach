export type AccentColor =
  | 'cyan'
  | 'lime'
  | 'coral'
  | 'violet'
  | 'amber'
  | 'rose'
  | 'emerald'
  | 'sky'
  | 'indigo'
  | 'orange'
  | 'teal'
  | 'slate';

export type ThemeId =
  | 'stone'
  | 'carbon'
  | 'iron'
  | 'chalk'
  | 'terminal'
  | 'editorial'
  | 'matcha'
  | 'linen'
  | 'lavender'
  | 'honey'
  | 'espresso'
  | 'volt'
  | 'sunrise'
  | 'synth';

export type ColorMode = 'system' | 'light' | 'dark';

export type NutritionMode = 'overall_macros' | 'meal_plan';

export type RecurrenceType =
  | 'daily'
  | 'weekdays'
  | 'interval_days'
  | 'interval_weeks'
  | 'fortnightly'
  | 'unscheduled';

export type SessionType = 'regular' | 'short' | 'unscheduled';

export interface CustomNutrientDefinition {
  key: string;
  label: string;
  unit: string;
  target: number;
  color: AccentColor;
}

export interface MacroProfile {
  id: string;
  name: string;
  color: AccentColor;
  energy_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  custom_targets?: Record<string, number>;
}

export interface MacroScheduleConfig {
  profiles: MacroProfile[];
  weekday_profile_ids: Record<string, string>;
  date_profile_ids: Record<string, string>;
}

export interface Profile {
  id: string;
  username: string;
  display_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserPreferences {
  user_id: string;
  theme?: ThemeId;
  color_mode?: ColorMode;
  show_kg: boolean;
  show_lbs: boolean;
  primary_mass_unit: 'kg' | 'lbs';
  show_kcal: boolean;
  show_kj: boolean;
  primary_energy_unit: 'kcal' | 'kj';
  nutrition_mode: NutritionMode;
  daily_energy_target_kcal: number;
  daily_protein_target_g: number;
  daily_carbs_target_g: number;
  daily_fat_target_g: number;
  custom_nutrients: CustomNutrientDefinition[];
  macro_schedule?: MacroScheduleConfig;
  default_splits_dismissed?: boolean;
  default_nutrition_dismissed?: boolean;
  created_at: string;
  updated_at: string;
}

export interface JointMap {
  head: [number, number];
  shoulder: [number, number];
  hip: [number, number];
  knee: [number, number];
  ankle: [number, number];
  elbow: [number, number];
  wrist: [number, number];
}

export interface PostureFrame {
  joints: JointMap;
  bar?: [number, number, number, number];
  cable?: [number, number, number, number];
  sled?: [number, number, number, number];
}

export interface PostureFrames {
  bench?: [number, number, number, number][];
  rack?: [number, number, number, number][];
  floor?: [number, number, number, number][];
  start: PostureFrame;
  end: PostureFrame;
}

export interface Exercise {
  id: string;
  slug: string;
  name: string;
  primary_muscle: string;
  secondary_muscles: string[];
  equipment: string;
  movement_pattern: string;
  form_cue: string;
  posture_pattern: string;
  posture_frames: PostureFrames;
  is_custom: boolean;
  user_id: string | null;
  created_at: string;
}

export type CardioModality =
  | 'treadmill'
  | 'stairmaster'
  | 'bike'
  | 'rower'
  | 'elliptical'
  | 'outdoor';

export type ProgressionModelStyle =
  | 'double_progression'
  | 'dynamic_double'
  | 'top_set_backoff';

export interface SplitProgressionWave {
  waveIndex: number;
  exerciseIds: string[];
  focusNote: string;
}

export interface SplitExercisePlanMeta {
  exerciseId: string;
  priority: 'primary' | 'secondary' | 'accessory';
  fatigueCost: 'high' | 'moderate' | 'low';
  maxSetsToPushPerSession: number;
  progressionStyle: ProgressionModelStyle;
}

export interface SplitProgressionPlan {
  version: 1;
  source: 'gemini' | 'deterministic';
  planHash: string;
  generatedAt: string;
  strategySummary: string;
  initialTargetPercent: number;
  waves: SplitProgressionWave[];
  exerciseMeta: Record<string, SplitExercisePlanMeta>;
}

export interface Split {
  id: string;
  user_id: string;
  name: string;
  accent_color: AccentColor;
  recurrence_type: RecurrenceType;
  weekdays: number[];
  interval_value: number;
  anchor_date: string;
  short_enabled: boolean;
  is_active: boolean;
  sort_order: number;
  cardio_enabled?: boolean;
  cardio_modality?: CardioModality;
  cardio_duration_minutes?: number;
  cardio_incline?: number | null;
  cardio_speed?: number | null;
  cardio_resistance?: number | null;
  cardio_include_in_short?: boolean;
  cardio_notes?: string | null;
  progression_plan?: SplitProgressionPlan | null;
  progression_plan_hash?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CardioLog {
  id: string;
  user_id: string;
  split_id: string | null;
  modality: CardioModality;
  duration_seconds: number;
  incline_percent: number | null;
  speed_kmh: number | null;
  distance_km: number | null;
  resistance_level: number | null;
  estimated_kcal: number;
  notes: string | null;
  logged_at: string;
}

export interface SplitExercise {
  id: string;
  user_id: string;
  split_id: string;
  exercise_id: string;
  sort_order: number;
  target_sets: number;
  short_target_sets: number | null;
  include_in_short: boolean;
  rep_min: number;
  rep_max: number;
  weight_step_kg: number;
  rest_seconds: number;
  is_active: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface WorkoutLog {
  id: string;
  user_id: string;
  split_id: string | null;
  title: string;
  session_type: SessionType;
  started_at: string;
  completed_at: string | null;
  duration_seconds: number | null;
  notes: string | null;
  created_at: string;
}

export interface SetLog {
  id: string;
  user_id: string;
  workout_log_id: string;
  exercise_id: string;
  split_exercise_id: string | null;
  set_number: number;
  weight_kg: number;
  reps: number;
  rir: number | null;
  is_estimated: boolean;
  is_warmup: boolean;
  logged_at: string;
}

export interface FoodItem {
  id: string;
  user_id: string;
  name: string;
  brand: string | null;
  serving_size: number;
  serving_unit: string;
  energy_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  micros: Record<string, number>;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface Meal {
  id: string;
  user_id: string;
  name: string;
  meal_slot: 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'pre_workout' | 'post_workout' | 'meal';
  macro_profile_id?: string | null;
  notes: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface MealIngredient {
  id: string;
  user_id: string;
  meal_id: string;
  food_item_id: string;
  quantity: number;
  sort_order: number;
  created_at: string;
}

export interface MealSchedule {
  id: string;
  user_id: string;
  meal_id: string;
  recurrence_type: 'daily' | 'weekdays' | 'interval_days';
  weekdays: number[];
  interval_value: number;
  anchor_date: string;
  scheduled_time: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MacroTotals {
  energy_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  micros: Record<string, number>;
}

export interface NutritionLog {
  id: string;
  user_id: string;
  logged_date: string;
  logged_at: string;
  entry_type: 'macro_log' | 'meal_log' | 'food_item_log';
  meal_id: string | null;
  food_item_id: string | null;
  label: string;
  servings: number;
  energy_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  micros: Record<string, number>;
  is_estimated: boolean;
  notes: string | null;
  created_at: string;
}

export type NutritionPhaseType =
  | 'lean_bulk'
  | 'recomp'
  | 'cut'
  | 'mini_cut'
  | 'maintenance'
  | 'maintenance_ramp'
  | 'custom';

export type NutritionPhaseStatus = 'active' | 'paused' | 'completed';

export interface QueuedNextPhase {
  name: string;
  phase_type: NutritionPhaseType;
  duration_weeks: number;
  target_kcal: number;
  target_protein_g: number;
  target_carbs_g: number;
  target_fat_g: number;
}

export interface NutritionPhase {
  id: string;
  user_id: string;
  name: string;
  phase_type: NutritionPhaseType;
  start_date: string;
  duration_weeks: number;
  end_date: string;
  status: NutritionPhaseStatus;
  paused_at: string | null;
  target_kcal: number;
  target_protein_g: number;
  target_carbs_g: number;
  target_fat_g: number;
  ramp_step_kcal: number | null;
  ramp_target_kcal: number | null;
  queued_next_phase: QueuedNextPhase | null;
  is_template?: boolean;
  created_at: string;
}

