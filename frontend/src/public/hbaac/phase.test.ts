import { SITE_CONTENT, vnTime, type CompetitionContent } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { hbaacLayout, hbaacPhase, phaseLabel, timeLeft, vnClock, vnDate } from './phase';
import { registrationSpan } from './sections';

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
    expect(phaseLabel(season, 'open', at('2026-05-13T23:59'))).toBe('Đang mở đơn, còn 3 ngày');
    expect(phaseLabel(season, 'open', at('2026-05-16T20:00'))).toBe('Đang mở đơn, còn 4 giờ');
  });
  it('says when it opens, and when it is over', () => {
    expect(phaseLabel(season, 'before', 0)).toBe('Sắp mở đăng ký từ 01/05/2026');
    expect(phaseLabel(season, 'over', 0)).toBe('');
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

/** The parts Plan AN added, empty: what content saved before them reads as. */
const EMPTY_HBAAC_EXTRAS: Pick<
  CompetitionContent,
  | 'introTitle' | 'intro' | 'chips' | 'keyVisual' | 'registerPoster' | 'recapPoster' | 'stats' | 'photos' | 'organizers' | 'patrons' | 'sponsorTiers'
  | 'judges' | 'training' | 'finalists' | 'moments' | 'albumUrl' | 'prizeImage' | 'contact'
  | 'registerNote' | 'soloNote' | 'rulesUrl' | 'recapLength' | 'closingNote' | 'summaryUrl'
> = {
  introTitle: '',
  intro: '',
  chips: [],
  keyVisual: '',
  registerPoster: '',
  recapPoster: '',
  stats: [],
  photos: [],
  organizers: [],
  patrons: [],
  sponsorTiers: [],
  judges: [],
  training: { image: '', title: '', body: '' },
  finalists: [],
  moments: [],
  albumUrl: '',
  prizeImage: '',
  contact: { mailbox: '', fanpageUrl: '', location: '' },
  registerNote: '',
  soloNote: '',
  rulesUrl: '',
  recapLength: '',
  closingNote: '',
  summaryUrl: '',
};

describe('hbaacLayout', () => {
  const base = {
    ...SITE_CONTENT.competition,
    ...EMPTY_HBAAC_EXTRAS,
    recapVideoUrl: 'https://youtu.be/abcdefghijk',
    finalists: [{ image: '', team: 'LGPT', award: 'Quán quân', schools: '' }],
    stats: [{ value: '350+', label: 'thí sinh' }],
  };
  it('leads with the form while open, the recap and results once over', () => {
    expect(hbaacLayout(base, 'open')).toEqual(['about', 'register', 'agenda', 'prizes', 'recap', 'faq']);
    expect(hbaacLayout(base, 'over')).toEqual(['about', 'recap', 'finalists', 'agenda', 'prizes', 'faq']);
    expect(hbaacLayout(base, 'running')).toEqual(['about', 'finalists', 'agenda', 'prizes', 'recap', 'faq']);
  });
  it('leaves out a part with nothing in it', () => {
    expect(hbaacLayout({ ...base, recapVideoUrl: '', faq: [] }, 'over')).toEqual(['about', 'finalists', 'agenda', 'prizes']);
  });
});

describe('the registration span in the banner', () => {
  it('names the month once when both days are in it', () => {
    expect(registrationSpan({ opensAt: '2026-05-01T00:00', closesAt: '2026-05-16T23:59' })).toBe('01 – 16/05/2026');
    expect(registrationSpan({ opensAt: '2026-04-25T00:00', closesAt: '2026-05-16T23:59' })).toBe('25/04 – 16/05/2026');
  });
});

describe('the display font, word by word', async () => {
  const { techFont } = await import('./ui');
  it('keeps Michroma for plain words and figures, the wide Vietnamese font for any word with a Vietnamese letter', () => {
    expect(techFont('HBAAC')).toBe('font-tech');
    expect(techFont('325.000+')).toBe('font-tech');
    expect(techFont('chung')).toBe('font-tech');
    expect(techFont('Đơn')).toBe('font-techvi');
    expect(techFont('10.000.000đ')).toBe('font-techvi');
  });
});
