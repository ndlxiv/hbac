import { SITE_CONTENT, vnTime, type CompetitionContent } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { hbaacTeaser } from './hbaac-teaser';

const c: CompetitionContent = {
  ...SITE_CONTENT.competition,
  tagline: '  Cuộc thi phân tích dữ liệu  ',
  registerUrl: 'https://forms.gle/abc',
  opensAt: '2026-05-01T00:00',
  closesAt: '2026-05-16T23:59',
  timeline: [{ title: 'Chung kết', at: '2026-05-29T18:00', detail: '' }],
  keyVisual: 'img/0123456789abcdef0123456789abcdef.jpg',
  // The fixed words have a recap poster and photos; this case is the page before the final.
  recapPoster: '',
  photos: [],
  stats: [
    { value: '325.000+', label: 'lượt xem' },
    { value: '', label: 'trống' },
    { value: '350+', label: 'thí sinh' },
  ],
};

describe('hbaacTeaser', () => {
  it('takes the copy from the HBAAC page and leaves out empty figures', () => {
    const t = hbaacTeaser(c, vnTime('2026-06-01T00:00'));
    expect(t.tagline).toBe('Cuộc thi phân tích dữ liệu');
    expect(t.stats.map((s) => s.value)).toEqual(['325.000+', '350+']);
    expect(t.image).toBe(c.keyVisual);
  });

  it('shows the group photo when there is one', () => {
    const poster = 'img/ffffffffffffffffffffffffffffffff.jpg';
    const photo = 'img/eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee.jpg';
    expect(hbaacTeaser({ ...c, recapPoster: poster, photos: [{ image: photo, caption: '' }] }, 0).image).toBe(poster);
    expect(hbaacTeaser({ ...c, recapPoster: '', photos: [{ image: photo, caption: '' }] }, 0).image).toBe(photo);
  });

  it('offers the form only while sign-ups are open', () => {
    expect(hbaacTeaser(c, vnTime('2026-05-10T10:00')).registerUrl).toBe('https://forms.gle/abc');
    expect(hbaacTeaser(c, vnTime('2026-04-20T10:00')).registerUrl).toBeNull();
    expect(hbaacTeaser(c, vnTime('2026-05-20T10:00')).registerUrl).toBeNull();
    expect(hbaacTeaser({ ...c, registerUrl: '' }, vnTime('2026-05-10T10:00')).registerUrl).toBeNull();
  });

  it('shows at most four figures', () => {
    const many = { ...c, stats: [1, 2, 3, 4, 5].map((n) => ({ value: `${n}+`, label: `x${n}` })) };
    expect(hbaacTeaser(many, 0).stats).toHaveLength(4);
  });
});
