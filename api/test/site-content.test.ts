import {
  DEFAULT_SITE_CONTENT, EMPTY_HBAAC_EXTRAS, registrationState, timelineState, vnDayMonth, vnNowString, vnTime,
} from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import {
  sanitizeAbout, sanitizeActivities, sanitizeCompetition, sanitizeRecruitment, sanitizeSection,
} from '../src/domain/site-content';

const at = (s: string) => vnTime(s);

describe('vnTime — Vietnam wall clock, whatever zone the machine is in', () => {
  it('reads a wall-clock string as UTC+7', () => {
    expect(new Date(at('2026-09-16T23:59')).toISOString()).toBe('2026-09-16T16:59:00.000Z');
    expect(new Date(at('2026-01-01T00:00')).toISOString()).toBe('2025-12-31T17:00:00.000Z');
  });

  it.each(['2026-02-31T10:00', '2026-13-01T00:00', '2026-09-16 23:59', '2026-09-16T24:00', '16/09/2026', '', 'x'])(
    'refuses %j rather than rolling it into another date',
    (s) => {
      expect(Number.isNaN(vnTime(s))).toBe(true);
    },
  );

  it('formats day/month from the string itself', () => {
    expect(vnDayMonth('2026-09-01T00:00')).toBe('01/09');
    expect(vnDayMonth('garbage')).toBe('');
  });

  it('gives the current Vietnam time in the editor format', () => {
    expect(vnNowString(Date.parse('2026-09-25T20:30:00Z'))).toBe('2026-09-26T03:30');
  });
});

describe('timelineState', () => {
  const steps = DEFAULT_SITE_CONTENT.recruitment.steps; // 01/09, 16/09 23:59, 19/09 08:00, 25/09 20:00

  it('is all upcoming before the first milestone', () => {
    expect(timelineState(steps, at('2026-08-31T23:59'))).toEqual(['upcoming', 'upcoming', 'upcoming', 'upcoming']);
  });

  it('marks the latest reached milestone as the current phase', () => {
    expect(timelineState(steps, at('2026-09-10T12:00'))).toEqual(['current', 'upcoming', 'upcoming', 'upcoming']);
    expect(timelineState(steps, at('2026-09-20T00:00'))).toEqual(['done', 'done', 'current', 'upcoming']);
  });

  it('flips exactly at the minute, in Vietnam time', () => {
    expect(timelineState(steps, at('2026-09-16T23:58'))[1]).toBe('upcoming');
    expect(timelineState(steps, at('2026-09-16T23:59'))[1]).toBe('current');
  });

  it('is all done once the last milestone passes', () => {
    expect(timelineState(steps, at('2026-09-26T00:00'))).toEqual(['done', 'done', 'done', 'done']);
  });
});

describe('registrationState', () => {
  const { opensAt, closesAt } = DEFAULT_SITE_CONTENT.recruitment;
  it.each([
    ['2026-08-31T23:59', 'before'],
    ['2026-09-01T00:00', 'open'],
    ['2026-09-16T23:59', 'open'],
    ['2026-09-17T00:00', 'closed'],
  ])('at %s → %s', (now, want) => {
    expect(registrationState(opensAt, closesAt, at(now))).toBe(want);
  });
});

describe('the defaults are valid content', () => {
  // They seed migration 0008 and are the public page's fallback: an invalid
  // default would be refused the first time someone saves it unchanged.
  it.each(['about', 'activities', 'recruitment', 'competition'] as const)('%s', (section) => {
    expect(sanitizeSection(section, DEFAULT_SITE_CONTENT[section])).toEqual(DEFAULT_SITE_CONTENT[section]);
  });
});

describe('validation refuses what could break or abuse the public page', () => {
  const r = DEFAULT_SITE_CONTENT.recruitment;
  const c = DEFAULT_SITE_CONTENT.competition;

  it.each([
    ['javascript: link', { ...r, applyUrl: 'javascript:alert(1)' }, 'https://'],
    ['http link', { ...r, applyUrl: 'http://forms.gle/x' }, 'https://'],
    ['not a URL', { ...r, applyUrl: 'forms' }, 'không hợp lệ'],
    ['closing before opening', { ...r, closesAt: '2026-08-01T00:00' }, 'phải sau'],
    ['impossible date', { ...r, opensAt: '2026-02-30T00:00' }, 'ngày giờ'],
    ['missing on/off', { ...r, enabled: 'yes' }, 'bật/tắt'],
    ['no milestones', { ...r, steps: [] }, 'ít nhất'],
    ['milestones out of order', { ...r, steps: [r.steps[1], r.steps[0]] }, 'thứ tự'],
    ['empty intro', { ...r, intro: '  ' }, 'để trống'],
    ['seven benefits', { ...r, benefits: Array(7).fill(r.benefits[0]) }, 'tối đa 6'],
    ['benefit without a title', { ...r, benefits: [{ title: ' ', body: 'x' }] }, 'để trống'],
    ['nine audience lines', { ...r, audience: Array(9).fill('a') }, 'tối đa 8'],
    ['audience line too long', { ...r, audience: ['x'.repeat(161)] }, 'tối đa 160'],
    ['21 FAQ', { ...r, faq: Array(21).fill(r.faq[0]) }, 'tối đa 20'],
  ])('recruitment: %s', (_n, data, message) => {
    expect(() => sanitizeRecruitment(data)).toThrow(message);
  });

  it('recruitment saved before the /join fields existed reads as empty lists', () => {
    const { benefits: _b, audience: _a, faq: _f, ...older } = r;
    expect(sanitizeRecruitment(older)).toMatchObject({ benefits: [], audience: [], faq: [] });
  });

  it.each([
    ['two stats', { stats: DEFAULT_SITE_CONTENT.about.stats.slice(0, 2) }, 'đúng 3'],
    ['long value', { stats: [{ value: 'x'.repeat(13), label: 'a' }, ...DEFAULT_SITE_CONTENT.about.stats.slice(1)] }, 'tối đa 12'],
  ])('about: %s', (_n, data, message) => {
    expect(() => sanitizeAbout(data)).toThrow(message);
  });

  it('activities: unknown icon, too many cards', () => {
    const item = DEFAULT_SITE_CONTENT.activities.items[0]!;
    expect(() => sanitizeActivities({ items: [{ ...item, icon: 'skull' }] })).toThrow('icon');
    expect(() => sanitizeActivities({ items: Array(9).fill(item) })).toThrow('tối đa 8');
  });

  it.each([
    ['seven prizes', { ...c, prizes: Array(7).fill({ place: 'KK', value: '1đ' }) }, 'tối đa 6'],
    ['two highlights', { ...c, highlights: c.highlights.slice(0, 2) }, 'đúng 3'],
    ['21 FAQ', { ...c, faq: Array(21).fill(c.faq[0]) }, 'tối đa 20'],
    ['register link to http', { ...c, registerUrl: 'http://x.y' }, 'https://'],
  ])('competition: %s', (_n, data, message) => {
    expect(() => sanitizeCompetition(data)).toThrow(message);
  });

  it('allows an empty FAQ and an empty timeline detail', () => {
    const out = sanitizeCompetition({ ...c, faq: [], timeline: [{ title: 'Chung kết', at: '2026-11-25T08:00' }] });
    expect(out.faq).toEqual([]);
    expect(out.timeline[0]!.detail).toBe('');
  });

  it('drops unknown fields instead of storing them', () => {
    const out = sanitizeAbout({ stats: DEFAULT_SITE_CONTENT.about.stats, html: '<script>' }) as unknown as Record<string, unknown>;
    expect(out.html).toBeUndefined();
  });

  it('refuses an unknown section', () => {
    expect(() => sanitizeSection('members' as never, {})).toThrow('không tồn tại');
  });
});

describe('the HBAAC page parts (Plan AN)', () => {
  const c = DEFAULT_SITE_CONTENT.competition;
  const img = 'img/0123456789abcdef0123456789abcdef.webp';
  const full = {
    ...c,
    introTitle: 'Từ dữ liệu tới sản phẩm dữ liệu',
    intro: 'Cuộc thi học thuật về phân tích dữ liệu và AI.',
    chips: ['Đội tối đa 4 người'],
    highlights: c.highlights.map((h, i) => ({ ...h, image: img, when: `Vòng ${i + 1}`, at: '2026-05-01T00:00' })),
    keyVisual: img,
    registerPoster: img,
    recapPoster: img,
    stats: [{ value: '325.000+', label: 'lượt xem' }],
    photos: [{ image: img, caption: 'Toàn cảnh' }],
    organizers: [{ image: img, caption: 'HBAC' }],
    patrons: [{ name: 'FSS', image: img }],
    sponsorTiers: [{ tier: 'Vàng', logos: [{ name: 'Upzi', image: img }, { name: 'Chưa có logo', image: '' }] }],
    judges: [{ image: img, name: 'TS. A', title: 'Giảng viên' }],
    training: { image: img, title: 'Forecasting 101', body: 'Online' },
    finalists: [{ image: img, team: 'LGPT', award: 'Quán quân', schools: 'HUST' }],
    moments: [{ image: img, caption: 'Khép lại mùa đầu tiên', note: 'Sau lễ trao giải' }, { image: img, caption: '' }],
    registerNote: 'Đăng ký theo đội, tối đa 4 thành viên.',
    soloNote: 'Đăng ký cá nhân, Ban tổ chức sẽ ghép đội cho bạn.',
    rulesUrl: 'https://drive.google.com/x',
    recapLength: '3:11',
    closingNote: 'Cảm ơn các đội.',
    summaryUrl: 'https://hbac.io.vn/news/recap',
    albumUrl: 'https://www.facebook.com/media/set/?set=a.1',
    prizeImage: img,
    contact: { mailbox: 'club@example.com', fanpageUrl: 'https://facebook.com/hbac', location: 'C9-410' },
  };

  it('keeps every part as given', () => {
    expect(sanitizeCompetition(full)).toEqual(full);
  });

  it('reads content saved before these parts existed as empty', () => {
    const older = Object.fromEntries(Object.entries(c).filter(([k]) => !(k in EMPTY_HBAAC_EXTRAS)));
    const rounds = c.highlights.map(({ title, body }) => ({ title, body }));
    expect(sanitizeCompetition({ ...older, highlights: rounds })).toEqual({ ...older, ...EMPTY_HBAAC_EXTRAS });
  });

  it.each([
    ['a URL instead of a library picture', { keyVisual: 'https://evil.example/x.png' }, 'thư viện'],
    ['a key outside img/', { judges: [{ image: 'receipt/0123456789abcdef0123456789abcdef.jpg', name: 'A', title: '' }] }, 'thư viện'],
    ['a judge without a picture', { judges: [{ image: '', name: 'A', title: '' }] }, 'chọn một ảnh'],
    ['five stats', { stats: Array(5).fill({ value: '1', label: 'a' }) }, 'tối đa 4'],
    ['a round starting on 31/02', { highlights: c.highlights.map((h) => ({ ...h, at: '2026-02-31T10:00' })) }, 'ngày giờ'],
    ['ten moments', { moments: Array(10).fill({ image: img, caption: '' }) }, 'tối đa 9'],
    ['a sponsor without a name', { sponsorTiers: [{ tier: 'Vàng', logos: [{ name: '', image: img }] }] }, 'không được để trống'],
    ['a Fanpage on http', { contact: { mailbox: '', fanpageUrl: 'http://facebook.com/x', location: '' } }, 'https://'],
    ['a broken address', { contact: { mailbox: 'not-an-address', fanpageUrl: '', location: '' } }, 'định dạng'],
  ])('refuses %s', (_n, part, message) => {
    expect(() => sanitizeCompetition({ ...full, ...part })).toThrow(message);
  });
});
