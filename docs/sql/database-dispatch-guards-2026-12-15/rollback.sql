-- STAGED ONLY. Apply through the official migration tool after explicit authorization.
-- Restores/preserves job identity, schedule, active flag and the exact dispatch call.
BEGIN;
SET LOCAL statement_timeout = '10s';
SET LOCAL lock_timeout = '2s';
LOCK TABLE cron.job IN SHARE ROW EXCLUSIVE MODE;
DO $guard$
DECLARE
  expected record;
  actual cron.job;
  guarded text;
BEGIN
  FOR expected IN SELECT * FROM (VALUES
    ('youtube-editorial-hourly', $cmd$select public.dispatch_youtube_editorial_tick('youtube-hourly');$cmd$),
    ('youtube-editorial-drain', $cmd$select public.dispatch_youtube_editorial_tick('youtube-drain');$cmd$),
    ('price-alert-hotpipe', $cmd$select public.dispatch_price_alert_hotpipe();$cmd$),
    ('vitale-newsletter', $cmd$SELECT public.newsletter_dispatch();$cmd$),
    ('vitale-classifieds-billing', $cmd$SELECT public.member_billing_dispatch();$cmd$),
    ('vitale-podcast-release', $cmd$SELECT public.dispatch_podcast_tick();$cmd$),
    ('vitale-podcast-instagram-schedule', $cmd$SELECT public.dispatch_podcast_instagram_schedule();$cmd$),
    ('vitale-instagram-single-morning', $cmd$SELECT public.dispatch_instagram_single_tick();$cmd$)
  ) AS calls(jobname, original_command)
  LOOP
    SELECT * INTO STRICT actual FROM cron.job WHERE jobname = expected.jobname;
    guarded := 'BEGIN; SET LOCAL statement_timeout = ''10s''; SET LOCAL lock_timeout = ''2s''; '
      || expected.original_command || ' COMMIT;';
    IF actual.command NOT IN (expected.original_command, guarded) THEN
      RAISE EXCEPTION 'cron_command_drift: %', expected.jobname;
    END IF;
    IF actual.command = guarded THEN
      PERFORM cron.alter_job(actual.jobid, command := expected.original_command);
    END IF;
  END LOOP;
END
$guard$;
COMMIT;
