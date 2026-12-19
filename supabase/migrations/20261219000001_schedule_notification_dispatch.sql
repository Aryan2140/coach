-- Schedule recurring Web Push notification dispatch via Supabase pg_cron + pg_net.
-- Vercel Hobby limits vercel.json crons to once daily, so Supabase pg_cron runs
-- every 5 minutes and invokes POST /api/notifications/dispatch with the Bearer CRON_SECRET
-- stored securely in Supabase Vault (`coach_dispatch_url` and `coach_cron_secret`).

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.trigger_notification_dispatch()
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  dispatch_url text;
  cron_secret text;
  request_id bigint;
BEGIN
  SELECT decrypted_secret
    INTO dispatch_url
    FROM vault.decrypted_secrets
   WHERE name = 'coach_dispatch_url'
   LIMIT 1;

  SELECT decrypted_secret
    INTO cron_secret
    FROM vault.decrypted_secrets
   WHERE name = 'coach_cron_secret'
   LIMIT 1;

  IF dispatch_url IS NULL OR btrim(dispatch_url) = ''
     OR cron_secret IS NULL OR btrim(cron_secret) = '' THEN
    RETURN NULL;
  END IF;

  SELECT net.http_post(
    url := dispatch_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || cron_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 25000
  ) INTO request_id;

  RETURN request_id;
END;
$$;

REVOKE ALL ON FUNCTION public.trigger_notification_dispatch() FROM PUBLIC;

DO $$
DECLARE
  existing_job_id bigint;
BEGIN
  SELECT jobid
    INTO existing_job_id
    FROM cron.job
   WHERE jobname = 'coach-notification-dispatch'
   LIMIT 1;

  IF existing_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(existing_job_id);
  END IF;

  PERFORM cron.schedule(
    'coach-notification-dispatch',
    '*/5 * * * *',
    $job$SELECT public.trigger_notification_dispatch();$job$
  );
END;
$$;
