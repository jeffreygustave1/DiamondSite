-- Additive indexes only, dedicated isolated community DB.
CREATE INDEX IF NOT EXISTS community_private_message_retention ON community_messages(created_at,id) WHERE recipient IS NOT NULL;
CREATE INDEX IF NOT EXISTS community_private_report_retention ON community_reports(created_at,id);
