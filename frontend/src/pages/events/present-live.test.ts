import type { PresentState } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { applyLive, applyToReport, keepAliveMs, mergeSnapshot, parseLive, reconnectDelay } from './present-live';

const line = (memberId: string, fullName = `Người ${memberId}`) => ({ memberId, fullName, checkedInAt: '2026-09-28T12:00:00.000Z', late: false });
const state = (ids: string[]): PresentState => ({ code: 'c', checkedInCount: ids.length, expectedCount: 10, recent: ids.map((i) => line(i)), liveTicket: 't' });

describe('applyLive', () => {
  it('puts a new check-in on top and counts it', () => {
    const s = applyLive(state(['1']), { type: 'checkin', ...line('2') });
    expect(s.recent.map((r) => r.memberId)).toEqual(['2', '1']);
    expect(s.checkedInCount).toBe(2);
  });
  it('leaves the list alone on a refresh (the screen fetches a new code instead)', () => {
    const s = state(['1']);
    expect(applyLive(s, { type: 'refresh' })).toBe(s);
  });
  it('ignores the same check-in twice', () => {
    const s = state(['1']);
    expect(applyLive(s, { type: 'checkin', ...line('1') })).toBe(s);
  });
  it('removes an undone check-in, and ignores one it never had', () => {
    const s = applyLive(state(['1', '2']), { type: 'undo', memberId: '1' });
    expect(s.recent.map((r) => r.memberId)).toEqual(['2']);
    expect(s.checkedInCount).toBe(1);
    expect(applyLive(s, { type: 'undo', memberId: '9' })).toBe(s);
  });
});

describe('mergeSnapshot', () => {
  it('keeps a name pushed while the keep-alive was on its way', () => {
    const merged = mergeSnapshot(state(['1']), [{ type: 'checkin', ...line('2') }]);
    expect(merged.recent.map((r) => r.memberId)).toEqual(['2', '1']);
  });
  it('does not double a name the snapshot already has', () => {
    expect(mergeSnapshot(state(['2', '1']), [{ type: 'checkin', ...line('2') }]).checkedInCount).toBe(2);
  });
});

describe('channel housekeeping', () => {
  it('backs off 1, 2, 4… up to 30 s', () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(reconnectDelay)).toEqual([1000, 2000, 4000, 8000, 16000, 30000, 30000]);
  });
  it('keeps the code alive well inside its 30 s life either way', () => {
    expect(keepAliveMs(true)).toBeLessThan(30_000);
    expect(keepAliveMs(false)).toBe(5000);
  });
  it('accepts only well-formed messages', () => {
    expect(parseLive('pong')).toBeNull();
    expect(parseLive('{bad')).toBeNull();
    expect(parseLive(JSON.stringify({ type: 'checkin', memberId: 1 }))).toBeNull();
    expect(parseLive(JSON.stringify({ type: 'drop-table' }))).toBeNull();
    expect(parseLive(JSON.stringify({ type: 'undo', memberId: '3' }))).toEqual({ type: 'undo', memberId: '3' });
    expect(parseLive(JSON.stringify({ type: 'refresh' }))).toEqual({ type: 'refresh' });
    expect(parseLive(JSON.stringify({ type: 'checkin', ...line('4'), extra: 'x' }))).toEqual({ type: 'checkin', ...line('4') });
  });
});

describe('applyToReport (Plan AE 4.2)', () => {
  const detail = {
    event: {} as never,
    rows: [
      { memberId: '1', fullName: 'An', genName: null, status: 'absent' as const, checkedInAt: null, method: null },
      { memberId: '2', fullName: 'Bình', genName: null, status: 'present' as const, checkedInAt: '2026-09-29T19:01:00+07:00', method: 'qr' as const },
    ],
  };
  it('marks a pushed check-in present or late at once, and an undo absent', () => {
    const late = applyToReport(detail, { type: 'checkin', memberId: '1', fullName: 'An', checkedInAt: '2026-09-29T19:20:00+07:00', late: true })!;
    expect(late.rows[0]).toMatchObject({ status: 'late', checkedInAt: '2026-09-29T19:20:00+07:00', method: 'qr' });
    const undone = applyToReport(late, { type: 'undo', memberId: '1' })!;
    expect(undone.rows[0]).toMatchObject({ status: 'absent', checkedInAt: null, method: null });
  });
  it('changes nothing for a repeat, and asks for a reload when it cannot place the message', () => {
    expect(applyToReport(detail, { type: 'checkin', memberId: '2', fullName: 'Bình', checkedInAt: '2026-09-29T19:05:00+07:00', late: false })).toBe(detail);
    expect(applyToReport(detail, { type: 'checkin', memberId: '9', fullName: 'Người lạ', checkedInAt: '2026-09-29T19:05:00+07:00', late: false })).toBeNull();
    expect(applyToReport(detail, { type: 'refresh' })).toBeNull();
  });
});
