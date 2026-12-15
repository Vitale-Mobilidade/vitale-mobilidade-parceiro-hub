#!/usr/bin/env python3
"""Exercise only staged cron configuration in a disposable PostgreSQL 17 cluster.
No TCP, production credentials, pg_cron scheduler, pg_net or external HTTP.
"""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
SQL = ROOT / "docs/sql/database-dispatch-guards-2026-12-15"
PREFIX = "BEGIN; SET LOCAL statement_timeout = '10s'; SET LOCAL lock_timeout = '2s'; "
SUFFIX = " COMMIT;"
jobs = json.loads((SQL / "baseline.json").read_text())["jobs"]
env = dict(os.environ)
for key in list(env):
    if key.startswith("PG"):
        env.pop(key)
pg_bin = Path(subprocess.check_output(["pg_config", "--bindir"], text=True).strip())
temp = Path(tempfile.mkdtemp(prefix="vitale-dispatch-guards-"))
(temp / "socket").mkdir()
psql = [str(pg_bin / "psql"), "-X", "-h", str(temp / "socket"), "-p", "55447",
        "-U", "dispatch_fixture_owner", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-Atq"]
checks = []

def run(sql, ok=True):
    result = subprocess.run(psql + ["-c", sql], env=env, text=True, capture_output=True)
    if ok and result.returncode:
        raise AssertionError(result.stderr)
    if not ok:
        assert result.returncode, "Expected a rejected operation"
    return result

def apply(name, ok=True):
    result = subprocess.run(psql + ["-U", "dispatch_fixture_operator", "-f", str(SQL / name)], env=env, text=True, capture_output=True)
    if ok and result.returncode:
        raise AssertionError(result.stderr)
    if not ok:
        assert result.returncode, "Expected atomic preflight rejection"
    return result

def quote(value):
    return "'" + value.replace("'", "''") + "'"

def snapshot():
    return json.loads(run("SELECT jsonb_agg(to_jsonb(j) ORDER BY jobid) FROM cron.job j;").stdout)

try:
    subprocess.run([str(pg_bin / "initdb"), "-D", str(temp / "data"), "-U", "dispatch_fixture_owner",
                    "-A", "trust", "--no-locale", "-E", "UTF8"], env=env, check=True, capture_output=True)
    subprocess.run([str(pg_bin / "pg_ctl"), "-D", str(temp / "data"), "-l", str(temp / "postgres.log"),
                    "-o", "-F -k " + str(temp / "socket") + " -h '' -p 55447", "-w", "start"],
                   env=env, check=True, capture_output=True)
    run("""
      CREATE SCHEMA cron;
      CREATE TABLE cron.job(jobid bigint PRIMARY KEY,jobname text UNIQUE,schedule text,active boolean,command text);
      CREATE ROLE dispatch_fixture_operator LOGIN;
      GRANT USAGE ON SCHEMA cron TO dispatch_fixture_operator;
      GRANT SELECT ON cron.job TO dispatch_fixture_operator;
      CREATE FUNCTION cron.alter_job(job_id bigint, command text DEFAULT NULL) RETURNS void
      LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
      BEGIN
        IF current_setting('application_name')='fixture-concurrent' AND job_id=13 THEN
          PERFORM pg_sleep(2);
        END IF;
        UPDATE cron.job SET command=alter_job.command WHERE jobid=job_id;
      END $$;
      REVOKE ALL ON FUNCTION cron.alter_job(bigint,text) FROM PUBLIC;
      GRANT EXECUTE ON FUNCTION cron.alter_job(bigint,text) TO dispatch_fixture_operator;
      CREATE SCHEMA fixture;
      CREATE TABLE fixture.effects(kind text,statement_limit text,lock_limit text);
      CREATE FUNCTION fixture.dispatch(kind text) RETURNS bigint LANGUAGE plpgsql AS $$
      BEGIN
        INSERT INTO fixture.effects VALUES(kind,current_setting('statement_timeout'),current_setting('lock_timeout'));
        IF current_setting('fixture.mode',true)='slow' THEN PERFORM pg_sleep(11); END IF;
        RETURN 1;
      END $$;
      CREATE FUNCTION public.dispatch_youtube_editorial_tick(text) RETURNS bigint LANGUAGE sql AS $$ SELECT fixture.dispatch($1) $$;
    """)
    for name in ["dispatch_price_alert_hotpipe", "newsletter_dispatch", "member_billing_dispatch",
                 "dispatch_podcast_tick", "dispatch_podcast_instagram_schedule", "dispatch_instagram_single_tick"]:
        run("CREATE FUNCTION public." + name + "() RETURNS bigint LANGUAGE sql AS $$ SELECT fixture.dispatch(" + quote(name) + ") $$;")
    for i, job in enumerate(jobs):
        # Deliberately disabled one target to prove flags are never re-enabled.
        run("INSERT INTO cron.job VALUES(" + str(job["jobid"]) + "," + quote(job["jobname"]) + "," +
            quote(job["schedule"]) + "," + ("false" if i == 0 else "true") + "," + quote(job["command"]) + ");")
    run("INSERT INTO cron.job VALUES(99,'unrelated-disabled-job','2 * * * *',false,'SELECT 99;');")
    baseline = snapshot()
    denied = subprocess.run(psql + ["-U", "dispatch_fixture_operator", "-c",
                            "BEGIN; LOCK TABLE cron.job IN SHARE ROW EXCLUSIVE MODE; COMMIT;"],
                            env=env,text=True,capture_output=True)
    assert denied.returncode and "permission denied" in denied.stderr
    checks.append("managed permissions reproduced: SELECT only on cron.job, writes only through allowed API fixture")
    # The current managed migrator reads its journal before executing SQL.
    # That wrapper must fail closed rather than silently weaken isolation.
    staged = (SQL / "forward.sql").read_text().replace("BEGIN;\n", "", 1)
    staged = staged.rsplit("\nCOMMIT;", 1)[0]
    denied = subprocess.run(psql + ["-U", "dispatch_fixture_operator", "-c",
                            "BEGIN; SELECT 1; " + staged],
                            env=env,text=True,capture_output=True)
    assert denied.returncode and "must be called before any query" in denied.stderr
    assert snapshot() == baseline
    checks.append("current managed migrator wrapper reproduced: prior query rejects isolation; no job changes")
    apply("forward.sql")
    guarded = snapshot()
    for before, after in zip(baseline, guarded):
        assert {k:v for k,v in before.items() if k != "command"} == {k:v for k,v in after.items() if k != "command"}
        assert after["command"] == (PREFIX + before["command"] + SUFFIX if before["jobid"] != 99 else before["command"])
    assert run("SELECT count(*) FROM fixture.effects;").stdout.strip() == "0"
    checks.append("configuration only; schedules, IDs, flags and unrelated job preserved")
    apply("forward.sql")
    assert snapshot() == guarded
    checks.append("forward idempotent")
    # Execute only a fake dispatcher in a local simple-query message, as pg_cron does.
    command = next(j["command"] for j in guarded if j["jobname"] == "price-alert-hotpipe")
    run(command)
    assert run("SELECT statement_limit||','||lock_limit FROM fixture.effects;").stdout.strip() == "10s,2s"
    checks.append("healthy dispatch commits once with session-local 10s/2s settings")
    count = run("SELECT count(*) FROM fixture.effects;").stdout.strip()
    started = time.monotonic()
    failed = run("SET fixture.mode='slow'; " + command, ok=False)
    elapsed = time.monotonic() - started
    assert "statement timeout" in failed.stderr and 9 <= elapsed < 13
    assert run("SELECT count(*) FROM fixture.effects;").stdout.strip() == count
    checks.append("real statement timeout: %.3fs; earlier enqueue rolled back" % elapsed)
    holder = subprocess.Popen(psql + ["-c", "BEGIN; LOCK TABLE fixture.effects IN ACCESS EXCLUSIVE MODE; SELECT pg_sleep(15); COMMIT;"],
                              env=env, text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    try:
        for _ in range(50):
            acquired = run("SELECT count(*) FROM pg_locks WHERE relation='fixture.effects'::regclass AND mode='AccessExclusiveLock' AND granted;").stdout.strip()
            if acquired == "1":
                break
            time.sleep(0.05)
        else:
            raise AssertionError("Local lock holder not ready")
        started = time.monotonic()
        failed = run(command, ok=False)
        elapsed = time.monotonic() - started
        assert "lock timeout" in failed.stderr and 1.5 <= elapsed < 5
        checks.append("real lock timeout: %.3fs" % elapsed)
    finally:
        run("SELECT pg_cancel_backend(pid) FROM pg_stat_activity WHERE pid <> pg_backend_pid() AND query LIKE 'BEGIN; LOCK TABLE fixture.effects%';")
        holder.communicate(timeout=5)
    assert run("SELECT count(*) FROM fixture.effects;").stdout.strip() == count
    apply("rollback.sql")
    assert snapshot() == baseline
    apply("rollback.sql")
    assert snapshot() == baseline
    checks.append("exact rollback and idempotent rollback")
    # Competing editor commits after our read of the last row and before its
    # API update. SERIALIZABLE must reject and roll back all earlier edits.
    contender = subprocess.Popen(psql + ["-U", "dispatch_fixture_operator", "-c",
                       "SET application_name='fixture-concurrent';", "-f", str(SQL / "forward.sql")],
                       env=env,text=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
    for _ in range(60):
        waiting = run("SELECT count(*) FROM pg_stat_activity WHERE application_name='fixture-concurrent' AND wait_event='PgSleep';").stdout.strip()
        if waiting == "1":
            break
        time.sleep(0.05)
    else:
        contender.terminate()
        contender.communicate(timeout=5)
        raise AssertionError("Concurrent fixture did not reach final API call")
    run("UPDATE cron.job SET command='SELECT 43;' WHERE jobid=13;")
    _, conflict = contender.communicate(timeout=5)
    assert contender.returncode and "could not serialize access" in conflict
    expected = [{**j, "command":"SELECT 43;"} if j["jobid"]==13 else j for j in baseline]
    assert snapshot() == expected
    run("UPDATE cron.job SET command=" + quote(jobs[-1]["command"]) + " WHERE jobid=13;")
    assert snapshot() == baseline
    checks.append("real concurrent writer preserved; stale SERIALIZABLE config update rejects atomically including earlier rows")
    # Late-loop drift must roll back changes already attempted for earlier jobs.
    last = jobs[-1]["jobid"]
    run("UPDATE cron.job SET command='SELECT 42;' WHERE jobid=" + str(last))
    drifted = snapshot()
    result = apply("forward.sql", ok=False)
    assert "cron_command_drift" in result.stderr and snapshot() == drifted
    checks.append("forward rejects late drift atomically")
    run("DELETE FROM cron.job WHERE jobid=" + str(last))
    missing = snapshot()
    apply("forward.sql", ok=False)
    assert snapshot() == missing
    checks.append("forward rejects missing job atomically")
    job = jobs[-1]
    run("INSERT INTO cron.job VALUES(" + str(last) + "," + quote(job["jobname"]) + "," +
        quote(job["schedule"]) + ",true," + quote(job["command"]) + ");")
    apply("forward.sql")
    run("UPDATE cron.job SET command='SELECT 42;' WHERE jobid=" + str(last))
    drifted = snapshot()
    result = apply("rollback.sql", ok=False)
    assert "cron_command_drift" in result.stderr and snapshot() == drifted
    checks.append("rollback rejects concurrent drift atomically")
    print(json.dumps({"postgres":subprocess.check_output([str(pg_bin / "postgres"), "--version"],text=True).strip(),
                      "passed":checks,"external_calls":0},ensure_ascii=False,indent=2))
finally:
    subprocess.run([str(pg_bin / "pg_ctl"), "-D", str(temp / "data"), "-m", "immediate", "stop"],
                   env=env, capture_output=True)
    shutil.rmtree(temp)
