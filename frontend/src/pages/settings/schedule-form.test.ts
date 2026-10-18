import { describe, expect, it } from 'vitest';
import { formatRun, scheduleChanges, scheduleForm } from './schedule-form';

describe('scheduleForm', () => {
  it('reads saved values and falls back to the server defaults', () => {
    const f = scheduleForm([{ key: 'AUTO_REMINDER_ENABLED', value: 'true' }, { key: 'AUTO_REMINDER_TIME', value: 7 }, { key: 'TASK_REMINDER_ENABLED', value: 'false' }]);
    expect(f.reminderOn).toBe(true);
    expect(f.reminderHour).toBe('7');
    expect(f.tasksOn).toBe(false);
    expect(f.digestHour).toBe('20');
    expect(f.reminderEvery).toBe('1');
  });
});

describe('scheduleChanges', () => {
  it('sends only what changed, under the server keys', () => {
    const saved = scheduleForm([]);
    expect(scheduleChanges(saved, saved)).toEqual({});
    expect(scheduleChanges(saved, { ...saved, digestOn: true, digestHour: '21' })).toEqual({ ADMIN_REPORT_ENABLED: true, ADMIN_REPORT_TIME: '21' });
  });
});

describe('formatRun', () => {
  it('says when a job last ran and what it did', () => {
    expect(formatRun(undefined)).toBe('Chưa chạy lần nào');
    expect(formatRun({ job: 'reminder', at: '2026-09-28T09:00:04+07:00', ok: true, summary: '3 bill, gửi 12 mail' })).toBe('Lần chạy gần nhất: 28/09 09:00 (3 bill, gửi 12 mail)');
    expect(formatRun({ job: 'digest', at: '2026-09-28T20:00:01+07:00', ok: false, summary: 'gửi 2 mail, lỗi 1' })).toContain(', có lỗi)');
  });
});
