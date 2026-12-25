CREATE TABLE IF NOT EXISTS siteprofile_pending(digest TEXT PRIMARY KEY,state_hash TEXT NOT NULL,verifier TEXT NOT NULL,nonce TEXT NOT NULL,subject TEXT NOT NULL,expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS siteprofile_pending_expiry ON siteprofile_pending(expires_at);
CREATE TABLE IF NOT EXISTS siteprofile_session(digest TEXT PRIMARY KEY,subject TEXT NOT NULL,sealed TEXT NOT NULL,expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS siteprofile_session_expiry ON siteprofile_session(expires_at);
