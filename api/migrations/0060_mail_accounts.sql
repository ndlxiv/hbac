-- Keep each account number so its campaigns and rolling usage stay attached.
CREATE TABLE mail_accounts (
  id INTEGER PRIMARY KEY CHECK (id BETWEEN 1 AND 6),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  provider TEXT NOT NULL DEFAULT '',
  from_address TEXT NOT NULL DEFAULT '',
  from_name TEXT NOT NULL DEFAULT '',
  smtp_host TEXT NOT NULL DEFAULT '',
  smtp_port TEXT NOT NULL DEFAULT '',
  smtp_user TEXT NOT NULL DEFAULT '',
  smtp_password_enc TEXT NOT NULL DEFAULT '',
  resend_api_key_enc TEXT NOT NULL DEFAULT '',
  daily_budget TEXT NOT NULL DEFAULT ''
);

WITH slots(id, suffix) AS (VALUES (1, ''), (2, '_2'), (3, '_3'), (4, '_4'), (5, '_5'), (6, '_6'))
INSERT INTO mail_accounts (id, enabled, provider, from_address, from_name, smtp_host, smtp_port, smtp_user, smtp_password_enc, resend_api_key_enc, daily_budget)
SELECT id,
  CASE WHEN (SELECT value FROM system_config WHERE key = 'MAIL_ACCOUNT_ENABLED_' || id) = '0' THEN 0 ELSE 1 END,
  COALESCE((SELECT value FROM system_config WHERE key = 'MAIL_PROVIDER' || suffix), ''),
  COALESCE((SELECT value FROM system_config WHERE key = 'MAIL_FROM_ADDRESS' || suffix), ''),
  COALESCE((SELECT value FROM system_config WHERE key = 'MAIL_FROM_NAME' || suffix), ''),
  COALESCE((SELECT value FROM system_config WHERE key = 'SMTP_HOST' || suffix), ''),
  COALESCE((SELECT value FROM system_config WHERE key = 'SMTP_PORT' || suffix), ''),
  COALESCE((SELECT value FROM system_config WHERE key = 'SMTP_USER' || suffix), ''),
  COALESCE((SELECT value FROM system_config WHERE key = 'SMTP_PASSWORD_ENC' || suffix), ''),
  COALESCE((SELECT value FROM system_config WHERE key = 'RESEND_API_KEY_ENC' || suffix), ''),
  COALESCE((SELECT value FROM system_config WHERE key = 'MAIL_DAILY_BUDGET' || suffix), '')
FROM slots
WHERE EXISTS (SELECT 1 FROM system_config WHERE key = 'MAIL_FROM_ADDRESS' || suffix AND trim(value) <> '');
