-- READ ONLY. Capture before approved release, and during a recurrence if possible.
-- Contains no raw SQL text, credentials, recipients or message contents.
SELECT now() AS checked_at, pg_postmaster_start_time() AS started_at,
  pg_size_pretty(pg_database_size(current_database())) AS database_size;

SELECT name, setting, unit, source FROM pg_settings
WHERE name IN ('statement_timeout','lock_timeout','idle_in_transaction_session_timeout',
  'max_connections','superuser_reserved_connections','cron.max_running_jobs','cron.use_background_workers')
ORDER BY name;

SELECT jobid,jobname,schedule,active,md5(command) AS command_digest
FROM cron.job WHERE jobname IN (
  'youtube-editorial-hourly','youtube-editorial-drain','price-alert-hotpipe','vitale-newsletter',
  'vitale-classifieds-billing','vitale-podcast-release','vitale-podcast-instagram-schedule',
  'vitale-instagram-single-morning')
ORDER BY jobid;

SELECT pid,backend_type,state,wait_event_type,wait_event,
  CASE WHEN state='active' THEN now()-query_start END AS active_for,
  now()-xact_start AS transaction_age,pg_blocking_pids(pid) AS blocked_by,
  md5(query) AS query_fingerprint
FROM pg_stat_activity
WHERE datname=current_database() AND pid<>pg_backend_pid()
  AND (state IS DISTINCT FROM 'idle' OR cardinality(pg_blocking_pids(pid))>0)
ORDER BY xact_start NULLS LAST LIMIT 40;

SELECT locktype,mode,granted,count(*) AS locks
FROM pg_locks WHERE NOT granted GROUP BY 1,2,3;

SELECT j.jobname,r.status,r.start_time,r.end_time,
  extract(epoch FROM r.end_time-r.start_time) AS total_seconds,
  CASE WHEN r.return_message ILIKE '%startup timeout%' THEN 'startup_timeout'
    WHEN r.return_message ILIKE '%statement timeout%' THEN 'statement_timeout'
    WHEN r.return_message ILIKE '%lock timeout%' THEN 'lock_timeout'
    WHEN r.status='succeeded' THEN 'succeeded' ELSE 'other' END AS outcome
FROM cron.job_run_details r JOIN cron.job j USING(jobid)
WHERE r.start_time>=now()-interval '15 minutes'
ORDER BY r.start_time DESC LIMIT 100;

SELECT count(*) AS queued_requests FROM net.http_request_queue;
SELECT status_code,timed_out,count(*) AS responses FROM net._http_response
WHERE created>=now()-interval '15 minutes' GROUP BY 1,2;
