-- Articles for the public site.
--
-- Kept deliberately separate from everything else: this is the ONLY table a
-- public, unauthenticated endpoint may read. Nothing here references members,
-- bills or splits in a way that could be joined outward.

CREATE TABLE posts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  -- The public URL segment. UNIQUE because /tin-tuc/:slug must resolve to one
  -- article; a duplicate would silently shadow the older one.
  slug          TEXT    NOT NULL UNIQUE,
  title         TEXT    NOT NULL,
  excerpt       TEXT    NOT NULL DEFAULT '',
  -- Markdown, not HTML. Rendering user HTML on a public page means sanitising
  -- arbitrary markup, which is hard to get right; Markdown with raw HTML
  -- disabled sidesteps that entirely.
  body          TEXT    NOT NULL,
  cover_url     TEXT,
  category      TEXT    NOT NULL DEFAULT 'tin-tuc'
                  CHECK (category IN ('tin-tuc', 'thong-bao', 'su-kien')),
  status        TEXT    NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PUBLISHED')),
  -- Set when first published. Drives ordering and the displayed date, so it is
  -- separate from created_at: a draft written in June and published in August
  -- should read as August.
  published_at  TEXT,
  author_id     INTEGER NOT NULL REFERENCES members (id),
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- The public listing: published only, newest first, optionally by category.
CREATE INDEX idx_posts_public ON posts (status, published_at DESC);
CREATE INDEX idx_posts_category ON posts (category, status, published_at DESC);
