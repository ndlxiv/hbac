import { vnTime } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { hbaacPhase, phaseLabel, timeLeft, vnClock, vnDate } from './phase';

const season = {
  season: '2026',
  opensAt: '2026-05-01T00:00',
  closesAt: '2026-05-16T23:59',
  timeline: [
    { title: 'Mở đơn', at: '2026-05-01T00:00' },
    { title: 'Vòng 2', at: '2026-05-17T20:00' },
    { title: 'Chung kết', at: '2026-05-29T18:00' },
  ],
};
const at = (s: string) => vnTime(s);

describe('hbaacPhase', () => {
  it.each([
    ['2026-04-30T23:59', 'before'],
    ['2026-05-01T00:00', 'open'],
    ['2026-05-16T23:59', 'open'],
    ['2026-05-17T00:00', 'running'],
    ['2026-05-29T17:59', 'running'],
    ['2026-05-29T18:00', 'over'],
  ])('at %s → %s', (now, want) => {
    expect(hbaacPhase(season, at(now))).toBe(want);
  });
});

describe('the banner pill', () => {
  it('counts down while the form is open', () => {
    expect(phaseLabel(season, 'open', at('2026-05-13T23:59'))).toBe('Đang mở đơn · còn 3 ngày');
    expect(phaseLabel(season, 'open', at('2026-05-16T20:00'))).toBe('Đang mở đơn · còn 4 giờ');
  });
  it('says when it opens, and when it is over', () => {
    expect(phaseLabel(season, 'before', 0)).toBe('Sắp mở đăng ký · từ 01/05/2026');
    expect(phaseLabel(season, 'over', 0)).toBe('Mùa 2026 đã khép lại');
  });
  it('rounds time left to the nearest unit', () => {
    expect(timeLeft(30 * 60_000)).toBe('còn dưới 1 giờ');
  });
});

describe('dates read from the wall-clock string', () => {
  it('formats a day and an hour, and hides midnight', () => {
    expect(vnDate('2026-05-29T18:00')).toBe('29/05/2026');
    expect(vnClock('2026-05-29T18:00')).toBe('18:00');
    expect(vnClock('2026-05-01T00:00')).toBe('');
  });
});
