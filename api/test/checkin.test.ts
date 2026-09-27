import { describe, expect, it } from 'vitest';
import { PRESENT_TTL_MS, attendanceStatus, codeIsLive, inAudience, newPresentCode, sanitizeEvent } from '../src/domain/checkin';

describe('codeIsLive: the QR works only while it is being shown', () => {
  const now = 1_000_000;
  const stored = { code: 'abc123XYZ', seenMs: now - 5_000 };

  it('accepts the code on screen', () => {
    expect(codeIsLive('abc123XYZ', stored, now)).toBe(true);
  });

  it('refuses once the screen is closed', () => {
    expect(codeIsLive('abc123XYZ', { code: null, seenMs: null }, now)).toBe(false);
  });

  it('refuses once the screen has gone quiet (sleep, lost network)', () => {
    expect(codeIsLive('abc123XYZ', { code: 'abc123XYZ', seenMs: now - PRESENT_TTL_MS - 1 }, now)).toBe(false);
  });

  it('refuses any other code, including an old one', () => {
    expect(codeIsLive('abc123XYy', stored, now)).toBe(false);
    expect(codeIsLive('', stored, now)).toBe(false);
  });

  it('makes long, unguessable, URL-safe codes that differ each time', () => {
    const a = newPresentCode();
    expect(a).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(newPresentCode()).not.toBe(a);
  });
});

describe('attendanceStatus', () => {
  // 19:00 Vietnam time = 12:00 UTC.
  const start = '2026-10-01T19:00';
  const at = (hhmm: string) => Date.parse(`2026-10-01T${hhmm}:00Z`);

  it('is present up to the late mark, late after it', () => {
    expect(attendanceStatus(at('11:50'), start, 15)).toBe('present');
    expect(attendanceStatus(at('12:15'), start, 15)).toBe('present');
    expect(attendanceStatus(at('12:16'), start, 15)).toBe('late');
  });

  it('treats a 0-minute mark as "late from the start"', () => {
    expect(attendanceStatus(at('12:01'), start, 0)).toBe('late');
  });

  it('is absent without a check-in', () => {
    expect(attendanceStatus(null, start, 15)).toBe('absent');
  });
});

describe('inAudience: who is expected', () => {
  const m = { id: 4, status: 'active', active: true, roleIds: [2, 5] };

  it('matches the whole club, a chosen member, a role', () => {
    expect(inAudience({ kind: 'all' }, m)).toBe(true);
    expect(inAudience({ kind: 'members', memberIds: ['4', '9'] }, m)).toBe(true);
    expect(inAudience({ kind: 'members', memberIds: ['9'] }, m)).toBe(false);
    expect(inAudience({ kind: 'roles', roleIds: [5] }, m)).toBe(true);
    expect(inAudience({ kind: 'roles', roleIds: [7] }, m)).toBe(false);
  });

  it('never includes alumni or locked accounts', () => {
    expect(inAudience({ kind: 'all' }, { ...m, status: 'alumni' })).toBe(false);
    expect(inAudience({ kind: 'members', memberIds: ['4'] }, { ...m, active: false })).toBe(false);
  });
});

describe('sanitizeEvent', () => {
  const ok = { title: ' Họp toàn CLB ', location: 'D9-201', startsAt: '2026-10-01T19:00', lateMinutes: 15, audience: { kind: 'all' } };

  it('trims and keeps a valid event, an ordinary event unless told otherwise', () => {
    expect(sanitizeEvent(ok)).toEqual({ ...ok, title: 'Họp toàn CLB', kind: 'event' });
    expect(sanitizeEvent({ ...ok, kind: 'meeting' }).kind).toBe('meeting');
  });

  it.each([
    ['no title', { ...ok, title: ' ' }, 'cần có tên'],
    ['bad start', { ...ok, startsAt: '2026-02-30T19:00' }, 'Giờ bắt đầu'],
    ['negative late mark', { ...ok, lateMinutes: -1 }, 'Mốc tính muộn'],
    ['no audience', { ...ok, audience: { kind: 'roles', roleIds: [] } }, 'vai trò'],
    ['unknown kind', { ...ok, kind: 'party' }, 'Loại sự kiện'],
  ])('refuses %s', (_n, data, msg) => {
    expect(() => sanitizeEvent(data)).toThrow(msg);
  });
});
