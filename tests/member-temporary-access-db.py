"""Synthetic, isolated PostgreSQL contract/concurrency test; never contacts production."""
import concurrent.futures
import getpass
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile

repo = Path(__file__).resolve().parents[1]
pg = Path(os.environ.get('PG_BIN', '/opt/homebrew/opt/postgresql@17/bin'))
env = {k:v for k,v in os.environ.items() if not k.startswith('PG')}
with tempfile.TemporaryDirectory(prefix='vitale-temporary-access-test-') as directory:
 root=Path(directory); data=root/'data'
 subprocess.run([str(pg/'initdb'),'-D',str(data),'-A','trust','--no-locale','--encoding=UTF8'],env=env,check=True,stdout=subprocess.DEVNULL)
 with (data/'postgresql.conf').open('a') as c:c.write(f"\nlisten_addresses=''\nunix_socket_directories='{root}'\nport=55439\n")
 subprocess.run([str(pg/'pg_ctl'),'-D',str(data),'-l',str(root/'postgres.log'),'-w','start'],env=env,check=True,stdout=subprocess.DEVNULL)
 command=[str(pg/'psql'),'-X','-q','-t','-A','-h',str(root),'-p','55439','-U',getpass.getuser(),'-d','postgres','-v','ON_ERROR_STOP=1']
 def sql(text,ok=True):
  r=subprocess.run(command,input=text,text=True,capture_output=True,env=env)
  if ok and r.returncode:raise AssertionError(r.stderr)
  return r
 def expect_error(query,code):
  r=sql(query,False);assert r.returncode and code in r.stderr,(query,r.stdout,r.stderr)
 actor='00000000-0000-4000-8000-000000000001'; target='00000000-0000-4000-8000-000000000002'; normal='00000000-0000-4000-8000-000000000003'
 req='00000000-0000-4000-8000-000000000004'; attempt='00000000-0000-4000-8000-000000000005'; session='00000000-0000-4000-8000-000000000006'
 def call(action,payload=None,who=target):
  return f"SELECT public.member_temporary_access_manage('{action}','{who}','{json.dumps(payload or {})}'::jsonb);"
 try:
  sql("""
CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,invited_at timestamptz,last_sign_in_at timestamptz,is_anonymous boolean DEFAULT false,encrypted_password text,recovery_token text,recovery_sent_at timestamptz,deleted_at timestamptz);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES auth.users(id),created_at timestamptz DEFAULT now());
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
GRANT USAGE ON SCHEMA auth TO anon,authenticated,service_role;
CREATE TABLE public.editorial_admin_memberships(user_id uuid PRIMARY KEY,role text,active boolean);
CREATE TABLE public.member_profiles(user_id uuid PRIMARY KEY,community_joined_at timestamptz,suspended boolean DEFAULT false);
CREATE TABLE public.member_bike_listings(user_id uuid);
CREATE TABLE public.media_fixture(path text); INSERT INTO public.media_fixture VALUES('private');
ALTER TABLE public.media_fixture ENABLE ROW LEVEL SECURITY;GRANT SELECT ON public.media_fixture TO authenticated;
""")
  sql(f"INSERT INTO auth.users(id,email,invited_at) VALUES('{actor}','admin@example.invalid',now()),('{target}','invited@example.invalid',now()),('{normal}','normal@example.invalid',now());INSERT INTO public.editorial_admin_memberships VALUES('{actor}','admin',true);INSERT INTO public.member_profiles(user_id) VALUES('{target}');")
  for name in ['member_community_account','member_community','member_classifieds','member_identity']:
   sql(f"CREATE FUNCTION public.{name}(p_action text DEFAULT 'profile',p_payload jsonb DEFAULT '{{}}') RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $$ SELECT jsonb_build_object('legacy',true) $$;REVOKE ALL ON FUNCTION public.{name}(text,jsonb) FROM PUBLIC;GRANT EXECUTE ON FUNCTION public.{name}(text,jsonb) TO authenticated,service_role;")
  sql("GRANT EXECUTE ON FUNCTION public.member_community(text,jsonb) TO anon;")
  for name in ['member_referrals','member_google_email']:
   sql(f"CREATE FUNCTION public.{name}() RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('legacy',true) $$;REVOKE ALL ON FUNCTION public.{name}() FROM PUBLIC;GRANT EXECUTE ON FUNCTION public.{name}() TO authenticated;")
  sql("CREATE FUNCTION public.member_radar_favorites(p_action text,p_bike_id text DEFAULT NULL,p_saved boolean DEFAULT NULL) RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('legacy',true) $$;REVOKE ALL ON FUNCTION public.member_radar_favorites(text,text,boolean) FROM PUBLIC;GRANT EXECUTE ON FUNCTION public.member_radar_favorites(text,text,boolean) TO authenticated;")
  sql("CREATE FUNCTION public.member_media_access(p_path text,p_operation text) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$\n SELECT true;\n $$;GRANT EXECUTE ON FUNCTION public.member_media_access(text,text) TO authenticated;CREATE POLICY media_fixture_policy ON public.media_fixture TO authenticated USING(public.member_media_access(path,'select'));")
  # Restore a schema-only synthetic backup into a second database before alteration.
  dump=subprocess.run([str(pg/'pg_dump'),'-h',str(root),'-p','55439','-U',getpass.getuser(),'-d','postgres','--schema-only','--no-owner'],env=env,capture_output=True,text=True,check=True).stdout
  sql('CREATE DATABASE restored;')
  restored=command.copy();restored[restored.index('postgres')]='restored'
  restored_result=subprocess.run(restored,input=dump,text=True,capture_output=True,env=env)
  assert restored_result.returncode==0,restored_result.stderr
  original_oid=sql("SELECT 'public.member_media_access(text,text)'::regprocedure::oid;").stdout.strip()
  sql((repo/'docs/sql/member-temporary-access/forward.sql').read_text())
  assert sql("SELECT 'public.member_media_access(text,text)'::regprocedure::oid;").stdout.strip()==original_oid
  assert sql("SELECT has_function_privilege('authenticated','public.member_temporary_access_manage(text,uuid,jsonb)','execute'),has_table_privilege('authenticated','public.member_temporary_access','select'),has_function_privilege('authenticated','public.member_community_before_temporary_access(text,jsonb)','execute');").stdout.strip()=='f|f|f'
  expect_error('SET ROLE authenticated;'+call('status'),'permission denied')
  expect_error(call('prepare',{'userId':target,'email':'invited@example.invalid','requestId':req,'digest':'a'*64,'tokenDigest':hashlib.sha256(('d'*56).encode()).hexdigest()},normal),'forbidden')
  expect_error(call('prepare',{'userId':actor,'email':'admin@example.invalid','requestId':req,'digest':'a'*64,'tokenDigest':hashlib.sha256(('d'*56).encode()).hexdigest()},actor),'target_not_eligible')
  payload={'userId':target,'email':'invited@example.invalid','requestId':req,'digest':'a'*64,'tokenDigest':hashlib.sha256(('d'*56).encode()).hexdigest()}
  assert json.loads(sql(call('prepare',payload,actor)).stdout)['prepared']
  assert not json.loads(sql(call('prepare',payload,actor)).stdout)['prepared']
  # Direct calls and a Storage policy using the preserved function OID cannot bypass UI.
  calls=["member_community_account('join','{}')","member_community('save_profile','{}')","member_classifieds('create','{}')","member_identity('verify','{}')","member_referrals()","member_google_email()","member_radar_favorites('save','bike',true)"]
  for rpc in calls:
   expect_error(f"SET request.jwt.claim.sub='{target}';SET ROLE authenticated;SELECT public.{rpc};",'temporary_password_required')
  expect_error(f"SET request.jwt.claim.sub='{target}';SET ROLE authenticated;SELECT * FROM public.media_fixture;",'temporary_password_required')
  assert 'legacy' in sql(f"SET request.jwt.claim.sub='{normal}';SET ROLE authenticated;SELECT public.member_community_account();").stdout
  assert 'legacy' in sql("SET ROLE anon;SELECT public.member_community();").stdout
  sql(f"UPDATE auth.users SET recovery_token='{'d'*56}' WHERE id='{target}';")
  sql(call('issued',payload,actor))
  assert json.loads(sql(call('resolve',{'email':'invited@example.invalid','digest':'a'*64},actor)).stdout)['userId']==target
  assert sql(call('resolve',{'email':'wrong@example.invalid','digest':'a'*64},actor)).stdout.strip()==''
  expect_error(call('claim',{'attempt':attempt,'digest':'a'*64,'tokenDigest':hashlib.sha256(('d'*56).encode()).hexdigest()}),'temporary_password_reuse')
  with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
   results=list(pool.map(lambda n:sql(call('claim',{'attempt':f'10000000-0000-4000-8000-{n:012d}','digest':'b'*64}),False),[1,2]))
  assert sum(r.returncode==0 for r in results)==1,[r.stderr for r in results]
  claimed=sql(f"SELECT change_token FROM public.member_temporary_access WHERE user_id='{target}';").stdout.strip()
  expect_error(call('complete',{'attempt':attempt}),'request_conflict')
  sql(call('complete',{'attempt':claimed}))
  expect_error(f"SET request.jwt.claim.sub='{target}';SET ROLE authenticated;SELECT public.member_community_account();",'session_expired')
  sql(f"INSERT INTO auth.sessions VALUES('{session}','{target}',now()+interval '1 second');")
  claims=json.dumps({'session_id':session})
  assert 'legacy' in sql(f"SET request.jwt.claim.sub='{target}';SET request.jwt.claims='{claims}';SET ROLE authenticated;SELECT public.member_community_account();").stdout
  sql(f"UPDATE public.member_temporary_access SET state='uncertain',completed_at=NULL WHERE user_id='{target}';")
  expect_error(call('claim',{'attempt':attempt,'digest':'b'*64}),'access_reconcile_required')
  expect_error((repo/'docs/sql/member-temporary-access/rollback.sql').read_text(),'reconcile_pending_access_before_rollback')
  # Reconcile only the proven format-validation failure, reusing its exact token.
  sql(f"DELETE FROM auth.sessions WHERE user_id='{target}';UPDATE public.member_temporary_access SET password_digest=NULL,token_digest=NULL,change_token=NULL WHERE user_id='{target}';UPDATE auth.users SET recovery_sent_at='2026-12-10T15:50:14.65886+00' WHERE id='{target}';")
  template=(repo/'docs/sql/member-temporary-access/reconcile-issuance.sql').read_text()
  replacements={'TARGET_UUID':target,'ACTOR_UUID':actor,'REQUEST_UUID':req,'EXPECTED_RECOVERY_AT':'2026-12-10T15:50:14.65886+00','PASSWORD_DIGEST_SHA256':'e'*64,'EMAIL_DIGEST_SHA256':hashlib.sha256(b'invited@example.invalid').hexdigest()}
  for key,value in replacements.items():template=template.replace(key,value)
  expect_error(template.replace('2026-12-10T15:50:14.65886+00','2026-12-10T14:00:00+00'),'account_or_recovery_changed')
  sql(template)
  resolved=json.loads(sql(call('resolve',{'email':'invited@example.invalid','digest':'e'*64},actor)).stdout)
  assert resolved['userId']==target and resolved['tokenHash']=='d'*56
  assert sql(f"SELECT count(*) FROM public.member_temporary_access WHERE user_id='{target}';").stdout.strip()=='1'
  expect_error(template,'issuance_changed_reconcile_before_retry')
  print('PASS: backup/restore, exact grants, direct-RPC/Storage gates, normal accounts, duplicate issue, password reuse, concurrent claims, uncertainty and stale sessions.')
 finally:
  subprocess.run([str(pg/'pg_ctl'),'-D',str(data),'-m','immediate','-w','stop'],env=env,stdout=subprocess.DEVNULL,check=True)
