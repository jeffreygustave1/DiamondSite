-- Isolated draft only, requires separate security review. Do not apply to production.
CREATE TABLE IF NOT EXISTS community_oauth_pending (
 token_hash TEXT PRIMARY KEY, state_hash TEXT NOT NULL UNIQUE,
 verifier TEXT NOT NULL, nonce TEXT NOT NULL,
 expires_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS community_oauth_pending_expiry ON community_oauth_pending(expires_at);
CREATE TABLE IF NOT EXISTS community_oauth_ingress (
 digest TEXT PRIMARY KEY, expires_at INTEGER NOT NULL, count INTEGER NOT NULL CHECK(count BETWEEN 1 AND 60)
) STRICT;
CREATE INDEX IF NOT EXISTS community_oauth_ingress_expiry ON community_oauth_ingress(expires_at);
