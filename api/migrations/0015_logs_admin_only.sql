-- The system log is for administrators only (decided 27/09/2026): 'logs.view'
-- is no longer grantable to ordinary roles. The code already ignores it on a
-- custom role; this removes the grants so the roles screen tells the truth.
DELETE FROM role_permissions WHERE permission = 'logs.view';
