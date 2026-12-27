-- Opt-in friend diet copying and Home widget logged-meal sharing (all OFF by default)

alter table public.friend_settings
  add column if not exists show_diet boolean not null default false,
  add column if not exists share_food_logs boolean not null default false,
  add column if not exists view_friend_food_logs boolean not null default false;

-- Allow 1-tap silent reactions on friend logged meals in addition to PRs, workouts, and challenges
alter table public.friend_reactions
  drop constraint if exists friend_reactions_target_type_check;

alter table public.friend_reactions
  add constraint friend_reactions_target_type_check
  check (target_type in ('pr_event', 'workout_log', 'challenge', 'nutrition_log'));
