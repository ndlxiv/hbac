-- Plan CJ (27/11/2026): the public pages' words are fixed in the code (shared/contract/src/site-content-data.ts, taken
-- from what production showed that day), so they are no longer edited on the web. The permission that edited them goes
-- from every role, and its table with it. A copy of the table was exported before this ran on production.
DELETE FROM role_permissions WHERE permission = 'site.manage';
DROP TABLE IF EXISTS site_content;
