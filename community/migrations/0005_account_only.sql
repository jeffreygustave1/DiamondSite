-- REVIEW ONLY. Dedicated SITECHAT_ACCOUNT_DB, never the search/identity/member store.
CREATE TABLE sitechat_account_pending(token_hash TEXT PRIMARY KEY,state_hash TEXT NOT NULL UNIQUE,verifier TEXT NOT NULL,nonce TEXT NOT NULL,expires_at INTEGER NOT NULL) STRICT;
CREATE INDEX sitechat_account_pending_expiry ON sitechat_account_pending(expires_at);
CREATE TABLE sitechat_account_ingress(digest TEXT PRIMARY KEY,expires_at INTEGER NOT NULL,count INTEGER NOT NULL CHECK(count BETWEEN 1 AND 60)) STRICT;
CREATE INDEX sitechat_account_ingress_expiry ON sitechat_account_ingress(expires_at);
CREATE TABLE sitechat_account_sessions(token_hash TEXT PRIMARY KEY,handle TEXT NOT NULL,expires_at INTEGER NOT NULL) STRICT;
CREATE INDEX sitechat_account_sessions_expiry ON sitechat_account_sessions(expires_at);
