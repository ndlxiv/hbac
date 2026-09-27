-- Club documents: processes, forms, guides, rules (Plan S, 28/09/2026).
--
-- Members only, never public: nothing under /public reads this table, and it
-- is not in the sitemap. Every current member reads a document unless it is
-- limited to some roles (doc_reader_roles). Holders of `docs.manage` create,
-- edit and delete any document; holders of a role in doc_editor_roles edit
-- that one document's content.
-- Links are stored as JSON [{url, title}], https only, validated on write.
CREATE TABLE docs (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  -- Made from the title once and kept: shared links must not break when the title changes.
  slug         TEXT    NOT NULL UNIQUE,
  title        TEXT    NOT NULL,
  category     TEXT    NOT NULL DEFAULT 'process' CHECK (category IN ('process', 'form', 'guide', 'rule', 'other')),
  summary      TEXT    NOT NULL DEFAULT '',
  body         TEXT    NOT NULL DEFAULT '',
  links        TEXT    NOT NULL DEFAULT '[]',
  pinned       INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  -- Title, summary and body without diacritics, lower case: what the search box matches.
  search_text  TEXT    NOT NULL DEFAULT '',
  created_by   INTEGER NOT NULL REFERENCES members (id),
  created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_by   INTEGER NOT NULL REFERENCES members (id),
  updated_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE doc_editor_roles (
  doc_id   INTEGER NOT NULL REFERENCES docs (id) ON DELETE CASCADE,
  role_id  INTEGER NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
  PRIMARY KEY (doc_id, role_id)
);

-- No rows: every current member reads it. Some rows: only holders of those roles
-- (and its editors, and docs.manage); anyone else is told it does not exist.
CREATE TABLE doc_reader_roles (
  doc_id   INTEGER NOT NULL REFERENCES docs (id) ON DELETE CASCADE,
  role_id  INTEGER NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
  PRIMARY KEY (doc_id, role_id)
);
