-- Community only. Apply after 0006; do not enable photo capability before review.
CREATE TABLE IF NOT EXISTS community_profile_photos (
 account_id TEXT PRIMARY KEY REFERENCES community_members(account_id) ON DELETE CASCADE,
 jpeg_base64 TEXT NOT NULL CHECK(length(jpeg_base64) BETWEEN 32 AND 6700),
 updated_at INTEGER NOT NULL
) STRICT;
CREATE TRIGGER IF NOT EXISTS community_erase_profile_photo
AFTER UPDATE OF state ON community_erasure_requests
WHEN OLD.state='preview' AND NEW.state!='preview'
BEGIN DELETE FROM community_profile_photos WHERE account_id=NEW.account_id; END;
