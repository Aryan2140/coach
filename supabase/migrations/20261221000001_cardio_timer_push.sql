-- Allow 'cardio_timer' in scheduled_push_jobs and push_delivery_logs

alter table public.scheduled_push_jobs
  drop constraint if exists scheduled_push_jobs_job_type_check;

alter table public.scheduled_push_jobs
  add constraint scheduled_push_jobs_job_type_check
  check (job_type in ('rest_timer', 'cardio_timer'));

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
      'test'
    )
  );
