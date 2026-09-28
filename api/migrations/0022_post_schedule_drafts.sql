-- 0022 (Plan Z): scheduled publishing, and the editor's working copy kept on the server.

-- When a draft is due to go public (Vietnam time, on the hour). The hourly cron
-- publishes it; NULL = not scheduled. Public queries never read it.
ALTER TABLE posts ADD COLUMN scheduled_at TEXT;

-- What an author is writing, saved as they type, so another device picks it up.
-- One per article per author; post_key is the post id, or 'new' for one not
-- saved yet. Only the posts.manage editor reads it, never a public handler.
CREATE TABLE post_drafts (
  post_key   TEXT    NOT NULL,
  member_id  INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  data       TEXT    NOT NULL,
  saved_at   TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  PRIMARY KEY (post_key, member_id)
);
