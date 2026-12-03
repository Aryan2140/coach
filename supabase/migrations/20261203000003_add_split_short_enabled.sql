alter table public.splits
  add column if not exists short_enabled boolean not null default false;
