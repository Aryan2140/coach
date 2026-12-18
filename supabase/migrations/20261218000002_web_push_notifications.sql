-- Web Push notifications schema: subscriptions, per-user preferences,
-- one-shot scheduled jobs (e.g. rest timers), and idempotent delivery logs.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  user_agent text,
  platform text not null default 'web'
    check (platform in ('ios_pwa', 'android', 'desktop', 'web')),
  device_label text,
  is_active boolean not null default true,
  last_success_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint push_subscriptions_user_endpoint_key unique (user_id, endpoint)
);

create index if not exists idx_push_subscriptions_user_active
  on public.push_subscriptions (user_id)
  where is_active = true;

create table if not exists public.notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  timezone text not null default 'UTC',
  quiet_hours_enabled boolean not null default false,
  quiet_hours_start text not null default '22:00',
  quiet_hours_end text not null default '07:00',

  -- 1. Meal reminders (reads meal_schedules.scheduled_time)
  meal_reminders_enabled boolean not null default false,
  meal_reminder_offset_minutes integer not null default 0
    check (meal_reminder_offset_minutes between -60 and 60),
  meal_skip_if_logged boolean not null default true,
  muted_meal_ids uuid[] not null default '{}',

  -- 2. Daily workout split reminder
  split_reminder_enabled boolean not null default false,
  split_reminder_time text not null default '08:00',
  split_include_rest_days boolean not null default true,

  -- 3. Rest timer complete alert
  rest_timer_enabled boolean not null default false,
  rest_timer_respect_quiet_hours boolean not null default false,

  -- 4. End-of-day logging nudge (conditional)
  eod_nudge_enabled boolean not null default false,
  eod_nudge_time text not null default '20:30',
  eod_nudge_min_kcal_percent integer not null default 70
    check (eod_nudge_min_kcal_percent between 10 and 100),

  -- 5. Protein target check-in (conditional)
  protein_checkin_enabled boolean not null default false,
  protein_checkin_time text not null default '18:00',
  protein_checkin_min_percent integer not null default 65
    check (protein_checkin_min_percent between 10 and 100),

  -- 6. Active phase review (only when a nutrition phase is active)
  phase_review_enabled boolean not null default false,
  phase_review_cadence text not null default 'weekly'
    check (phase_review_cadence in ('weekly', 'biweekly')),
  phase_review_weekday integer not null default 0
    check (phase_review_weekday between 0 and 6),
  phase_review_time text not null default '09:30',

  -- 7. Hydration nudges
  hydration_enabled boolean not null default false,
  hydration_interval_minutes integer not null default 120
    check (hydration_interval_minutes between 30 and 480),
  hydration_window_start text not null default '08:00',
  hydration_window_end text not null default '20:00',
  hydration_daily_target_ml integer
    check (hydration_daily_target_ml is null or (hydration_daily_target_ml between 500 and 10000)),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_notification_preferences_enabled
  on public.notification_preferences (user_id)
  where enabled = true;

create table if not exists public.scheduled_push_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_type text not null
    check (job_type in ('rest_timer')),
  dedupe_key text not null,
  fire_at timestamptz not null,
  payload jsonb not null,
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'cancelled', 'failed')),
  sent_at timestamptz,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint scheduled_push_jobs_user_dedupe_key unique (user_id, dedupe_key)
);

create index if not exists idx_scheduled_push_jobs_pending_fire_at
  on public.scheduled_push_jobs (fire_at)
  where status = 'pending';

create index if not exists idx_scheduled_push_jobs_user_pending
  on public.scheduled_push_jobs (user_id, job_type)
  where status = 'pending';

create table if not exists public.push_delivery_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  notification_type text not null
    check (notification_type in (
      'meal_reminder',
      'split_reminder',
      'rest_timer',
      'eod_nudge',
      'protein_checkin',
      'phase_review',
      'hydration',
      'test'
    )),
  event_key text not null,
  delivered_count integer not null default 0,
  failed_count integer not null default 0,
  created_at timestamptz not null default now(),
  constraint push_delivery_logs_user_event_key unique (user_id, event_key)
);

create index if not exists idx_push_delivery_logs_created_at
  on public.push_delivery_logs (created_at desc);

-- Row Level Security
alter table public.push_subscriptions enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.scheduled_push_jobs enable row level security;
alter table public.push_delivery_logs enable row level security;

drop policy if exists "Users manage own push subscriptions" on public.push_subscriptions;
create policy "Users manage own push subscriptions"
  on public.push_subscriptions
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage own notification preferences" on public.notification_preferences;
create policy "Users manage own notification preferences"
  on public.notification_preferences
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage own scheduled push jobs" on public.scheduled_push_jobs;
create policy "Users manage own scheduled push jobs"
  on public.scheduled_push_jobs
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users read own push delivery logs" on public.push_delivery_logs;
create policy "Users read own push delivery logs"
  on public.push_delivery_logs
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users insert own push delivery logs" on public.push_delivery_logs;
create policy "Users insert own push delivery logs"
  on public.push_delivery_logs
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);
