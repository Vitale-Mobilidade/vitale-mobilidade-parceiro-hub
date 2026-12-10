-- Staged, NOT applied. Back up the eight current function definitions/grants first.
BEGIN;
CREATE TABLE public.member_temporary_access (
 user_id uuid PRIMARY KEY REFERENCES public.member_profiles(user_id),
 request_id uuid NOT NULL UNIQUE,
 created_by uuid NOT NULL REFERENCES public.editorial_admin_memberships(user_id),
 token_digest text CHECK(token_digest ~ '^[a-f0-9]{64}$'),
 password_digest text CHECK(password_digest ~ '^[a-f0-9]{64}$'),
 state text NOT NULL CHECK(state IN ('issuing','required','changing','complete','uncertain')),
 change_token uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 completed_at timestamptz,
 CHECK((state='complete')=(completed_at IS NOT NULL)),
 CHECK(state NOT IN ('required','changing','complete') OR (password_digest IS NOT NULL AND token_digest IS NOT NULL))
);
ALTER TABLE public.member_temporary_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.member_temporary_access FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.member_temporary_access_manage(p_action text,p_actor uuid,p_payload jsonb DEFAULT '{}') RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE row public.member_temporary_access; target uuid; u auth.users; token uuid;
BEGIN
 IF p_action='resolve' THEN
  RETURN (SELECT jsonb_build_object('userId',a.user_id,'tokenHash',owner_user.recovery_token) FROM public.member_temporary_access a JOIN auth.users owner_user ON owner_user.id=a.user_id WHERE a.state='required' AND a.password_digest=p_payload->>'digest' AND a.token_digest=encode(sha256(convert_to(owner_user.recovery_token,'UTF8')),'hex') AND COALESCE(owner_user.recovery_token,'')<>'' AND owner_user.email=p_payload->>'email' AND NOT COALESCE(owner_user.is_anonymous,false) AND owner_user.deleted_at IS NULL);
 END IF;
 IF p_actor IS NULL OR p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR octet_length(p_payload::text)>2048 THEN RAISE EXCEPTION 'invalid_input'; END IF;
 IF p_action='status' THEN
  SELECT * INTO row FROM public.member_temporary_access WHERE user_id=p_actor;
  RETURN jsonb_build_object('required',FOUND AND row.state<>'complete','canChange',FOUND AND row.state='required');
 END IF;
 IF p_action IN ('prepare','issued') OR (p_action='uncertain' AND p_payload ? 'userId') THEN
  IF NOT EXISTS(SELECT 1 FROM public.editorial_admin_memberships WHERE user_id=p_actor AND active AND role='admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  target:=(p_payload->>'userId')::uuid;
 ELSE target:=p_actor; END IF;
 IF target IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(target::text,9421));
 SELECT * INTO row FROM public.member_temporary_access WHERE user_id=target FOR UPDATE;
 IF p_action='prepare' THEN
  IF row.user_id IS NOT NULL THEN RETURN jsonb_build_object('prepared',false); END IF;
  SELECT * INTO u FROM auth.users WHERE id=target FOR UPDATE;
  IF u.id IS NULL OR u.email IS DISTINCT FROM p_payload->>'email' OR u.invited_at IS NULL OR u.last_sign_in_at IS NOT NULL
   OR COALESCE(u.is_anonymous,false) OR COALESCE(u.encrypted_password,'')<>'' OR u.deleted_at IS NOT NULL
   OR EXISTS(SELECT 1 FROM public.editorial_admin_memberships WHERE user_id=target)
   OR NOT EXISTS(SELECT 1 FROM public.member_profiles WHERE user_id=target)
   OR EXISTS(SELECT 1 FROM public.member_profiles WHERE user_id=target AND (community_joined_at IS NOT NULL OR suspended))
   OR EXISTS(SELECT 1 FROM public.member_bike_listings WHERE user_id=target)
   OR EXISTS(SELECT 1 FROM auth.sessions WHERE user_id=target)
   OR p_payload->>'requestId' IS NULL THEN RAISE EXCEPTION 'target_not_eligible'; END IF;
  INSERT INTO public.member_temporary_access(user_id,request_id,created_by,password_digest,state)
   VALUES(target,(p_payload->>'requestId')::uuid,p_actor,NULL,'issuing');
  RETURN jsonb_build_object('prepared',true);
 END IF;
 IF row.user_id IS NULL THEN RAISE EXCEPTION 'temporary_access_unavailable'; END IF;
 IF p_action='issued' THEN
  IF row.state<>'issuing' OR row.request_id IS DISTINCT FROM (p_payload->>'requestId')::uuid OR row.created_by<>p_actor THEN RAISE EXCEPTION 'request_conflict'; END IF;
  IF COALESCE(p_payload->>'digest','') !~ '^[a-f0-9]{64}$' OR COALESCE(p_payload->>'tokenDigest','') !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'invalid_input'; END IF;
  UPDATE public.member_temporary_access SET state='required',password_digest=p_payload->>'digest',token_digest=p_payload->>'tokenDigest' WHERE user_id=target;
 ELSIF p_action='claim' THEN
  IF row.state<>'required' THEN RAISE EXCEPTION 'access_reconcile_required'; END IF;
  IF row.password_digest=p_payload->>'digest' THEN RAISE EXCEPTION 'temporary_password_reuse'; END IF;
  token:=(p_payload->>'attempt')::uuid;
  IF token IS NULL OR COALESCE(p_payload->>'digest','') !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'invalid_input'; END IF;
  UPDATE public.member_temporary_access SET state='changing',change_token=token WHERE user_id=target;
 ELSIF p_action='retry' THEN
  IF row.state<>'changing' OR row.change_token IS DISTINCT FROM (p_payload->>'attempt')::uuid THEN RAISE EXCEPTION 'request_conflict'; END IF;
  UPDATE public.member_temporary_access SET state='required',change_token=NULL WHERE user_id=target;
 ELSIF p_action='complete' THEN
  IF row.state<>'changing' OR row.change_token IS DISTINCT FROM (p_payload->>'attempt')::uuid THEN RAISE EXCEPTION 'request_conflict'; END IF;
  UPDATE public.member_temporary_access SET state='complete',completed_at=now(),change_token=NULL WHERE user_id=target;
 ELSIF p_action='uncertain' THEN
  IF p_payload ? 'userId' THEN
   IF row.state<>'issuing' OR row.request_id IS DISTINCT FROM (p_payload->>'requestId')::uuid OR row.created_by<>p_actor THEN RAISE EXCEPTION 'request_conflict'; END IF;
  ELSIF row.state<>'changing' OR row.change_token IS DISTINCT FROM (p_payload->>'attempt')::uuid THEN RAISE EXCEPTION 'request_conflict'; END IF;
  UPDATE public.member_temporary_access SET state='uncertain' WHERE user_id=target;
 ELSE RAISE EXCEPTION 'invalid_input'; END IF;
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.member_temporary_access_manage(text,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.member_temporary_access_manage(text,uuid,jsonb) TO service_role;

CREATE FUNCTION public.member_temporary_access_session(p_actor uuid,p_session uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT NOT EXISTS(SELECT 1 FROM public.member_temporary_access WHERE user_id=p_actor)
 OR EXISTS(SELECT 1 FROM public.member_temporary_access a JOIN auth.sessions s ON s.user_id=a.user_id AND s.id=p_session AND s.created_at>a.completed_at WHERE a.user_id=p_actor AND a.state='complete');
$$;
REVOKE ALL ON FUNCTION public.member_temporary_access_session(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.member_temporary_access_session(uuid,uuid) TO service_role;

CREATE FUNCTION public.member_assert_permanent_password(p_actor uuid) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE access public.member_temporary_access; sid uuid;
BEGIN
 SELECT * INTO access FROM public.member_temporary_access WHERE user_id=p_actor;
 IF NOT FOUND THEN RETURN; END IF;
 IF access.state<>'complete' THEN RAISE EXCEPTION 'temporary_password_required'; END IF;
 -- Auth access JWTs survive refresh-session revocation until expiry. Refuse those
 -- old JWTs here too, even after the holder signs in again with the new password.
 sid:=nullif(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id','')::uuid;
 IF NOT public.member_temporary_access_session(p_actor,sid) THEN RAISE EXCEPTION 'session_expired'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.member_assert_permanent_password(uuid) FROM PUBLIC,anon,authenticated,service_role;

-- Keep the exact existing signatures/defaults and browser grants. Old functions
-- become private implementation details, never an alternate browser entry point.
DO $$
DECLARE entry record; original oid; definition_args text; anon_ok boolean; member_ok boolean; service_ok boolean; renamed text;
BEGIN
 FOR entry IN SELECT * FROM (VALUES
  ('member_community_account','text,jsonb','p_action,p_payload'),
  ('member_community','text,jsonb','p_action,p_payload'),
  ('member_classifieds','text,jsonb','p_action,p_payload'),
  ('member_identity','text,jsonb','p_action,p_payload'),
  ('member_referrals','',''),('member_google_email','',''),
  ('member_radar_favorites','text,text,boolean','p_action,p_bike_id,p_saved')
 ) x(name,signature,arguments) LOOP
  original:=to_regprocedure(format('public.%I(%s)',entry.name,entry.signature));
  IF original IS NULL THEN RAISE EXCEPTION 'required_contract_missing: %',entry.name; END IF;
  SELECT pg_get_function_arguments(original),has_function_privilege('anon',original,'EXECUTE'),has_function_privilege('authenticated',original,'EXECUTE'),has_function_privilege('service_role',original,'EXECUTE') INTO definition_args,anon_ok,member_ok,service_ok;
  renamed:=entry.name||'_before_temporary_access';
  EXECUTE format('ALTER FUNCTION public.%I(%s) RENAME TO %I',entry.name,entry.signature,renamed);
  EXECUTE format('REVOKE ALL ON FUNCTION public.%I(%s) FROM PUBLIC,anon,authenticated,service_role',renamed,entry.signature);
  EXECUTE format('CREATE FUNCTION public.%I(%s) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='''' AS $wrapper$ BEGIN IF auth.uid() IS NOT NULL THEN PERFORM public.member_assert_permanent_password(auth.uid()); END IF; RETURN public.%I(%s); END $wrapper$',entry.name,definition_args,renamed,entry.arguments);
  EXECUTE format('REVOKE ALL ON FUNCTION public.%I(%s) FROM PUBLIC,anon,authenticated,service_role',entry.name,entry.signature);
  IF anon_ok THEN EXECUTE format('GRANT EXECUTE ON FUNCTION public.%I(%s) TO anon',entry.name,entry.signature); END IF;
  IF member_ok THEN EXECUTE format('GRANT EXECUTE ON FUNCTION public.%I(%s) TO authenticated',entry.name,entry.signature); END IF;
  IF service_ok THEN EXECUTE format('GRANT EXECUTE ON FUNCTION public.%I(%s) TO service_role',entry.name,entry.signature); END IF;
 END LOOP;
END $$;
DO $$
DECLARE source text; lang text;
BEGIN
 SELECT p.prosrc,l.lanname INTO source,lang FROM pg_proc p JOIN pg_language l ON l.oid=p.prolang WHERE p.oid='public.member_media_access(text,text)'::regprocedure;
 IF lang<>'sql' THEN RAISE EXCEPTION 'media_contract_changed_review_required'; END IF;
 EXECUTE format('CREATE OR REPLACE FUNCTION public.member_media_access(p_path text,p_operation text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='''' AS $guard$ BEGIN IF auth.uid() IS NOT NULL THEN PERFORM public.member_assert_permanent_password(auth.uid()); END IF; RETURN (%s); END $guard$',regexp_replace(source,'[;[:space:]]+$','','g'));
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
