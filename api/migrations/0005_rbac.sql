-- Roles and permissions, replacing the two-value members.role.
--
-- Permissions are a fixed catalogue in code (shared/contract/src/permissions.ts):
-- a permission only means something if some code checks it. What admins compose
-- is ROLES — named bundles of permissions — and which members hold them. A
-- member may hold several roles; what they may do is the union.
--
-- members.role is left in place but no longer read. Dropping it means
-- rebuilding `members`, which bills and splits reference; not worth the risk
-- in the same change. A later migration removes it.

CREATE TABLE roles (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  description  TEXT    NOT NULL DEFAULT '',
  -- The built-in administrator role. It holds EVERY permission, computed from
  -- the catalogue rather than stored, so a permission added later is covered
  -- without a data migration. It cannot be deleted or narrowed.
  is_system    INTEGER NOT NULL DEFAULT 0 CHECK (is_system IN (0, 1)),
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- At most one system role.
CREATE UNIQUE INDEX idx_roles_single_system ON roles (is_system) WHERE is_system = 1;

CREATE TABLE role_permissions (
  role_id     INTEGER NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
  permission  TEXT    NOT NULL,
  PRIMARY KEY (role_id, permission)
);

CREATE TABLE member_roles (
  member_id  INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  role_id    INTEGER NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
  PRIMARY KEY (member_id, role_id)
);

-- "Who holds this role" — the lockout check and the member count per role.
CREATE INDEX idx_member_roles_role ON member_roles (role_id);

INSERT INTO roles (name, description, is_system)
VALUES ('Quản trị viên', 'Toàn quyền. Vai trò hệ thống: không xoá và không bớt quyền được.', 1);

-- Every existing admin becomes a Quản trị viên, so nobody loses access.
INSERT INTO member_roles (member_id, role_id)
SELECT id, (SELECT id FROM roles WHERE is_system = 1) FROM members WHERE role = 'admin';

-- Two starter roles. Ordinary roles: admins may edit or delete them.
INSERT INTO roles (name, description) VALUES
  ('Thủ quỹ', 'Duyệt bill và theo dõi công nợ của CLB.'),
  ('Ban truyền thông', 'Viết bài cho trang công khai và gửi thông báo.');

INSERT INTO role_permissions (role_id, permission)
SELECT id, 'bills.approve' FROM roles WHERE name = 'Thủ quỹ'
UNION ALL SELECT id, 'reports.view' FROM roles WHERE name = 'Thủ quỹ'
UNION ALL SELECT id, 'posts.manage' FROM roles WHERE name = 'Ban truyền thông'
UNION ALL SELECT id, 'notifications.send' FROM roles WHERE name = 'Ban truyền thông';
