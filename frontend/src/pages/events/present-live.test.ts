import type { PresentState } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { applyLive, keepAliveMs, mergeSnapshot, parseLive, reconnectDelay } from './present-live';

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
