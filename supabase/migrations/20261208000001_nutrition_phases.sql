-- Nutrition phases table for customisable diet blocks, durations, and weekly maintenance ramps
create table if not exists public.nutrition_phases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  phase_type text not null check (
    phase_type in (
      'lean_bulk',
      'recomp',
      'cut',
      'mini_cut',
      'maintenance',
      'maintenance_ramp',
      'custom'
    )
  ),
  start_date date not null,
  duration_weeks integer not null check (duration_weeks >= 1 and duration_weeks <= 52),
  end_date date not null,
  status text not null default 'active' check (status in ('active', 'paused', 'completed')),
  paused_at timestamptz,
  target_kcal integer not null check (target_kcal >= 800 and target_kcal <= 10000),
  target_protein_g integer not null check (target_protein_g >= 0 and target_protein_g <= 1000),
  target_carbs_g integer not null check (target_carbs_g >= 0 and target_carbs_g <= 2000),
  target_fat_g integer not null check (target_fat_g >= 0 and target_fat_g <= 500),
  ramp_step_kcal integer,
  ramp_target_kcal integer,
  queued_next_phase jsonb,
  is_template boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_nutrition_phases_user_status
  on public.nutrition_phases (user_id, status, created_at desc);

alter table public.nutrition_phases enable row level security;

drop policy if exists "nutrition_phases_select_own" on public.nutrition_phases;
create policy "nutrition_phases_select_own"
  on public.nutrition_phases for select
  using (auth.uid() = user_id);

drop policy if exists "nutrition_phases_insert_own" on public.nutrition_phases;
create policy "nutrition_phases_insert_own"
  on public.nutrition_phases for insert
  with check (auth.uid() = user_id);

drop policy if exists "nutrition_phases_update_own" on public.nutrition_phases;
create policy "nutrition_phases_update_own"
  on public.nutrition_phases for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "nutrition_phases_delete_own" on public.nutrition_phases;
create policy "nutrition_phases_delete_own"
  on public.nutrition_phases for delete
  using (auth.uid() = user_id);
