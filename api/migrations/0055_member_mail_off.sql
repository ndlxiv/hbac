-- Plan CL 3, part 4: the groups of notifications a member does not want by mail (Cài đặt → Thông báo), joined by
-- commas: money, tasks, roles, club. Empty: every kind the club mails.
ALTER TABLE members ADD COLUMN mail_off TEXT NOT NULL DEFAULT '';
