-- PRIVATE REVIEW ONLY; dedicated scoped database; do not reuse photo grant.
CREATE TABLE site_chat_embed_pending(id TEXT PRIMARY KEY,browser_hash TEXT NOT NULL,sealed TEXT NOT NULL,expires INTEGER NOT NULL);
CREATE INDEX site_chat_embed_pending_expiry ON site_chat_embed_pending(expires);
CREATE TABLE site_chat_embed_workspace(id TEXT PRIMARY KEY,sealed TEXT NOT NULL,expires INTEGER NOT NULL);
CREATE INDEX site_chat_embed_workspace_expiry ON site_chat_embed_workspace(expires);
CREATE TABLE site_chat_embed_budget(day INTEGER NOT NULL,kind TEXT NOT NULL,n INTEGER NOT NULL,PRIMARY KEY(day,kind));
