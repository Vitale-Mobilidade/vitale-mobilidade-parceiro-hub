-- Run only in an isolated PostgreSQL database; synthetic contacts, no network.
BEGIN;
CREATE TABLE newsletter_subscriptions(id integer PRIMARY KEY, email text, status text, delivery_enabled boolean, suppressed_at timestamptz, resend_contact_id text, consent_at timestamptz);
CREATE TABLE newsletter_settings(singleton boolean,enabled boolean,last_error text);
CREATE TABLE newsletter_campaigns(id uuid PRIMARY KEY,resend_id text);
CREATE TABLE newsletter_webhook_events(event_id text PRIMARY KEY,event_type text,campaign_id uuid,email_id text,recipient_emails text[]);
INSERT INTO newsletter_settings VALUES(true,true,NULL);
INSERT INTO newsletter_campaigns VALUES('00000000-0000-4000-8000-000000000001','broadcast');
INSERT INTO newsletter_subscriptions VALUES(1,'complaint@example.invalid','interested',true,NULL,'contact-1',now()-interval '1 day'),(2,'other@example.invalid','interested',true,NULL,'contact-2',now()-interval '1 day');
\ir ../../docs/sql/newsletter/2026-12-04-contact-complaints.sql
DO $$
DECLARE first_suppression timestamptz;
BEGIN
 IF newsletter_record_event('complaint','email.complained',ARRAY['complaint@example.invalid'],NULL,now(),'broadcast','email') IS DISTINCT FROM true THEN RAISE EXCEPTION 'event not inserted'; END IF;
 IF NOT EXISTS(SELECT 1 FROM newsletter_subscriptions WHERE id=1 AND status='unsubscribed' AND NOT delivery_enabled AND suppressed_at IS NOT NULL) THEN RAISE EXCEPTION 'complaint contact not suppressed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM newsletter_subscriptions WHERE id=2 AND status='interested' AND delivery_enabled AND suppressed_at IS NULL) THEN RAISE EXCEPTION 'unrelated contact changed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM newsletter_settings WHERE enabled AND last_error IS NULL) THEN RAISE EXCEPTION 'automation was paused'; END IF;
 SELECT suppressed_at INTO first_suppression FROM newsletter_subscriptions WHERE id=1;
 IF newsletter_record_event('complaint','email.complained',ARRAY['complaint@example.invalid'],NULL,now(),'broadcast','email') IS DISTINCT FROM false THEN RAISE EXCEPTION 'replay not deduplicated'; END IF;
 IF (SELECT count(*) FROM newsletter_webhook_events)<>1 OR (SELECT suppressed_at FROM newsletter_subscriptions WHERE id=1) IS DISTINCT FROM first_suppression THEN RAISE EXCEPTION 'replay changed receipt or suppression'; END IF;
 UPDATE newsletter_settings SET enabled=false,last_error='provider_campaign_failed';
 PERFORM newsletter_record_event('second','email.complained',ARRAY['complaint@example.invalid'],NULL,now(),'broadcast','email');
 IF NOT EXISTS(SELECT 1 FROM newsletter_settings WHERE NOT enabled AND last_error='provider_campaign_failed') THEN RAISE EXCEPTION 'unrelated pause was cleared'; END IF;
 PERFORM newsletter_record_event('old','email.bounced',ARRAY['other@example.invalid'],NULL,now()-interval '2 days','broadcast','email');
 IF NOT EXISTS(SELECT 1 FROM newsletter_subscriptions WHERE id=2 AND delivery_enabled) THEN RAISE EXCEPTION 'old event suppressed renewed consent'; END IF;
 PERFORM newsletter_record_event('optout','contact.updated','{}','contact-2',now());
 IF NOT EXISTS(SELECT 1 FROM newsletter_subscriptions WHERE id=2 AND NOT delivery_enabled AND suppressed_at IS NOT NULL) THEN RAISE EXCEPTION 'optout regressed'; END IF;
END $$;
\ir ../../docs/sql/newsletter/2026-12-04-contact-complaints-rollback.sql
DO $$ BEGIN
 UPDATE newsletter_settings SET enabled=true,last_error=NULL;
 PERFORM newsletter_record_event('rollback-check','email.complained',ARRAY['complaint@example.invalid'],NULL,now(),'broadcast','email');
 IF NOT EXISTS(SELECT 1 FROM newsletter_settings WHERE NOT enabled AND last_error='spam_complaint') THEN RAISE EXCEPTION 'rollback did not restore original behavior'; END IF;
END $$;
\ir ../../docs/sql/newsletter/2026-12-04-contact-complaints.sql
DO $$ BEGIN
 UPDATE newsletter_settings SET enabled=true,last_error=NULL;
 PERFORM newsletter_record_event('forward-again','email.complained',ARRAY['complaint@example.invalid'],NULL,now(),'broadcast','email');
 IF NOT EXISTS(SELECT 1 FROM newsletter_settings WHERE enabled AND last_error IS NULL) THEN RAISE EXCEPTION 'reapply failed'; END IF;
 IF EXISTS(SELECT 1 FROM newsletter_subscriptions WHERE suppressed_at IS NOT NULL AND delivery_enabled) THEN RAISE EXCEPTION 'suppression lost on rollback'; END IF;
END $$;
ROLLBACK;
