-- Per-user daily Gemini API rate limiting (30 calls / UTC day)
create table if not exists public.gemini_daily_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  usage_date date not null default (now() at time zone 'utc')::date,
  request_count integer not null default 0 check (request_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, usage_date)
);

alter table public.gemini_daily_usage enable row level security;

drop policy if exists "Users can view their own Gemini usage" on public.gemini_daily_usage;
create policy "Users can view their own Gemini usage"
  on public.gemini_daily_usage
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Atomic quota check-and-increment function so concurrent requests cannot exceed p_limit.
create or replace function public.consume_gemini_daily_quota(p_limit integer default 30)
returns table (
  allowed boolean,
  current_count integer,
  remaining integer,
  reset_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_today date := (now() at time zone 'utc')::date;
  v_limit integer := greatest(1, coalesce(p_limit, 30));
  v_count integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  insert into public.gemini_daily_usage (user_id, usage_date, request_count, updated_at)
  values (v_user_id, v_today, 1, now())
  on conflict (user_id, usage_date) do update
    set request_count = public.gemini_daily_usage.request_count + 1,
        updated_at = now()
    where public.gemini_daily_usage.request_count < v_limit
  returning public.gemini_daily_usage.request_count into v_count;

  if v_count is null then
    select u.request_count
      into v_count
      from public.gemini_daily_usage u
     where u.user_id = v_user_id
       and u.usage_date = v_today;

    return query
    select
      false,
      coalesce(v_count, v_limit),
      0,
      ((v_today + 1)::timestamp at time zone 'utc');
    return;
  end if;

  return query
  select
    true,
    v_count,
    greatest(0, v_limit - v_count),
    ((v_today + 1)::timestamp at time zone 'utc');
end;
$$;

revoke all on function public.consume_gemini_daily_quota(integer) from public;
grant execute on function public.consume_gemini_daily_quota(integer) to authenticated;
