alter table public.user_preferences
  add column if not exists macro_schedule jsonb not null default '{"profiles":[],"weekday_profile_ids":{},"date_profile_ids":{}}'::jsonb;
