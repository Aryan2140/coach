-- Bodyweight tracking logs + 'deload' nutrition phase type

create table if not exists public.bodyweight_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  logged_date date not null,
  weight_kg numeric(5, 2) not null check (weight_kg >= 20 and weight_kg <= 400),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, logged_date)
);

create index if not exists bodyweight_logs_user_date_idx
  on public.bodyweight_logs (user_id, logged_date desc);

alter table public.bodyweight_logs enable row level security;

drop policy if exists "bodyweight_logs_select_own" on public.bodyweight_logs;
create policy "bodyweight_logs_select_own"
  on public.bodyweight_logs for select
  using (auth.uid() = user_id);

drop policy if exists "bodyweight_logs_insert_own" on public.bodyweight_logs;
create policy "bodyweight_logs_insert_own"
  on public.bodyweight_logs for insert
  with check (auth.uid() = user_id);

drop policy if exists "bodyweight_logs_update_own" on public.bodyweight_logs;
create policy "bodyweight_logs_update_own"
  on public.bodyweight_logs for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "bodyweight_logs_delete_own" on public.bodyweight_logs;
create policy "bodyweight_logs_delete_own"
  on public.bodyweight_logs for delete
  using (auth.uid() = user_id);

-- Extend nutrition_phases.phase_type to support 'deload'
alter table public.nutrition_phases
  drop constraint if exists nutrition_phases_phase_type_check;

alter table public.nutrition_phases
  add constraint nutrition_phases_phase_type_check
  check (
    phase_type in (
      'lean_bulk',
      'recomp',
      'cut',
      'mini_cut',
      'maintenance',
      'maintenance_ramp',
      'deload',
      'custom'
    )
  );
