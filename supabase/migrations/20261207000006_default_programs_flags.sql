-- Track whether user explicitly dismissed default splits or default nutrition
alter table public.user_preferences
  add column if not exists default_splits_dismissed boolean not null default false,
  add column if not exists default_nutrition_dismissed boolean not null default false;
