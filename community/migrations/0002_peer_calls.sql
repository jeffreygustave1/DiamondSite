-- Separate COMMUNITY_DB only, after 0001. Signaling metadata is ephemeral.
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS community_call_preferences (
 account_id TEXT PRIMARY KEY REFERENCES community_members(account_id) ON DELETE CASCADE,
 allowed INTEGER NOT NULL CHECK(allowed IN (0,1)), updated_at INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS community_calls (
 id TEXT PRIMARY KEY, caller TEXT NOT NULL REFERENCES community_members(account_id) ON DELETE CASCADE,
 callee TEXT NOT NULL REFERENCES community_members(account_id) ON DELETE CASCADE,
 kind TEXT NOT NULL CHECK(kind IN ('audio','video')),
 state TEXT NOT NULL CHECK(state IN ('ringing','accepted','declined','ended')),
 created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
 CHECK(caller<>callee)
) STRICT;
CREATE INDEX IF NOT EXISTS community_calls_caller ON community_calls(caller,state,expires_at);
CREATE INDEX IF NOT EXISTS community_calls_callee ON community_calls(callee,state,expires_at);
CREATE INDEX IF NOT EXISTS community_calls_expiry ON community_calls(expires_at);
CREATE TABLE IF NOT EXISTS community_call_signals (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 call_id TEXT NOT NULL REFERENCES community_calls(id) ON DELETE CASCADE,
 sender TEXT NOT NULL REFERENCES community_members(account_id) ON DELETE CASCADE,
 kind TEXT NOT NULL CHECK(kind IN ('offer','answer','candidate')),
 payload TEXT NOT NULL CHECK(length(payload) BETWEEN 1 AND 7000),
 created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS community_call_signal_page ON community_call_signals(call_id,id);
CREATE INDEX IF NOT EXISTS community_call_signal_expiry ON community_call_signals(expires_at);
CREATE UNIQUE INDEX IF NOT EXISTS community_call_one_sdp ON community_call_signals(call_id,kind) WHERE kind IN ('offer','answer');
