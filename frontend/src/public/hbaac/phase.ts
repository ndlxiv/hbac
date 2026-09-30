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

/** The pill in the banner: what a visitor needs to know first. None once the season is over. */
export function phaseLabel(c: Pick<CompetitionContent, 'opensAt' | 'closesAt' | 'season'>, phase: HbaacPhase, now: number): string {
  switch (phase) {
    case 'before':
      return `Sắp mở đăng ký · từ ${vnDate(c.opensAt)}`;
    case 'open':
      return `Đang mở đơn · ${timeLeft(vnTime(c.closesAt) - now)}`;
    case 'running':
      return 'Đã đóng đơn · các vòng thi đang diễn ra';
    case 'over':
      return '';
  }
}

export type HbaacPart =
  | 'about' | 'register' | 'agenda' | 'finalists' | 'recap' | 'moments' | 'prizes' | 'judges' | 'partners' | 'sponsors' | 'faq';

/**
 * The page's parts, in the order the phase calls for, leaving out those with
 * nothing to show. The page renders exactly these; the header links only to
 * these, so no menu entry points at a part that is not there.
 */
export function hbaacLayout(c: CompetitionContent, phase: HbaacPhase): HbaacPart[] {
  const has: Record<HbaacPart, boolean> = {
    about: c.photos.length > 0 || Boolean(c.intro) || c.stats.length > 0,
    register: phase === 'open',
    agenda: c.highlights.length > 0,
    finalists: c.finalists.length > 0,
    recap: Boolean(c.recapVideoUrl),
    moments: c.moments.length > 0,
    prizes: c.prizes.length > 0,
    judges: c.judges.length > 0 || Boolean(c.training.title),
    partners: c.organizers.length > 0 || c.patrons.length > 0,
    sponsors: c.sponsorTiers.length > 0,
    faq: c.faq.length > 0 || Boolean(c.contact.mailbox || c.contact.fanpageUrl),
  };
  // As in the mock: while sign-ups are open, the form and the sponsors follow the
  // introduction; once the season is over, the closing band with the recap, the
  // finalists and the moments take their place. The rest is the same every time.
  const rest: HbaacPart[] = ['agenda', 'prizes', 'partners', 'judges'];
  const order: HbaacPart[] =
    phase === 'over'
      ? ['about', 'recap', 'finalists', 'moments', ...rest, 'sponsors']
      : phase === 'running'
        ? ['about', 'finalists', ...rest, 'sponsors', 'recap']
        : ['about', 'register', 'sponsors', ...rest, 'recap'];
  const all: HbaacPart[] = [...order, 'faq'];
  return all.filter((p) => has[p]);
}
