-- Weight Structure: Exact Weight (kg/lbs) vs Plate Number (1, 2, 3...)
-- Stores global default + per-exercise overrides in user_preferences,
-- and tags every set_log with its weight_mode + plate_level so mass history
-- and plate-level history never overwrite or corrupt each other.

alter table public.user_preferences
  add column if not exists weight_mode text not null default 'mass'
    check (weight_mode in ('mass', 'plate')),
  add column if not exists exercise_weight_modes jsonb not null default '{}'::jsonb;

alter table public.set_logs
  add column if not exists weight_mode text not null default 'mass'
    check (weight_mode in ('mass', 'plate')),
  add column if not exists plate_level numeric(6,1);

create index if not exists idx_set_logs_user_exercise_mode
  on public.set_logs (user_id, exercise_id, weight_mode, logged_at desc);
