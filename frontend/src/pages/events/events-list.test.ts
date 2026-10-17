import { describe, expect, it } from 'vitest';
import { dateBlock, eventWhen, filterEvents, lateFrom } from './events-list';

const ev = (id: number, startsAt: string, live = false) => ({ id, startsAt, live });
const list = [ev(1, '2026-10-12T09:00'), ev(2, '2026-10-20T18:30'), ev(3, '2026-10-18T14:00'), ev(4, '2026-10-15T19:00', true)];
const now = '2026-10-17T16:00';

describe('filterEvents', () => {
  it('keeps everything for all, in the order given', () => {
    expect(filterEvents(list, 'all', now).map((e) => e.id)).toEqual([1, 2, 3, 4]);
  });
  it('upcoming: not started yet, or on screen now; soonest first', () => {
    expect(filterEvents(list, 'upcoming', now).map((e) => e.id)).toEqual([4, 3, 2]);
  });
  it('past: started and not on screen; most recent first', () => {
    expect(filterEvents(list, 'past', now).map((e) => e.id)).toEqual([1]);
  });
  it('an event starting this very minute is upcoming', () => {
    expect(filterEvents([ev(5, now)], 'upcoming', now)).toHaveLength(1);
  });
});

describe('dateBlock', () => {
  it('reads the month and day from the string itself', () => {
    expect(dateBlock('2026-01-05T08:00')).toEqual({ month: 'TH 1', day: '05' });
    expect(dateBlock('oops')).toEqual({ month: '', day: '' });
  });
});

describe('eventWhen', () => {
  it('names the weekday, the day and the time', () => {
    expect(eventWhen('2026-10-19T18:30')).toBe('Thứ 2, 19/10 · 18:30');
    expect(eventWhen('2026-10-20T18:30')).toBe('Thứ 3, 20/10 · 18:30');
    expect(eventWhen('2026-10-18T14:00')).toBe('Chủ nhật, 18/10 · 14:00');
    expect(eventWhen('2026-10-17T14:00', true)).toBe('Thứ 7, 17/10/2026 · 14:00');
  });
  it('leaves what it cannot read', () => expect(eventWhen('oops')).toBe('oops'));
});

describe('lateFrom', () => {
  it('adds the late mark to the start', () => {
    expect(lateFrom('2026-10-18T14:00', 15)).toBe('14:15');
    expect(lateFrom('2026-10-18T23:50', 15)).toBe('00:05');
  });
});
