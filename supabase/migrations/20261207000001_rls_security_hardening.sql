-- Security Hardening Migration:
-- 1. Enforce RLS across every user table
-- 2. Revoke anon table access (including global exercises catalog)
-- 3. Add missing DELETE policies on profiles and user_preferences
-- 4. Enforce parent foreign-key ownership inside child-table INSERT/UPDATE RLS policies

alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.exercises enable row level security;
alter table public.splits enable row level security;
alter table public.split_exercises enable row level security;
alter table public.workout_logs enable row level security;
alter table public.set_logs enable row level security;
alter table public.food_items enable row level security;
alter table public.meals enable row level security;
alter table public.meal_ingredients enable row level security;
alter table public.meal_schedules enable row level security;
alter table public.nutrition_logs enable row level security;

revoke all on all tables in schema public from anon;

drop policy if exists "exercises_select_public_and_own" on public.exercises;
create policy "exercises_select_public_and_own" on public.exercises
  for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own" on public.profiles
  for delete to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "user_preferences_delete_own" on public.user_preferences;
create policy "user_preferences_delete_own" on public.user_preferences
  for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "split_exercises_insert_own" on public.split_exercises;
create policy "split_exercises_insert_own" on public.split_exercises
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.splits s
      where s.id = split_id and s.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.exercises e
      where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid()))
    )
  );

drop policy if exists "split_exercises_update_own" on public.split_exercises;
create policy "split_exercises_update_own" on public.split_exercises
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.splits s
      where s.id = split_id and s.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.exercises e
      where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid()))
    )
  );

drop policy if exists "workout_logs_insert_own" on public.workout_logs;
create policy "workout_logs_insert_own" on public.workout_logs
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      split_id is null
      or exists (
        select 1 from public.splits s
        where s.id = split_id and s.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "workout_logs_update_own" on public.workout_logs;
create policy "workout_logs_update_own" on public.workout_logs
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (
      split_id is null
      or exists (
        select 1 from public.splits s
        where s.id = split_id and s.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "set_logs_insert_own" on public.set_logs;
create policy "set_logs_insert_own" on public.set_logs
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.workout_logs wl
      where wl.id = workout_log_id and wl.user_id = (select auth.uid())
    )
    and (
      split_exercise_id is null
      or exists (
        select 1 from public.split_exercises se
        where se.id = split_exercise_id and se.user_id = (select auth.uid())
      )
    )
    and exists (
      select 1 from public.exercises e
      where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid()))
    )
  );

drop policy if exists "set_logs_update_own" on public.set_logs;
create policy "set_logs_update_own" on public.set_logs
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.workout_logs wl
      where wl.id = workout_log_id and wl.user_id = (select auth.uid())
    )
    and (
      split_exercise_id is null
      or exists (
        select 1 from public.split_exercises se
        where se.id = split_exercise_id and se.user_id = (select auth.uid())
      )
    )
    and exists (
      select 1 from public.exercises e
      where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid()))
    )
  );

drop policy if exists "meal_ingredients_insert_own" on public.meal_ingredients;
create policy "meal_ingredients_insert_own" on public.meal_ingredients
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.meals m
      where m.id = meal_id and m.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.food_items f
      where f.id = food_item_id and f.user_id = (select auth.uid())
    )
  );

drop policy if exists "meal_ingredients_update_own" on public.meal_ingredients;
create policy "meal_ingredients_update_own" on public.meal_ingredients
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.meals m
      where m.id = meal_id and m.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.food_items f
      where f.id = food_item_id and f.user_id = (select auth.uid())
    )
  );

drop policy if exists "meal_schedules_insert_own" on public.meal_schedules;
create policy "meal_schedules_insert_own" on public.meal_schedules
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.meals m
      where m.id = meal_id and m.user_id = (select auth.uid())
    )
  );

drop policy if exists "meal_schedules_update_own" on public.meal_schedules;
create policy "meal_schedules_update_own" on public.meal_schedules
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.meals m
      where m.id = meal_id and m.user_id = (select auth.uid())
    )
  );

drop policy if exists "nutrition_logs_insert_own" on public.nutrition_logs;
create policy "nutrition_logs_insert_own" on public.nutrition_logs
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      meal_id is null
      or exists (
        select 1 from public.meals m
        where m.id = meal_id and m.user_id = (select auth.uid())
      )
    )
    and (
      food_item_id is null
      or exists (
        select 1 from public.food_items f
        where f.id = food_item_id and f.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "nutrition_logs_update_own" on public.nutrition_logs;
create policy "nutrition_logs_update_own" on public.nutrition_logs
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (
      meal_id is null
      or exists (
        select 1 from public.meals m
        where m.id = meal_id and m.user_id = (select auth.uid())
      )
    )
    and (
      food_item_id is null
      or exists (
        select 1 from public.food_items f
        where f.id = food_item_id and f.user_id = (select auth.uid())
      )
    )
  );
