-- Allow 'friend_pr_beat' in push_delivery_logs

alter table public.push_delivery_logs
  drop constraint if exists push_delivery_logs_notification_type_check;

alter table public.push_delivery_logs
  add constraint push_delivery_logs_notification_type_check
  check (
    notification_type in (
      'meal_reminder',
      'split_reminder',
      'rest_timer',
      'cardio_timer',
      'eod_nudge',
      'protein_checkin',
      'phase_review',
      'hydration',
      'friend_pr_beat',
      'test'
    )
  );
