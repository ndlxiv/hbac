-- Default runtime configuration. Mirrors CONFIG.DEFAULT_CONFIG from the old
-- Apps Script backend so behaviour is unchanged on day one.
INSERT INTO system_config (key, value) VALUES
  ('CLUB_NAME',               'HBAC'),
  ('REMINDER_DAYS_THRESHOLD', '2'),
  ('AUTO_REMINDER_TIME',      '9'),
  -- 0 = unlimited.
  ('MAX_REMINDERS',           '3'),
  ('PUBLIC_APP_URL',          'https://hbac-finance.pages.dev/'),
  ('AUTO_REMINDER_ENABLED',   'false'),
  ('ADMIN_REPORT_ENABLED',    'false'),
  -- Which MailProvider implementation handles delivery.
  ('MAIL_PROVIDER',           'smtp');
