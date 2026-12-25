-- REVIEW ONLY. Dedicated SITEHOME_ACCOUNT_DB, never the search/identity/member store.
CREATE TABLE IF NOT EXISTS sitehome_account_pending(token_hash TEXT PRIMARY KEY,state_hash TEXT NOT NULL UNIQUE,verifier TEXT NOT NULL,nonce TEXT NOT NULL,expires_at INTEGER NOT NULL) STRICT;
CREATE INDEX IF NOT EXISTS sitehome_account_pending_expiry ON sitehome_account_pending(expires_at);
CREATE TABLE IF NOT EXISTS sitehome_account_ingress(digest TEXT PRIMARY KEY,expires_at INTEGER NOT NULL,count INTEGER NOT NULL CHECK(count BETWEEN 1 AND 60)) STRICT;
CREATE INDEX IF NOT EXISTS sitehome_account_ingress_expiry ON sitehome_account_ingress(expires_at);
CREATE TABLE IF NOT EXISTS sitehome_account_sessions(token_hash TEXT PRIMARY KEY,handle TEXT NOT NULL,expires_at INTEGER NOT NULL) STRICT;
CREATE INDEX IF NOT EXISTS sitehome_account_sessions_expiry ON sitehome_account_sessions(expires_at);
-- Apply only to dedicated account-session DB, separately reviewed. Existing sessions remain valid for account-only use;
-- members reauthenticate for community because historic handle-only sessions lack immutable issuer subject proof.
CREATE TABLE IF NOT EXISTS sitehome_account_subjects (
 token_hash TEXT PRIMARY KEY REFERENCES sitehome_account_sessions(token_hash) ON DELETE CASCADE,
 account_id TEXT NOT NULL CHECK(length(account_id)=64), expires_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS sitehome_account_subject_expiry ON sitehome_account_subjects(expires_at);
