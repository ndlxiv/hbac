import { registrationState, timelineState, vnTime, type CompetitionContent } from '@hbac/contract';

/**
 * Where the season stands, which decides what the HBAAC page leads with (Plan AN):
 *
 * - before:  registration not open yet
 * - open:    taking sign-ups: the form and the countdown lead
 * - running: sign-ups closed, rounds still going: finalists, when announced
 * - over:    the last milestone has passed: the recap, results and moments lead
 */
export type HbaacPhase = 'before' | 'open' | 'running' | 'over';

export function hbaacPhase(c: Pick<CompetitionContent, 'opensAt' | 'closesAt' | 'timeline'>, now: number): HbaacPhase {
  const reg = registrationState(c.opensAt, c.closesAt, now);
  if (reg === 'before') return 'before';
  if (reg === 'open') return 'open';
  const states = timelineState(c.timeline, now);
  return states.length > 0 && states.every((s) => s === 'done') ? 'over' : 'running';
}

/** "còn 3 ngày", "còn 5 giờ", "còn dưới 1 giờ", rounded to the nearest unit. */
export function timeLeft(ms: number): string {
  if (ms >= 86_400_000) return `còn ${Math.round(ms / 86_400_000)} ngày`;
  if (ms >= 3_600_000) return `còn ${Math.round(ms / 3_600_000)} giờ`;
  return 'còn dưới 1 giờ';
}

/** 'dd/MM/yyyy' of a Vietnam wall-clock string, read from the string: no zone can shift it. */
export function vnDate(s: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T/.exec(s);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** 'HH:mm' of a Vietnam wall-clock string; '' at midnight (a day, not an hour). */
export function vnClock(s: string): string {
  const m = /T(\d{2}):(\d{2})$/.exec(s);
  return m && `${m[1]}:${m[2]}` !== '00:00' ? `${m[1]}:${m[2]}` : '';
}

/** The pill in the banner: what a visitor needs to know first. */
export function phaseLabel(c: Pick<CompetitionContent, 'opensAt' | 'closesAt' | 'season'>, phase: HbaacPhase, now: number): string {
  switch (phase) {
    case 'before':
      return `Sắp mở đăng ký · từ ${vnDate(c.opensAt)}`;
    case 'open':
      return `Đang mở đơn · ${timeLeft(vnTime(c.closesAt) - now)}`;
    case 'running':
      return 'Đã đóng đơn · các vòng thi đang diễn ra';
    case 'over':
      return `Mùa ${c.season} đã khép lại`;
  }
}
