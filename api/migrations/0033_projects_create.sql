-- Plan AS (decided 01/10/2026): creating a project is its own permission,
-- projects.create, so the leads of a Ban can start projects without managing
-- everyone else's (tasks.manage). Every role that could create projects before
-- keeps doing so.
INSERT OR IGNORE INTO role_permissions (role_id, permission)
  SELECT role_id, 'projects.create' FROM role_permissions WHERE permission = 'tasks.manage';
