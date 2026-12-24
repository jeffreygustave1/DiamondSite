-- Separate COMMUNITY_DB only, after 0001 and 0002. Guest posts are public, never account-linked.
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS community_guest_sessions (
 token_hash TEXT PRIMARY KEY, guest_id TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS community_guest_sessions_expiry ON community_guest_sessions(expires_at);
CREATE TABLE IF NOT EXISTS community_guest_ingress (
 digest TEXT PRIMARY KEY, expires_at INTEGER NOT NULL, count INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS community_guest_ingress_expiry ON community_guest_ingress(expires_at);
CREATE TABLE IF NOT EXISTS community_guest_messages (
 id INTEGER PRIMARY KEY AUTOINCREMENT, guest_id TEXT NOT NULL,
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 1000),
 created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0 CHECK(hidden IN (0,1))
) STRICT;
CREATE INDEX IF NOT EXISTS community_guest_message_expiry ON community_guest_messages(expires_at);
CREATE INDEX IF NOT EXISTS community_guest_message_owner ON community_guest_messages(guest_id,id);
CREATE TABLE IF NOT EXISTS community_public_feed (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 member_message_id INTEGER UNIQUE REFERENCES community_messages(id) ON DELETE CASCADE,
 guest_message_id INTEGER UNIQUE REFERENCES community_guest_messages(id) ON DELETE CASCADE,
 CHECK((member_message_id IS NULL)!=(guest_message_id IS NULL))
) STRICT;
INSERT OR IGNORE INTO community_public_feed(member_message_id) SELECT id FROM community_messages WHERE recipient IS NULL ORDER BY id;
CREATE TRIGGER IF NOT EXISTS community_public_member_feed AFTER INSERT ON community_messages WHEN NEW.recipient IS NULL
 BEGIN INSERT INTO community_public_feed(member_message_id) VALUES(NEW.id); END;
CREATE TRIGGER IF NOT EXISTS community_public_guest_feed AFTER INSERT ON community_guest_messages
 BEGIN INSERT INTO community_public_feed(guest_message_id) VALUES(NEW.id); END;
CREATE TABLE IF NOT EXISTS community_public_blocks (
 blocker_kind TEXT NOT NULL CHECK(blocker_kind IN('member','guest')), blocker_id TEXT NOT NULL,
 blocked_kind TEXT NOT NULL CHECK(blocked_kind IN('member','guest')), blocked_id TEXT NOT NULL,
 expires_at INTEGER NOT NULL, PRIMARY KEY(blocker_kind,blocker_id,blocked_kind,blocked_id)
) STRICT;
CREATE INDEX IF NOT EXISTS community_public_blocks_reverse ON community_public_blocks(blocked_kind,blocked_id,blocker_kind,blocker_id);
CREATE INDEX IF NOT EXISTS community_public_blocks_expiry ON community_public_blocks(expires_at);
CREATE TABLE IF NOT EXISTS community_public_reports (
 id INTEGER PRIMARY KEY AUTOINCREMENT, feed_id INTEGER NOT NULL REFERENCES community_public_feed(id) ON DELETE CASCADE,
 reporter_kind TEXT NOT NULL CHECK(reporter_kind IN('member','guest')), reporter_id TEXT NOT NULL,
 reason TEXT NOT NULL CHECK(reason IN('spam','harassment','threat','sexual','other')),
 created_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open' CHECK(status IN('open','reviewed')),
 UNIQUE(feed_id,reporter_kind,reporter_id)
) STRICT;
CREATE INDEX IF NOT EXISTS community_public_reports_status ON community_public_reports(status,id);
