-- Promote through the project's official migration tool; preserve existing grants.
CREATE OR REPLACE FUNCTION public.newsletter_record_event(p_id text, p_type text, p_emails text[], p_contact text, p_occurred timestamptz, p_broadcast text DEFAULT NULL, p_email_id text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 INSERT INTO newsletter_webhook_events(event_id,event_type,campaign_id,email_id,recipient_emails) VALUES(p_id,p_type,(SELECT id FROM newsletter_campaigns WHERE resend_id=p_broadcast),p_email_id,COALESCE(p_emails,'{}'::text[])) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN false; END IF;
 IF p_type IN ('contact.updated','email.complained','email.bounced') THEN
  UPDATE newsletter_subscriptions SET status='unsubscribed',delivery_enabled=false,suppressed_at=now()
  WHERE resend_contact_id IS NOT NULL AND consent_at<=p_occurred
    AND ((p_contact IS NOT NULL AND resend_contact_id=p_contact) OR email=ANY(p_emails));
 END IF;
 -- A complaint suppresses only its recipient. It never changes global automation.
 RETURN true;
END $$;
