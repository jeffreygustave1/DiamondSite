-- Additive, private-review migration only.
ALTER TABLE site_chat_embed_workspace ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
ALTER TABLE site_chat_embed_workspace ADD COLUMN lease TEXT;
ALTER TABLE site_chat_embed_workspace ADD COLUMN lease_until INTEGER;
ALTER TABLE site_chat_embed_workspace ADD COLUMN renewal_attempt TEXT;
CREATE TABLE site_chat_embed_revoke(id TEXT PRIMARY KEY,sealed TEXT NOT NULL,expires INTEGER NOT NULL);
CREATE INDEX site_chat_embed_revoke_expiry ON site_chat_embed_revoke(expires);
