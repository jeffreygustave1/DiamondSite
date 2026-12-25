-- Legacy pending requests and 3-scope sessions retain their original limits.
ALTER TABLE siteprofile_pending ADD COLUMN renewal INTEGER NOT NULL DEFAULT 0 CHECK(renewal IN (0,1));
ALTER TABLE siteprofile_session ADD COLUMN access_expires_at INTEGER;
ALTER TABLE siteprofile_session ADD COLUMN absolute_expires_at INTEGER;
ALTER TABLE siteprofile_session ADD COLUMN refresh_sealed TEXT;
ALTER TABLE siteprofile_session ADD COLUMN refresh_lock TEXT;
ALTER TABLE siteprofile_session ADD COLUMN refresh_lock_until INTEGER;
