-- Plan DG C (29/11/2026): a permission a role adds only for holders who are in a given Ban now, and one-time grants.
-- A Ban still grants nothing by itself (decided 30/09/2026): it only adds to a role someone already holds.

CREATE TABLE role_team_permissions (
  role_id     INTEGER NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
  team_id     INTEGER NOT NULL REFERENCES teams (id) ON DELETE CASCADE,
  permission  TEXT    NOT NULL,
  PRIMARY KEY (role_id, team_id, permission)
);
CREATE INDEX idx_role_team_permissions_team ON role_team_permissions (team_id);

-- One article to write and publish, or one campaign to send without approval. Open while not used, not taken back and
-- not past expires_at; one open grant of each kind a person (the partial index; an expired one is closed before a new one).
CREATE TABLE temp_grants (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id   INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  kind        TEXT    NOT NULL CHECK (kind IN ('post', 'campaign')),
  granted_by  INTEGER REFERENCES members (id),
  created_at  TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  expires_at  TEXT    NOT NULL,
  object_id   INTEGER,
  used_at     TEXT,
  revoked_at  TEXT
);
CREATE UNIQUE INDEX idx_temp_grants_open ON temp_grants (member_id, kind) WHERE used_at IS NULL AND revoked_at IS NULL;

-- Trưởng ban of Truyền thông lends one article, of Đối ngoại & Sự kiện one campaign (decided 29/11/2026).
INSERT OR IGNORE INTO role_team_permissions (role_id, team_id, permission)
SELECT r.id, t.id, 'grants.post' FROM roles r JOIN teams t ON t.name = 'Truyền thông' WHERE r.name = 'Trưởng ban' AND r.is_system = 0;
INSERT OR IGNORE INTO role_team_permissions (role_id, team_id, permission)
SELECT r.id, t.id, 'grants.campaign' FROM roles r JOIN teams t ON t.name = 'Đối ngoại & Sự kiện' WHERE r.name = 'Trưởng ban' AND r.is_system = 0;

-- Ban Chủ nhiệm lends both, to any member.
INSERT OR IGNORE INTO role_permissions (role_id, permission) SELECT id, 'grants.post' FROM roles WHERE name = 'Ban Chủ nhiệm' AND is_system = 0;
INSERT OR IGNORE INTO role_permissions (role_id, permission) SELECT id, 'grants.campaign' FROM roles WHERE name = 'Ban Chủ nhiệm' AND is_system = 0;
