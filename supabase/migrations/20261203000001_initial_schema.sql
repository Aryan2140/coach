-- V2 Gym & Nutrition Companion: Core Relational Schema + RLS + Grants

-- 1. Trigger helper for updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 2. Profiles (1:1 with auth.users)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format check (
    char_length(username) between 3 and 32
    and username ~ '^[a-z0-9_.-]+$'
  )
);

alter table public.profiles enable row level security;

create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 3. User Preferences (Global Unit Engine + Nutrition Mode + Custom Nutrients)
create table public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  show_kg boolean not null default true,
  show_lbs boolean not null default false,
  primary_mass_unit text not null default 'kg' check (primary_mass_unit in ('kg', 'lbs')),
  show_kcal boolean not null default true,
  show_kj boolean not null default false,
  primary_energy_unit text not null default 'kcal' check (primary_energy_unit in ('kcal', 'kj')),
  nutrition_mode text not null default 'overall_macros' check (nutrition_mode in ('overall_macros', 'meal_plan')),
  daily_energy_target_kcal numeric(8,2) not null default 2400 check (daily_energy_target_kcal >= 0),
  daily_protein_target_g numeric(7,2) not null default 180 check (daily_protein_target_g >= 0),
  daily_carbs_target_g numeric(7,2) not null default 250 check (daily_carbs_target_g >= 0),
  daily_fat_target_g numeric(7,2) not null default 70 check (daily_fat_target_g >= 0),
  custom_nutrients jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_preferences_mass_visible check (show_kg or show_lbs),
  constraint user_preferences_energy_visible check (show_kcal or show_kj)
);

alter table public.user_preferences enable row level security;

create policy "user_preferences_select_own" on public.user_preferences
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "user_preferences_insert_own" on public.user_preferences
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "user_preferences_update_own" on public.user_preferences
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create trigger user_preferences_set_updated_at
  before update on public.user_preferences
  for each row execute function public.set_updated_at();

-- Auto-create profile & user_preferences on new auth.users row
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  raw_username text;
  clean_username text;
begin
  raw_username := coalesce(
    new.raw_user_meta_data ->> 'username',
    split_part(coalesce(new.email, new.id::text), '@', 1)
  );
  clean_username := lower(regexp_replace(raw_username, '[^a-zA-Z0-9_.-]', '', 'g'));
  if char_length(clean_username) < 3 then
    clean_username := 'athlete_' || substr(replace(new.id::text, '-', ''), 1, 8);
  end if;
  clean_username := substr(clean_username, 1, 32);

  insert into public.profiles (id, username, display_name)
  values (new.id, clean_username, coalesce(new.raw_user_meta_data ->> 'display_name', clean_username))
  on conflict (id) do nothing;

  insert into public.user_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4. Exercises (Global seeded library + optional user custom exercises)
create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  primary_muscle text not null,
  secondary_muscles text[] not null default '{}',
  equipment text not null,
  movement_pattern text not null,
  form_cue text not null,
  posture_pattern text not null,
  posture_frames jsonb not null default '{}'::jsonb,
  is_custom boolean not null default false,
  user_id uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint exercises_custom_owner check (
    (is_custom = false and user_id is null)
    or (is_custom = true and user_id is not null)
  )
);

create index exercises_primary_muscle_idx on public.exercises (primary_muscle);
create index exercises_equipment_idx on public.exercises (equipment);
create index exercises_user_id_idx on public.exercises (user_id) where user_id is not null;

alter table public.exercises enable row level security;

create policy "exercises_select_public_and_own" on public.exercises
  for select to anon, authenticated
  using (user_id is null or user_id = (select auth.uid()));

create policy "exercises_insert_own" on public.exercises
  for insert to authenticated
  with check (is_custom = true and user_id = (select auth.uid()));

create policy "exercises_update_own" on public.exercises
  for update to authenticated
  using (is_custom = true and user_id = (select auth.uid()))
  with check (is_custom = true and user_id = (select auth.uid()));

create policy "exercises_delete_own" on public.exercises
  for delete to authenticated
  using (is_custom = true and user_id = (select auth.uid()));

-- 5. Splits & Split Exercises
create table public.splits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  accent_color text not null default 'cyan' check (accent_color in ('cyan', 'lime', 'coral', 'violet')),
  recurrence_type text not null default 'weekdays' check (recurrence_type in ('daily', 'weekdays', 'interval_days', 'interval_weeks', 'fortnightly')),
  weekdays smallint[] not null default '{}',
  interval_value integer not null default 1 check (interval_value >= 1),
  anchor_date date not null default current_date,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index splits_user_id_idx on public.splits (user_id);

alter table public.splits enable row level security;

create policy "splits_select_own" on public.splits
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "splits_insert_own" on public.splits
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "splits_update_own" on public.splits
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "splits_delete_own" on public.splits
  for delete to authenticated using ((select auth.uid()) = user_id);

create trigger splits_set_updated_at
  before update on public.splits
  for each row execute function public.set_updated_at();

create table public.split_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  split_id uuid not null references public.splits(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete restrict,
  sort_order integer not null default 0,
  target_sets integer not null default 3 check (target_sets >= 1 and target_sets <= 20),
  short_target_sets integer check (short_target_sets is null or (short_target_sets >= 0 and short_target_sets <= 20)),
  include_in_short boolean not null default true,
  rep_min integer not null default 8 check (rep_min >= 1),
  rep_max integer not null default 12 check (rep_max >= rep_min),
  weight_step_kg numeric(6,3) not null default 2.5 check (weight_step_kg > 0),
  rest_seconds integer not null default 120 check (rest_seconds >= 0),
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index split_exercises_user_id_idx on public.split_exercises (user_id);
create index split_exercises_split_id_idx on public.split_exercises (split_id);
create index split_exercises_exercise_id_idx on public.split_exercises (exercise_id);

alter table public.split_exercises enable row level security;

create policy "split_exercises_select_own" on public.split_exercises
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "split_exercises_insert_own" on public.split_exercises
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "split_exercises_update_own" on public.split_exercises
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "split_exercises_delete_own" on public.split_exercises
  for delete to authenticated using ((select auth.uid()) = user_id);

create trigger split_exercises_set_updated_at
  before update on public.split_exercises
  for each row execute function public.set_updated_at();

-- 6. Workout Logs & Set Logs
create table public.workout_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  split_id uuid references public.splits(id) on delete set null,
  title text not null,
  session_type text not null default 'regular' check (session_type in ('regular', 'short', 'unscheduled')),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  notes text,
  created_at timestamptz not null default now()
);

create index workout_logs_user_id_started_idx on public.workout_logs (user_id, started_at desc);
create index workout_logs_split_id_idx on public.workout_logs (split_id) where split_id is not null;

alter table public.workout_logs enable row level security;

create policy "workout_logs_select_own" on public.workout_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "workout_logs_insert_own" on public.workout_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "workout_logs_update_own" on public.workout_logs
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "workout_logs_delete_own" on public.workout_logs
  for delete to authenticated using ((select auth.uid()) = user_id);

create table public.set_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workout_log_id uuid not null references public.workout_logs(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete restrict,
  split_exercise_id uuid references public.split_exercises(id) on delete set null,
  set_number integer not null check (set_number >= 1),
  weight_kg numeric(7,3) not null default 0 check (weight_kg >= 0),
  reps integer not null default 0 check (reps >= 0),
  rir numeric(3,1) check (rir is null or (rir >= 0 and rir <= 10)),
  is_estimated boolean not null default false,
  is_warmup boolean not null default false,
  logged_at timestamptz not null default now()
);

create index set_logs_user_id_logged_idx on public.set_logs (user_id, logged_at desc);
create index set_logs_workout_log_id_idx on public.set_logs (workout_log_id);
create index set_logs_exercise_id_idx on public.set_logs (exercise_id);
create index set_logs_split_exercise_id_idx on public.set_logs (split_exercise_id) where split_exercise_id is not null;

alter table public.set_logs enable row level security;

create policy "set_logs_select_own" on public.set_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "set_logs_insert_own" on public.set_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "set_logs_update_own" on public.set_logs
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "set_logs_delete_own" on public.set_logs
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 7. Nutrition: Food Items, Meals, Meal Ingredients, Meal Schedules, Nutrition Logs
create table public.food_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  brand text,
  serving_size numeric(8,2) not null default 100 check (serving_size > 0),
  serving_unit text not null default 'g',
  energy_kcal numeric(8,2) not null default 0 check (energy_kcal >= 0),
  protein_g numeric(7,2) not null default 0 check (protein_g >= 0),
  carbs_g numeric(7,2) not null default 0 check (carbs_g >= 0),
  fat_g numeric(7,2) not null default 0 check (fat_g >= 0),
  micros jsonb not null default '{}'::jsonb,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index food_items_user_id_idx on public.food_items (user_id);

alter table public.food_items enable row level security;

create policy "food_items_select_own" on public.food_items
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "food_items_insert_own" on public.food_items
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "food_items_update_own" on public.food_items
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "food_items_delete_own" on public.food_items
  for delete to authenticated using ((select auth.uid()) = user_id);

create trigger food_items_set_updated_at
  before update on public.food_items
  for each row execute function public.set_updated_at();

create table public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  meal_slot text not null default 'meal' check (meal_slot in ('breakfast', 'lunch', 'dinner', 'snack', 'pre_workout', 'post_workout', 'meal')),
  notes text,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index meals_user_id_idx on public.meals (user_id);

alter table public.meals enable row level security;

create policy "meals_select_own" on public.meals
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "meals_insert_own" on public.meals
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "meals_update_own" on public.meals
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "meals_delete_own" on public.meals
  for delete to authenticated using ((select auth.uid()) = user_id);

create trigger meals_set_updated_at
  before update on public.meals
  for each row execute function public.set_updated_at();

create table public.meal_ingredients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  meal_id uuid not null references public.meals(id) on delete cascade,
  food_item_id uuid not null references public.food_items(id) on delete restrict,
  quantity numeric(8,3) not null default 1 check (quantity > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index meal_ingredients_user_id_idx on public.meal_ingredients (user_id);
create index meal_ingredients_meal_id_idx on public.meal_ingredients (meal_id);
create index meal_ingredients_food_item_id_idx on public.meal_ingredients (food_item_id);

alter table public.meal_ingredients enable row level security;

create policy "meal_ingredients_select_own" on public.meal_ingredients
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "meal_ingredients_insert_own" on public.meal_ingredients
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "meal_ingredients_update_own" on public.meal_ingredients
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "meal_ingredients_delete_own" on public.meal_ingredients
  for delete to authenticated using ((select auth.uid()) = user_id);

create table public.meal_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  meal_id uuid not null references public.meals(id) on delete cascade,
  recurrence_type text not null default 'daily' check (recurrence_type in ('daily', 'weekdays', 'interval_days')),
  weekdays smallint[] not null default '{}',
  interval_value integer not null default 1 check (interval_value >= 1),
  anchor_date date not null default current_date,
  scheduled_time time,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index meal_schedules_user_id_idx on public.meal_schedules (user_id);
create index meal_schedules_meal_id_idx on public.meal_schedules (meal_id);

alter table public.meal_schedules enable row level security;

create policy "meal_schedules_select_own" on public.meal_schedules
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "meal_schedules_insert_own" on public.meal_schedules
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "meal_schedules_update_own" on public.meal_schedules
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "meal_schedules_delete_own" on public.meal_schedules
  for delete to authenticated using ((select auth.uid()) = user_id);

create trigger meal_schedules_set_updated_at
  before update on public.meal_schedules
  for each row execute function public.set_updated_at();

create table public.nutrition_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  logged_date date not null default current_date,
  logged_at timestamptz not null default now(),
  entry_type text not null default 'macro_log' check (entry_type in ('macro_log', 'meal_log', 'food_item_log')),
  meal_id uuid references public.meals(id) on delete set null,
  food_item_id uuid references public.food_items(id) on delete set null,
  label text not null,
  servings numeric(7,3) not null default 1 check (servings > 0),
  energy_kcal numeric(8,2) not null default 0 check (energy_kcal >= 0),
  protein_g numeric(7,2) not null default 0 check (protein_g >= 0),
  carbs_g numeric(7,2) not null default 0 check (carbs_g >= 0),
  fat_g numeric(7,2) not null default 0 check (fat_g >= 0),
  micros jsonb not null default '{}'::jsonb,
  is_estimated boolean not null default false,
  notes text,
  created_at timestamptz not null default now()
);

create index nutrition_logs_user_id_date_idx on public.nutrition_logs (user_id, logged_date desc);
create index nutrition_logs_meal_id_idx on public.nutrition_logs (meal_id) where meal_id is not null;
create index nutrition_logs_food_item_id_idx on public.nutrition_logs (food_item_id) where food_item_id is not null;

alter table public.nutrition_logs enable row level security;

create policy "nutrition_logs_select_own" on public.nutrition_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "nutrition_logs_insert_own" on public.nutrition_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "nutrition_logs_update_own" on public.nutrition_logs
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "nutrition_logs_delete_own" on public.nutrition_logs
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 8. Explicit Data API Role Grants (Supabase 2026 default-revoke compliant)
grant usage on schema public to anon, authenticated, service_role;

grant select on table public.exercises to anon;
grant select, insert, update, delete on table
  public.profiles,
  public.user_preferences,
  public.exercises,
  public.splits,
  public.split_exercises,
  public.workout_logs,
  public.set_logs,
  public.food_items,
  public.meals,
  public.meal_ingredients,
  public.meal_schedules,
  public.nutrition_logs
to authenticated;

grant all on table
  public.profiles,
  public.user_preferences,
  public.exercises,
  public.splits,
  public.split_exercises,
  public.workout_logs,
  public.set_logs,
  public.food_items,
  public.meals,
  public.meal_ingredients,
  public.meal_schedules,
  public.nutrition_logs
to service_role;
