-- Existing in-flight photo-only authorizations remain compatible.
ALTER TABLE siteprofile_pending ADD COLUMN flow TEXT NOT NULL DEFAULT 'popup' CHECK(flow IN ('popup','connect'));
