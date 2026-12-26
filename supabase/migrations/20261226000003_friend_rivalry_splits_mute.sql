-- Add opt-in split sharing setting and per-user private friend mute/snooze table

alter table public.friend_settings
  add column if not exists show_splits boolean not null default true;

create table if not exists public.friend_mutes (
  user_id uuid not null references auth.users(id) on delete cascade,
  muted_user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, muted_user_id),
  constraint friend_mutes_no_self check (user_id <> muted_user_id)
);

create index if not exists friend_mutes_muted_user_idx
  on public.friend_mutes (muted_user_id);

alter table public.friend_mutes enable row level security;

drop policy if exists "friend_mutes_select_own" on public.friend_mutes;
create policy "friend_mutes_select_own" on public.friend_mutes
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "friend_mutes_insert_own" on public.friend_mutes;
create policy "friend_mutes_insert_own" on public.friend_mutes
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "friend_mutes_delete_own" on public.friend_mutes;
create policy "friend_mutes_delete_own" on public.friend_mutes
  for delete to authenticated
  using (auth.uid() = user_id);

revoke all on public.friend_mutes from anon;
