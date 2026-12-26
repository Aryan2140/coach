-- Friends, privacy settings, PR rivalry events, silent reactions, and weekly challenges

-- 1. Friendships (directed request with symmetric pair uniqueness)
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  addressee_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'blocked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friendships_no_self check (requester_id <> addressee_id)
);

create unique index if not exists friendships_pair_unique_idx
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create index if not exists friendships_requester_status_idx
  on public.friendships (requester_id, status);

create index if not exists friendships_addressee_status_idx
  on public.friendships (addressee_id, status);

alter table public.friendships enable row level security;

drop policy if exists "friendships_select_participant" on public.friendships;
create policy "friendships_select_participant" on public.friendships
  for select to authenticated
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

drop policy if exists "friendships_insert_requester" on public.friendships;
create policy "friendships_insert_requester" on public.friendships
  for insert to authenticated
  with check (auth.uid() = requester_id and status = 'pending');

drop policy if exists "friendships_update_participant" on public.friendships;
create policy "friendships_update_participant" on public.friendships
  for update to authenticated
  using (auth.uid() = requester_id or auth.uid() = addressee_id)
  with check (auth.uid() = requester_id or auth.uid() = addressee_id);

drop policy if exists "friendships_delete_participant" on public.friendships;
create policy "friendships_delete_participant" on public.friendships
  for delete to authenticated
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

-- 2. Per-user friend privacy & competitive feature settings
create table if not exists public.friend_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  allow_friend_requests boolean not null default true,
  show_prs boolean not null default true,
  show_cardio boolean not null default true,
  show_bodyweight boolean not null default false,
  show_workout_completions boolean not null default true,
  home_friends_widget_enabled boolean not null default true,
  workout_pr_pills_enabled boolean not null default true,
  pr_beat_alerts_enabled boolean not null default true,
  allow_reactions boolean not null default true,
  default_comparison_mode text not null default 'e1rm'
    check (default_comparison_mode in ('e1rm', 'progress_12w', 'strength_ratio')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.friend_settings enable row level security;

drop policy if exists "friend_settings_select_own" on public.friend_settings;
create policy "friend_settings_select_own" on public.friend_settings
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "friend_settings_insert_own" on public.friend_settings;
create policy "friend_settings_insert_own" on public.friend_settings
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "friend_settings_update_own" on public.friend_settings;
create policy "friend_settings_update_own" on public.friend_settings
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "friend_settings_delete_own" on public.friend_settings;
create policy "friend_settings_delete_own" on public.friend_settings
  for delete to authenticated
  using (auth.uid() = user_id);

-- 3. PR rivalry events (supports 2-day Workout PR chase & PR-beat back-and-forth)
create table if not exists public.friend_pr_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise_id uuid references public.exercises(id) on delete set null,
  exercise_name text not null,
  exercise_key text not null,
  weight_kg numeric(6,2) not null check (weight_kg > 0),
  reps integer not null check (reps > 0 and reps <= 200),
  e1rm_kg numeric(7,2) not null check (e1rm_kg > 0),
  beats_user_id uuid references auth.users(id) on delete set null,
  beats_event_id uuid references public.friend_pr_events(id) on delete set null,
  previous_e1rm_kg numeric(7,2),
  created_at timestamptz not null default now()
);

create index if not exists friend_pr_events_user_created_idx
  on public.friend_pr_events (user_id, created_at desc);

create index if not exists friend_pr_events_exercise_created_idx
  on public.friend_pr_events (exercise_key, created_at desc);

create index if not exists friend_pr_events_beats_user_idx
  on public.friend_pr_events (beats_user_id, created_at desc);

alter table public.friend_pr_events enable row level security;

drop policy if exists "friend_pr_events_select_own" on public.friend_pr_events;
create policy "friend_pr_events_select_own" on public.friend_pr_events
  for select to authenticated
  using (auth.uid() = user_id or auth.uid() = beats_user_id);

drop policy if exists "friend_pr_events_insert_own" on public.friend_pr_events;
create policy "friend_pr_events_insert_own" on public.friend_pr_events
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "friend_pr_events_delete_own" on public.friend_pr_events;
create policy "friend_pr_events_delete_own" on public.friend_pr_events
  for delete to authenticated
  using (auth.uid() = user_id);

-- 4. Silent 1-tap reactions (fire / muscle / bolt)
create table if not exists public.friend_reactions (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  target_type text not null check (target_type in ('pr_event', 'workout_log', 'challenge')),
  target_id text not null,
  emoji text not null check (emoji in ('fire', 'muscle', 'bolt')),
  created_at timestamptz not null default now()
);

create unique index if not exists friend_reactions_unique_sender_target_idx
  on public.friend_reactions (sender_id, target_type, target_id);

create index if not exists friend_reactions_target_idx
  on public.friend_reactions (target_type, target_id);

alter table public.friend_reactions enable row level security;

drop policy if exists "friend_reactions_select_involved" on public.friend_reactions;
create policy "friend_reactions_select_involved" on public.friend_reactions
  for select to authenticated
  using (auth.uid() = sender_id or auth.uid() = recipient_id);

drop policy if exists "friend_reactions_insert_sender" on public.friend_reactions;
create policy "friend_reactions_insert_sender" on public.friend_reactions
  for insert to authenticated
  with check (auth.uid() = sender_id);

drop policy if exists "friend_reactions_update_sender" on public.friend_reactions;
create policy "friend_reactions_update_sender" on public.friend_reactions
  for update to authenticated
  using (auth.uid() = sender_id)
  with check (auth.uid() = sender_id);

drop policy if exists "friend_reactions_delete_sender" on public.friend_reactions;
create policy "friend_reactions_delete_sender" on public.friend_reactions
  for delete to authenticated
  using (auth.uid() = sender_id);

-- 5. Opt-in weekly head-to-head challenges (auto-scoped by Monday week_start_iso)
create table if not exists public.friend_challenges (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users(id) on delete cascade,
  opponent_id uuid not null references auth.users(id) on delete cascade,
  metric text not null check (metric in ('sessions', 'cardio_minutes', 'prs')),
  week_start_iso text not null,
  status text not null default 'active' check (status in ('active', 'declined')),
  created_at timestamptz not null default now(),
  constraint friend_challenges_no_self check (creator_id <> opponent_id)
);

create unique index if not exists friend_challenges_unique_week_idx
  on public.friend_challenges (
    least(creator_id, opponent_id),
    greatest(creator_id, opponent_id),
    metric,
    week_start_iso
  );

create index if not exists friend_challenges_week_idx
  on public.friend_challenges (week_start_iso, status);

alter table public.friend_challenges enable row level security;

drop policy if exists "friend_challenges_select_participant" on public.friend_challenges;
create policy "friend_challenges_select_participant" on public.friend_challenges
  for select to authenticated
  using (auth.uid() = creator_id or auth.uid() = opponent_id);

drop policy if exists "friend_challenges_insert_creator" on public.friend_challenges;
create policy "friend_challenges_insert_creator" on public.friend_challenges
  for insert to authenticated
  with check (auth.uid() = creator_id);

drop policy if exists "friend_challenges_update_participant" on public.friend_challenges;
create policy "friend_challenges_update_participant" on public.friend_challenges
  for update to authenticated
  using (auth.uid() = creator_id or auth.uid() = opponent_id)
  with check (auth.uid() = creator_id or auth.uid() = opponent_id);

drop policy if exists "friend_challenges_delete_participant" on public.friend_challenges;
create policy "friend_challenges_delete_participant" on public.friend_challenges
  for delete to authenticated
  using (auth.uid() = creator_id or auth.uid() = opponent_id);

-- Also allow 'friend_pr_beat' in push_delivery_logs if there is a check constraint (safe no-op if text)
revoke all on public.friendships, public.friend_settings, public.friend_pr_events, public.friend_reactions, public.friend_challenges from anon;
