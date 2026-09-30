-- Plan AL (decided 30/09/2026): the role "Ban truyền thông" carries the rights
-- to write articles, edit the public pages and send announcements. Its name
-- read like the Ban (team) Truyền thông, which carries no right at all, so it is
-- renamed after what it lets one do. Left alone if the club already renamed it,
-- or already has a role with the new name.
UPDATE roles SET name = 'Biên tập trang công khai'
WHERE name = 'Ban truyền thông' AND is_system = 0
  AND NOT EXISTS (SELECT 1 FROM roles WHERE name = 'Biên tập trang công khai');
