import { describe, expect, it } from 'vitest';
import { HOURLY_CRON, MAIL_CRON, jobsDue, remindGapHours, taskDueTitle, vnHour } from '../src/domain/schedule';
import { sanitizeSettings } from '../src/domain/settings';
import { readFileSync } from 'node:fs';

const cfg = (o: Record<string, string>) => new Map(Object.entries(o));
const ON = { AUTO_REMINDER_ENABLED: 'true', AUTO_REMINDER_TIME: '9', ADMIN_REPORT_ENABLED: 'true', ADMIN_REPORT_TIME: '20', TASK_REMINDER_ENABLED: 'true', TASK_REMINDER_TIME: '9' };

describe('vnHour', () => {
  it('is the hour in Vietnam, whatever the UTC day', () => {
    expect(vnHour(Date.UTC(2026, 8, 28, 2, 0))).toBe(9);
    expect(vnHour(Date.UTC(2026, 8, 28, 17, 30))).toBe(0); // 00:30 the next day in Vietnam
    expect(vnHour(Date.UTC(2026, 8, 28, 13, 59))).toBe(20);
  });
});

describe('jobsDue', () => {
  it('runs each switched-on job at its own hour', () => {
    expect(jobsDue(9, cfg(ON))).toEqual(['reminder', 'tasks']);
    expect(jobsDue(20, cfg(ON))).toEqual(['digest']);
    expect(jobsDue(10, cfg(ON))).toEqual([]);
  });
  it('skips a job switched off, and one whose hour is missing or broken', () => {
    expect(jobsDue(9, cfg({ ...ON, AUTO_REMINDER_ENABLED: 'false' }))).toEqual(['tasks']);
    expect(jobsDue(9, cfg({ ...ON, TASK_REMINDER_TIME: '' }))).toEqual(['reminder']);
    expect(jobsDue(9, cfg({ ...ON, TASK_REMINDER_TIME: '9.0' }))).toEqual(['reminder']);
  });
  it('the Worker has exactly the crons the runner understands: hourly jobs, five-minute mail', () => {
    const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
    const crons = [...toml.matchAll(/^crons = (\[.*\])$/gm)].map((m) => JSON.parse(m[1]!));
    expect(crons.length).toBe(2); // production and staging
    for (const c of crons) expect(c).toEqual([HOURLY_CRON, MAIL_CRON]);
  });
});

describe('remindGapHours', () => {
  it('waits the chosen days less 4 hours; 1 day is the 20 hours the sweep always waited', () => {
    expect(remindGapHours(1)).toBe(20);
    expect(remindGapHours(3)).toBe(68);
    expect(remindGapHours(0)).toBe(20);
    expect(remindGapHours(Number.NaN)).toBe(20);
  });
});

describe('taskDueTitle', () => {
  it('says how far off the due date is', () => {
    expect(taskDueTitle('Báo cáo', 0)).toBe('Hạn hôm nay: Báo cáo');
    expect(taskDueTitle('Báo cáo', 1)).toBe('Hạn ngày mai: Báo cáo');
    expect(taskDueTitle('Báo cáo', 3)).toBe('Còn 3 ngày đến hạn: Báo cáo');
  });
});

describe('sanitizeSettings, automatic jobs', () => {
  it('takes the switches, hours and rhythm', () => {
    expect(sanitizeSettings({ AUTO_REMINDER_ENABLED: true, AUTO_REMINDER_TIME: '7', REMINDER_REPEAT_DAYS: '3', ADMIN_REPORT_ENABLED: 'false', ADMIN_REPORT_TIME: 21, TASK_REMINDER_ENABLED: 'true', TASK_REMINDER_TIME: '8', TASK_REMINDER_DAYS_BEFORE: '0' })).toEqual([
      ['AUTO_REMINDER_ENABLED', 'true'], ['AUTO_REMINDER_TIME', '7'], ['REMINDER_REPEAT_DAYS', '3'], ['ADMIN_REPORT_ENABLED', 'false'],
      ['ADMIN_REPORT_TIME', '21'], ['TASK_REMINDER_ENABLED', 'true'], ['TASK_REMINDER_TIME', '8'], ['TASK_REMINDER_DAYS_BEFORE', '0'],
    ]);
  });
  it('refuses hours off the clock, a zero repeat and a switch that is not on or off', () => {
    expect(() => sanitizeSettings({ AUTO_REMINDER_TIME: '24' })).toThrow();
    expect(() => sanitizeSettings({ ADMIN_REPORT_TIME: '-1' })).toThrow();
    expect(() => sanitizeSettings({ REMINDER_REPEAT_DAYS: '0' })).toThrow();
    expect(() => sanitizeSettings({ TASK_REMINDER_DAYS_BEFORE: '15' })).toThrow();
    expect(() => sanitizeSettings({ TASK_REMINDER_ENABLED: 'yes' })).toThrow();
  });
});

describe('the mail queue and the forms every minute (Plan CI)', () => {
  it('runs each minute', () => {
    expect(MAIL_CRON).toBe('* * * * *');
  });
});
