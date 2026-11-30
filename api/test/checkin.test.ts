import { describe, expect, it } from 'vitest';
import { attendanceStatus, codeIsLive, inAudience, newPresentCode, sanitizeEvent } from '../src/domain/checkin';

describe('codeIsLive: the QR works only while it is being shown', () => {
  const stored = 'abc123XYZ';

  it('accepts the code on screen, however long ago the screen last spoke', () => {
    expect(codeIsLive('abc123XYZ', stored)).toBe(true);
  });

  it('refuses once the screen is closed', () => {
    expect(codeIsLive('abc123XYZ', null)).toBe(false);
  });

  it('refuses any other code, including an old one', () => {
    expect(codeIsLive('abc123XYy', stored)).toBe(false);
    expect(codeIsLive('', stored)).toBe(false);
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
  const m = { id: 4, status: 'active', active: true, roleIds: [2, 5], teamId: null };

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
    expect(sanitizeEvent(ok)).toEqual({ ...ok, title: 'Họp toàn CLB', kind: 'event', endsAt: null, teamId: null, partnerTeamIds: [], remindByMail: false });
    expect(sanitizeEvent({ ...ok, kind: 'meeting' }).kind).toBe('meeting');
    expect(sanitizeEvent({ ...ok, remindByMail: true }).remindByMail).toBe(true);
  });

  it('keeps an end after the start, the leading Ban and the partners apart from it (Plan U)', () => {
    const e = sanitizeEvent({ ...ok, endsAt: '2026-10-01T21:00', teamId: 2, partnerTeamIds: [5, 2, 3, 5] });
    expect(e.endsAt).toBe('2026-10-01T21:00');
    expect(e.teamId).toBe(2);
    expect(e.partnerTeamIds).toEqual([3, 5]);
    expect(() => sanitizeEvent({ ...ok, endsAt: ok.startsAt })).toThrow('sau giờ bắt đầu');
    expect(() => sanitizeEvent({ ...ok, endsAt: 'mai' })).toThrow('Giờ kết thúc');
    expect(() => sanitizeEvent({ ...ok, teamId: 'x' })).toThrow('Ban chủ trì');
    expect(() => sanitizeEvent({ ...ok, partnerTeamIds: Array.from({ length: 11 }, (_, i) => i + 10) })).toThrow('Tối đa 10');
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

describe('advisors and attendance (Plan DI C)', async () => {
  const { withoutExempt, NO_ATTENDANCE_MESSAGE } = await import('../src/domain/checkin');
  it('leaves out the members of a Ban that is not counted, keeping the order', () => {
    expect(withoutExempt([1, 2, 3, 4], new Set([2, 4]))).toEqual([1, 3]);
    expect(withoutExempt([1, 2], new Set())).toEqual([1, 2]);
  });
  it('tells an advisor why', () => {
    expect(NO_ATTENDANCE_MESSAGE).toBe('Ban Cố vấn không cần điểm danh.');
  });
});
