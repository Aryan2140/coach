-- Expand user_preferences.theme check constraint for 5 new themes
alter table public.user_preferences
  drop constraint if exists user_preferences_theme_check;

alter table public.user_preferences
  add constraint user_preferences_theme_check
  check (theme in ('stone', 'carbon', 'iron', 'chalk', 'terminal', 'editorial', 'matcha', 'espresso', 'volt', 'sunrise', 'synth'));
