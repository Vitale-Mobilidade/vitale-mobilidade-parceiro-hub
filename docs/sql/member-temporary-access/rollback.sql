-- This rollback deliberately refuses to strand any temporary credentials.
BEGIN;
DO $$
DECLARE entry record; old oid; definition_args text; signature text;
BEGIN
 IF EXISTS(SELECT 1 FROM public.member_temporary_access WHERE state<>'complete') THEN RAISE EXCEPTION 'reconcile_pending_access_before_rollback'; END IF;
 -- Preserve completed-user session fences and state/audit. Remove deployment UI
 -- only after all accounts are reconciled. Restore backed-up RPC definitions only
 -- after all pre-completion access JWTs have expired; never drop this table.
END $$;
COMMIT;
