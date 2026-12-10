-- Operational DML template, not a migration. Replace uppercase placeholders only
-- with validated UUID/timestamp/SHA256 values. Contains no password or Auth token.
BEGIN;
DO $reconcile$
DECLARE
 target constant uuid:='TARGET_UUID'; actor constant uuid:='ACTOR_UUID';
 request constant uuid:='REQUEST_UUID'; expected_recovery constant timestamptz:='EXPECTED_RECOVERY_AT';
 secret_digest constant text:='PASSWORD_DIGEST_SHA256'; email_digest constant text:='EMAIL_DIGEST_SHA256';
 access public.member_temporary_access; person auth.users;
BEGIN
 IF secret_digest !~ '^[a-f0-9]{64}$' OR email_digest !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'invalid_input'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(target::text,9421));
 SELECT * INTO STRICT access FROM public.member_temporary_access WHERE user_id=target FOR UPDATE;
 SELECT * INTO STRICT person FROM auth.users WHERE id=target FOR UPDATE;
 IF access.request_id<>request OR access.created_by<>actor OR access.state<>'uncertain'
  OR access.password_digest IS NOT NULL OR access.token_digest IS NOT NULL OR access.change_token IS NOT NULL
  OR access.completed_at IS NOT NULL THEN RAISE EXCEPTION 'issuance_changed_reconcile_before_retry'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.editorial_admin_memberships WHERE user_id=actor AND active AND role='admin')
  OR EXISTS(SELECT 1 FROM public.editorial_admin_memberships WHERE user_id=target)
  OR NOT EXISTS(SELECT 1 FROM public.member_profiles WHERE user_id=target AND community_joined_at IS NULL AND NOT suspended)
  OR EXISTS(SELECT 1 FROM public.member_bike_listings WHERE user_id=target)
  OR EXISTS(SELECT 1 FROM auth.sessions WHERE user_id=target)
  OR person.invited_at IS NULL OR person.last_sign_in_at IS NOT NULL OR person.deleted_at IS NOT NULL
  OR COALESCE(person.is_anonymous,false) OR COALESCE(person.encrypted_password,'')<>''
  OR person.recovery_sent_at IS DISTINCT FROM expected_recovery
  OR COALESCE(person.recovery_token,'') !~ '^[a-f0-9]{56}$'
  OR encode(sha256(convert_to(lower(btrim(person.email)),'UTF8')),'hex') IS DISTINCT FROM email_digest
 THEN RAISE EXCEPTION 'account_or_recovery_changed'; END IF;
 -- Reuse the same still-unconsumed recovery credential. No Auth write, token
 -- generation, password change, login, session, email or message is performed.
 UPDATE public.member_temporary_access SET state='required',password_digest=secret_digest,
  token_digest=encode(sha256(convert_to(person.recovery_token,'UTF8')),'hex')
 WHERE user_id=target;
END $reconcile$;
COMMIT;
