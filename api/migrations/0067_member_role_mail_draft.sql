-- Plan DG, part B (29/11/2026): a role every current member holds, Thành viên, with mail.draft (write a campaign and send
-- it for approval); mail.approve folds into mail.campaigns, which now approves and sends what others wrote; a sent
-- campaign is shown to every member unless someone with mail.campaigns hides it.

-- A sent campaign is read by every member (subject, words, when, how many; never its recipients) unless hidden.
ALTER TABLE mail_campaigns ADD COLUMN hidden_from_members INTEGER NOT NULL DEFAULT 0 CHECK (hidden_from_members IN (0, 1));

-- mail.approve is gone from the catalogue: a role that approved now holds mail.campaigns, which approves (and sends).
INSERT OR IGNORE INTO role_permissions (role_id, permission) SELECT role_id, 'mail.campaigns' FROM role_permissions WHERE permission = 'mail.approve';
DELETE FROM role_permissions WHERE permission = 'mail.approve';

-- Thành viên: every current member, the first role of everyone who joins after.
INSERT INTO roles (name, description)
SELECT 'Thành viên', 'Mọi thành viên hiện tại: soạn đợt gửi mail và gửi lên duyệt. Tự gán khi có người mới, mất khi rời CLB.'
WHERE NOT EXISTS (SELECT 1 FROM roles WHERE name = 'Thành viên');
INSERT OR IGNORE INTO role_permissions (role_id, permission) SELECT id, 'mail.draft' FROM roles WHERE name = 'Thành viên' AND is_system = 0;
-- The app finds the role by this key, so renaming it on the web changes nothing.
INSERT INTO system_config (key, value)
SELECT 'MEMBER_ROLE_ID', CAST(id AS TEXT) FROM roles WHERE name = 'Thành viên' AND is_system = 0
ON CONFLICT(key) DO NOTHING;

-- Given to every current member, and written in their history as a grant of the current gen, as the wizard writes one.
INSERT INTO role_history (member_id, role_id, role_name, gen_id, action)
SELECT m.id, r.id, r.name, (SELECT id FROM generations WHERE status = 'current'), 'grant'
FROM members m JOIN roles r ON r.name = 'Thành viên' AND r.is_system = 0
WHERE m.active = 1 AND m.status = 'active'
  AND NOT EXISTS (SELECT 1 FROM member_roles mr WHERE mr.member_id = m.id AND mr.role_id = r.id);
INSERT OR IGNORE INTO member_roles (member_id, role_id)
SELECT m.id, r.id FROM members m JOIN roles r ON r.name = 'Thành viên' AND r.is_system = 0
WHERE m.active = 1 AND m.status = 'active';
