-- Images uploaded to R2 (bucket bound as MEDIA).
--
-- The bytes live in R2; this table is the index the media library lists and
-- the record of who uploaded what. The key is content-addressed
-- (img/<sha256 prefix>.<ext>), so UNIQUE(key) is also the dedupe: the same
-- picture uploaded twice is one object and one row.
--
-- Serving an image never reads this table — GET /api/public/media/* goes to
-- R2 only — so nothing here is reachable by an anonymous visitor.

CREATE TABLE media (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  key            TEXT    NOT NULL UNIQUE,
  content_type   TEXT    NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/gif', 'image/webp')),
  size           INTEGER NOT NULL CHECK (size > 0),
  original_name  TEXT    NOT NULL DEFAULT '',
  uploaded_by    INTEGER NOT NULL REFERENCES members (id),
  created_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_media_created ON media (id DESC);
