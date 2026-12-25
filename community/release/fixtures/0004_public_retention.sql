-- Apply only to dedicated community DB. No member/private state changes.
CREATE INDEX IF NOT EXISTS community_public_member_retention ON community_messages(created_at,id) WHERE recipient IS NULL;
CREATE INDEX IF NOT EXISTS community_rate_bucket_retention ON community_rate(bucket,action);
CREATE INDEX IF NOT EXISTS community_public_report_retention ON community_public_reports(created_at,id);
CREATE INDEX IF NOT EXISTS community_public_report_kind_retention ON community_public_reports(reporter_kind,created_at,id);
