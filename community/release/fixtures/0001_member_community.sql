-- Separate preview COMMUNITY_DB only. Do not run against existing identity/search DB.
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS community_sessions (
 token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL, handle TEXT NOT NULL, expires_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS community_sessions_expiry ON community_sessions(expires_at);
CREATE TABLE IF NOT EXISTS community_members (
 account_id TEXT PRIMARY KEY, handle TEXT NOT NULL UNIQUE COLLATE NOCASE,
 display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 60),
 discoverable INTEGER NOT NULL CHECK(discoverable IN (0,1)),
 dm_allowed INTEGER NOT NULL CHECK(dm_allowed IN (0,1)), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS community_member_directory ON community_members(discoverable,handle COLLATE NOCASE);
CREATE TABLE IF NOT EXISTS community_friendships (
 lo TEXT NOT NULL REFERENCES community_members(account_id) ON DELETE CASCADE,
 hi TEXT NOT NULL REFERENCES community_members(account_id) ON DELETE CASCADE,
 requester TEXT NOT NULL REFERENCES community_members(account_id) ON DELETE CASCADE,
 status TEXT NOT NULL CHECK(status IN ('pending','accepted')),
 at INTEGER NOT NULL, PRIMARY KEY(lo,hi), CHECK(lo<hi), CHECK(requester=lo OR requester=hi)
) STRICT;
CREATE INDEX IF NOT EXISTS community_friends_hi ON community_friendships(hi,status);
CREATE INDEX IF NOT EXISTS community_friends_lo ON community_friendships(lo,status);
CREATE TABLE IF NOT EXISTS community_blocks (
 blocker TEXT NOT NULL REFERENCES community_members(account_id) ON DELETE CASCADE,
 blocked TEXT NOT NULL REFERENCES community_members(account_id) ON DELETE CASCADE,
 at INTEGER NOT NULL, PRIMARY KEY(blocker,blocked), CHECK(blocker<>blocked)
) STRICT;
CREATE INDEX IF NOT EXISTS community_blocks_reverse ON community_blocks(blocked,blocker);
CREATE TABLE IF NOT EXISTS community_messages (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 sender TEXT NOT NULL REFERENCES community_members(account_id) ON DELETE CASCADE,
 recipient TEXT REFERENCES community_members(account_id) ON DELETE CASCADE,
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 2000),
 created_at INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0 CHECK(hidden IN(0,1)),
 CHECK(recipient IS NULL OR recipient<>sender)
) STRICT;
CREATE INDEX IF NOT EXISTS community_messages_global ON community_messages(recipient,hidden,id DESC);
CREATE INDEX IF NOT EXISTS community_messages_pair ON community_messages(sender,recipient,hidden,id DESC);
CREATE INDEX IF NOT EXISTS community_messages_recipient ON community_messages(recipient,sender,hidden,id DESC);
CREATE TABLE IF NOT EXISTS community_reports (
 id INTEGER PRIMARY KEY AUTOINCREMENT, message_id INTEGER NOT NULL REFERENCES community_messages(id) ON DELETE CASCADE,
 reporter TEXT NOT NULL REFERENCES community_members(account_id) ON DELETE CASCADE,
 reason TEXT NOT NULL CHECK(reason IN ('spam','harassment','threat','sexual','other')),
 created_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','reviewed')),
 UNIQUE(message_id,reporter)
) STRICT;
CREATE INDEX IF NOT EXISTS community_reports_status ON community_reports(status,id DESC);
CREATE TABLE IF NOT EXISTS community_rate (
 account_id TEXT NOT NULL, action TEXT NOT NULL, bucket INTEGER NOT NULL, count INTEGER NOT NULL,
 PRIMARY KEY(account_id,action,bucket)
) STRICT;
CREATE INDEX IF NOT EXISTS community_rate_expiry ON community_rate(bucket);
