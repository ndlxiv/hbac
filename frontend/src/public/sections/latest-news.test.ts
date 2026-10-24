import { LATEST_NEWS_LIMIT, postsFilterFor } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { LATEST_NEWS_LAYOUT, latestCardClass, latestNewsMax } from './latest-news';

describe('home page news section', () => {
  it('fills whole rows at every width: no card left alone on a last row', () => {
    for (const l of LATEST_NEWS_LAYOUT) expect(l.shown % l.columns, l.breakpoint).toBe(0);
  });

  it('asks the server for exactly the most it shows, the filter seo.ts writes into the HTML', () => {
    expect(latestNewsMax()).toBe(LATEST_NEWS_LIMIT);
    expect(postsFilterFor('/', new URLSearchParams())).toEqual({ limit: latestNewsMax() });
  });

  it('shows two cards on a phone and a tablet, three from lg', () => {
    const shownAt = (bp: 'base' | 'sm' | 'lg') =>
      [...Array(latestNewsMax() + 2).keys()].filter((i) => {
        const c = latestCardClass(i).split(' ');
        if (bp === 'base') return c.includes('grid');
        if (bp === 'sm') return c.includes('grid') || c.includes('sm:grid');
        return c.includes('grid') || c.includes('sm:grid') || c.includes('lg:grid');
      }).length;
    expect(shownAt('base')).toBe(2);
    expect(shownAt('sm')).toBe(2);
    expect(shownAt('lg')).toBe(3);
    expect(latestCardClass(0)).toBe('grid');
    expect(latestCardClass(2)).toBe('hidden lg:grid');
    expect(latestCardClass(5)).toBe('hidden');
  });
});
