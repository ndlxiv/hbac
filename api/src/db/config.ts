import type { ConfigEntry, Settings } from '@hbac/contract';

/**
 * Runtime configuration, still a key/value table.
 *
 * Kept as data rather than code on purpose: an operator changes the reminder
 * threshold or the club name without a deploy, exactly as they could when it
 * was a sheet.
 */

export const DEFAULTS: Record<string, string> = {
  CLUB_NAME: 'HBAC',
  REMINDER_DAYS_THRESHOLD: '2',
  AUTO_REMINDER_TIME: '9',
  MAX_REMINDERS: '3',
  PUBLIC_APP_URL: 'https://hbac.io.vn/',
  AUTO_REMINDER_ENABLED: 'false',
  ADMIN_REPORT_ENABLED: 'false',
  // The automatic jobs' hours and rhythm (Plan X1), Vietnam time. Until saved,
  // the hours the fixed crons used before: 09:00 and 20:00.
  REMINDER_REPEAT_DAYS: '1',
  ADMIN_REPORT_TIME: '20',
  TASK_REMINDER_ENABLED: 'true',
  TASK_REMINDER_TIME: '9',
  TASK_REMINDER_DAYS_BEFORE: '1',
  // Plan DI F: the event reminder mail, off until the club turns it on.
  EVENT_REMINDER_ENABLED: 'false',
  EVENT_REMINDER_TIME: '20',
  EVENT_REMINDER_DAYS_BEFORE: '1',
  MAIL_PROVIDER: 'smtp',
};

/**
 * Only these keys are ever sent to a client.
 *
 * An allowlist, not a denylist: a new key is private by default, so adding a
 * secret to this table cannot leak it by forgetting to exclude it.
 */
const CLIENT_SAFE = new Set([
  'CLUB_NAME',
  'REMINDER_DAYS_THRESHOLD',
  'AUTO_REMINDER_TIME',
  'MAX_REMINDERS',
  'PUBLIC_APP_URL',
  // The jobs' switches and hours: nothing private, and the settings screen reads them from here.
  'AUTO_REMINDER_ENABLED',
  'REMINDER_REPEAT_DAYS',
  'ADMIN_REPORT_ENABLED',
  'ADMIN_REPORT_TIME',
  // Which notifications also go by mail (Plan CL 3): kind names only.
  'MAIL_NOTIFY_KINDS',
  // The system's own sender: an account number and a display name, nothing secret.
  'MAIL_SYSTEM_ACCOUNT',
  'MAIL_SYSTEM_FROM_NAME',
  // Plan CL 5: whether campaigns wait for an approver.
  'MAIL_APPROVAL_REQUIRED',
  'TASK_REMINDER_ENABLED',
  'TASK_REMINDER_TIME',
  'TASK_REMINDER_DAYS_BEFORE',
  'EVENT_REMINDER_ENABLED',
  'EVENT_REMINDER_TIME',
  'EVENT_REMINDER_DAYS_BEFORE',
]);

export async function loadConfig(db: D1Database): Promise<Map<string, string>> {
  const { results } = await db.prepare('SELECT key, value FROM system_config').all<{ key: string; value: string }>();
  const map = new Map(Object.entries(DEFAULTS));
  for (const r of results) map.set(r.key, r.value);
  return map;
}

export async function getConfigValue(db: D1Database, key: string, fallback = ''): Promise<string> {
  const row = await db.prepare('SELECT value FROM system_config WHERE key = ?').bind(key).first<{ value: string }>();
  return row?.value ?? DEFAULTS[key] ?? fallback;
}

export async function setConfigValue(db: D1Database, key: string, value: string): Promise<void> {
  await db
    .prepare('INSERT INTO system_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .bind(key, String(value))
    .run();
}

export async function getSettings(db: D1Database): Promise<Settings> {
  const cfg = await loadConfig(db);
  const configs: ConfigEntry[] = [...cfg.entries()]
    .filter(([k]) => CLIENT_SAFE.has(k))
    .map(([key, value]) => ({ key, value }));

  return {
    configs,
    triggers: {
      autoReminder: cfg.get('AUTO_REMINDER_ENABLED') === 'true',
      adminReport: cfg.get('ADMIN_REPORT_ENABLED') === 'true',
    },
  };
}
