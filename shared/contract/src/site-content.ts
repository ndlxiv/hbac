import { VN_OFFSET_MS } from './time.js';
/**
 * Editable content of the public site: the landing page and the HBAAC page.
 *
 * Stored in D1 (`site_content`, one JSON document per section), edited by
 * holders of `site.manage`, read anonymously through GET /public/site-content.
 * Only presentation copy lives here — never anything about members.
 *
 * Times are Vietnam wall-clock strings, 'YYYY-MM-DDTHH:mm' (the value an
 * <input type="datetime-local"> produces). Interpreting them always as UTC+7,
 * never in the visitor's own zone, is what keeps "registration closes at
 * 23:59" meaning the same thing on every device.
 */

/** Icons an activity card may use. A fixed set: the page maps each to a component. */
export const ACTIVITY_ICONS = [
  'presentation', 'trophy', 'code', 'users', 'book', 'lightbulb', 'chart', 'handshake', 'calendar', 'rocket',
] as const;
export type ActivityIcon = (typeof ACTIVITY_ICONS)[number];

export interface StatItem {
  value: string;
  label: string;
}

export interface AboutContent {
  /** Exactly three; each position has its own icon. */
  stats: StatItem[];
}

export interface ActivityItem {
  icon: ActivityIcon;
  title: string;
  body: string;
}

export interface ActivitiesContent {
  items: ActivityItem[];
}

export interface TimelineStep {
  title: string;
  /** 'YYYY-MM-DDTHH:mm', Vietnam time. */
  at: string;
  detail?: string;
}

export interface RecruitmentContent {
  /** Off outside the recruiting season: the section and its menu link disappear. */
  enabled: boolean;
  season: string;
  intro: string;
  applyUrl: string;
  opensAt: string;
  closesAt: string;
  steps: TimelineStep[];
  /** What a member gets: cards on the /join page. Up to MAX_BENEFITS; empty hides the part. */
  benefits: Highlight[];
  /** Who the club is looking for: short lines. Up to MAX_AUDIENCE; empty hides the part. */
  audience: string[];
  faq: FaqItem[];
}

export interface Highlight {
  title: string;
  body: string;
}

export interface Prize {
  place: string;
  value: string;
}

export interface FaqItem {
  q: string;
  a: string;
}

/**
 * A picture on the public site is a library key, `img/<hash>.<ext>`
 * (MEDIA_KEY_PATTERN), served anonymously by the media route; '' means none.
 * Never a URL typed in: the page builds the address from the key.
 */
export interface CaptionedImage {
  image: string;
  caption: string;
  /** A second, smaller line; the page shows it where the mock does (the large moment). */
  note?: string;
}

export interface SiteLogo {
  name: string;
  /** '' shows the name alone. */
  image: string;
}

export interface SponsorTier {
  tier: string;
  logos: SiteLogo[];
}

/** A judge or a guest: the organisers' own published picture (decided 30/09/2026, Plan AN). */
export interface SitePerson {
  image: string;
  name: string;
  title: string;
}

export interface Finalist {
  image: string;
  team: string;
  award: string;
  schools: string;
}

/** A training session before a round; an empty title hides it. */
export interface Training {
  image: string;
  title: string;
  body: string;
}

/**
 * All optional: an empty field is not shown. `mailbox` is the club's own public
 * address; the field is not named after e-mail so the boundary tests that keep
 * members' addresses off public reads stay strict.
 */
export interface SiteContact {
  mailbox: string;
  fanpageUrl: string;
  location: string;
}

/**
 * A round of the competition (the cards under "Agenda"). The picture, the date
 * line and the start time are optional (Plan AN); with a start time on every
 * round the page marks the one running and the ones ahead.
 */
export interface CompetitionRound extends Highlight {
  image: string;
  /** Shown as written, e.g. "17/05 – 21/05/2026 · Kaggle". */
  when: string;
  /** 'YYYY-MM-DDTHH:mm', Vietnam time, or ''. */
  at: string;
}

export interface CompetitionContent {
  season: string;
  tagline: string;
  registerUrl: string;
  opensAt: string;
  closesAt: string;
  /** Exactly three rounds. */
  highlights: CompetitionRound[];
  timeline: TimelineStep[];
  /** One to MAX_PRIZES. The first three are the podium (gold, silver, bronze);
   *  any after that (runners-up, special awards) show as a smaller row. */
  prizes: Prize[];
  faq: FaqItem[];
  /** One recap video (YouTube or Facebook link), '' for none. */
  recapVideoUrl: string;
  recapTitle: string;
  // Plan AN (30/09/2026). Every part below is optional: empty hides it, and
  // content saved before these existed reads as empty.
  /** The heading and paragraph beside the pictures, under the banner. */
  introTitle: string;
  intro: string;
  /** Short facts under the paragraph ("Đội tối đa 4 người"). */
  chips: string[];
  /** The banner's background picture. */
  keyVisual: string;
  /** The poster with the registration QR code, next to the form link. */
  registerPoster: string;
  /** The picture shown before the recap video plays. */
  recapPoster: string;
  /** "Những con số ấn tượng": up to four. */
  stats: StatItem[];
  /** The pictures beside the introduction. */
  photos: CaptionedImage[];
  /** Organising units, each a picture with its name as caption. */
  organizers: CaptionedImage[];
  /** Expert patrons (bảo trợ chuyên môn). */
  patrons: SiteLogo[];
  sponsorTiers: SponsorTier[];
  judges: SitePerson[];
  training: Training;
  /** The teams in the final, with what each won. */
  finalists: Finalist[];
  /** "Khoảnh khắc chung kết": the first picture is the large one. */
  moments: CaptionedImage[];
  /** The full album (a Fanpage album), for "Xem toàn bộ album". */
  albumUrl: string;
  /** Beside the registration form: the team rules in a sentence or two. */
  registerNote: string;
  /** "Chưa có đội?": how to sign up alone; empty hides the box. */
  soloNote: string;
  /** "Đọc thể lệ đầy đủ": the rules document. */
  rulesUrl: string;
  /** The recap's length as shown ("3:11"). */
  recapLength: string;
  /** The band once the season is over: a thank-you line. */
  closingNote: string;
  /** "Đọc bài tổng kết": the season's closing article. */
  summaryUrl: string;
  /** The trophy over the podium. */
  prizeImage: string;
  contact: SiteContact;
}

export interface SiteContent {
  about: AboutContent;
  activities: ActivitiesContent;
  recruitment: RecruitmentContent;
  competition: CompetitionContent;
}

// --- Time, always in Vietnam (UTC+7, no daylight saving) ---------------------

const WALL_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** Epoch ms for a Vietnam wall-clock time, or NaN when malformed or impossible (31/02). */
export function vnTime(s: string): number {
  const m = WALL_TIME.exec(String(s ?? ''));
  if (!m) return NaN;
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number];
  const utc = Date.UTC(y, mo - 1, d, h, mi);
  const back = new Date(utc);
  // Date.UTC rolls 31/02 over into March; refuse instead of silently moving the date.
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d || h > 23 || mi > 59) {
    return NaN;
  }
  return utc - VN_OFFSET_MS;
}

/** 'dd/MM' of a wall-clock string, read from the string itself: no zone can shift it. */
export function vnDayMonth(s: string): string {
  const m = WALL_TIME.exec(String(s ?? ''));
  return m ? `${m[3]}/${m[2]}` : '';
}

/** The current Vietnam wall-clock time as 'YYYY-MM-DDTHH:mm' (for editor defaults). */
export function vnNowString(now: number = Date.now()): string {
  return new Date(now + VN_OFFSET_MS).toISOString().slice(0, 16);
}

export type StepState = 'done' | 'current' | 'upcoming';

/**
 * Where each milestone stands at `now`.
 *
 * A milestone whose time has come is reached. The latest reached one is
 * 'current' (the phase we are in) while a later milestone is still ahead;
 * once the final milestone has passed, everything is 'done'.
 */
export function timelineState(steps: readonly Pick<TimelineStep, 'at'>[], now: number): StepState[] {
  const reached = steps.map((s) => vnTime(s.at) <= now);
  const lastReached = reached.lastIndexOf(true);
  const allReached = lastReached === steps.length - 1;
  return steps.map((_, i) => {
    if (!reached[i]) return 'upcoming';
    return i === lastReached && !allReached ? 'current' : 'done';
  });
}

export type RegistrationState = 'before' | 'open' | 'closed';

export function registrationState(opensAt: string, closesAt: string, now: number): RegistrationState {
  if (now < vnTime(opensAt)) return 'before';
  if (now <= vnTime(closesAt)) return 'open';
  return 'closed';
}
