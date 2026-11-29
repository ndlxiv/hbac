-- Plan DG, part A (29/11/2026): every permission in one role outside the core (Quản trị viên, Ban Chủ nhiệm, Thủ quỹ).
-- Roles are found by their name and only when they are not the system role; a club that renamed one keeps it as it is.
-- Nobody is taken off a role and no role is deleted: two are renamed (same id, so their holders keep them) and the
-- permissions of the named roles are set. A line in the log says what changed and how many people hold each role.

-- The log first, while the old names and permissions can still be counted.
INSERT INTO system_log (level, action, details, actor)
SELECT 'INFO', 'ROLE_PERMISSIONS_CHANGED',
  'Plan DG: ' || group_concat(r.name || ' (' || (SELECT COUNT(*) FROM member_roles mr WHERE mr.role_id = r.id) || ' người)', ', '),
  'Migration 0066'
FROM roles r
WHERE r.is_system = 0 AND r.name IN ('Ban Chủ nhiệm', 'Thủ quỹ', 'Biên tập trang công khai', 'Phụ trách sự kiện', 'Phụ trách chuyên môn', 'Gửi mail');

-- "Trang công khai" is no longer edited on the web (Plan CJ): the role posts articles only.
UPDATE roles SET name = 'Đăng bài', description = 'Viết, sửa, đăng và gỡ bài trên trang tin. Gán cho vài người cụ thể.'
WHERE name = 'Biên tập trang công khai' AND is_system = 0 AND NOT EXISTS (SELECT 1 FROM roles WHERE name = 'Đăng bài');
-- Documents only: events have their own role.
UPDATE roles SET name = 'Phụ trách tài liệu', description = 'Tài liệu: quy trình, hướng dẫn, biểu mẫu, quy định.'
WHERE name = 'Phụ trách chuyên môn' AND is_system = 0 AND NOT EXISTS (SELECT 1 FROM roles WHERE name = 'Phụ trách tài liệu');

-- Đăng bài: articles only (mail moves to Gửi mail).
DELETE FROM role_permissions WHERE permission != 'posts.manage'
  AND role_id IN (SELECT id FROM roles WHERE name = 'Đăng bài' AND is_system = 0);
INSERT OR IGNORE INTO role_permissions (role_id, permission) SELECT id, 'posts.manage' FROM roles WHERE name = 'Đăng bài' AND is_system = 0;

-- Phụ trách sự kiện: events and check-in only.
DELETE FROM role_permissions WHERE permission != 'events.manage'
  AND role_id IN (SELECT id FROM roles WHERE name = 'Phụ trách sự kiện' AND is_system = 0);
INSERT OR IGNORE INTO role_permissions (role_id, permission) SELECT id, 'events.manage' FROM roles WHERE name = 'Phụ trách sự kiện' AND is_system = 0;
UPDATE roles SET description = 'Sự kiện, buổi đào tạo, điểm danh QR.' WHERE name = 'Phụ trách sự kiện' AND is_system = 0;

-- Phụ trách tài liệu: documents only.
DELETE FROM role_permissions WHERE permission != 'docs.manage'
  AND role_id IN (SELECT id FROM roles WHERE name = 'Phụ trách tài liệu' AND is_system = 0);
INSERT OR IGNORE INTO role_permissions (role_id, permission) SELECT id, 'docs.manage' FROM roles WHERE name = 'Phụ trách tài liệu' AND is_system = 0;

-- Gửi mail: the one role that sends mail outside the core.
DELETE FROM role_permissions WHERE permission != 'mail.campaigns'
  AND role_id IN (SELECT id FROM roles WHERE name = 'Gửi mail' AND is_system = 0);
INSERT OR IGNORE INTO role_permissions (role_id, permission) SELECT id, 'mail.campaigns' FROM roles WHERE name = 'Gửi mail' AND is_system = 0;

-- Ban Chủ nhiệm reads the whole club's statistics, so its own Ban's is nothing more.
DELETE FROM role_permissions WHERE permission = 'reports.team'
  AND role_id IN (SELECT id FROM roles WHERE name = 'Ban Chủ nhiệm' AND is_system = 0);

-- Thủ quỹ sees every khoản of the club ("Toàn CLB" in Thu/Chi).
INSERT OR IGNORE INTO role_permissions (role_id, permission) SELECT id, 'bills.viewAll' FROM roles WHERE name = 'Thủ quỹ' AND is_system = 0;
