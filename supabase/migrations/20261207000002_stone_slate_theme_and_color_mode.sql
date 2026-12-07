-- Add Stone & Slate default theme and Light/Dark/System color mode preference

alter table public.user_preferences
  drop constraint if exists user_preferences_theme_check;

alter table public.user_preferences
  add constraint user_preferences_theme_check
  check (theme in ('stone', 'carbon', 'iron', 'chalk', 'terminal', 'editorial'));

alter table public.user_preferences
  alter column theme set default 'stone';

alter table public.user_preferences
  add column if not exists color_mode text not null default 'system'
  check (color_mode in ('system', 'light', 'dark'));
