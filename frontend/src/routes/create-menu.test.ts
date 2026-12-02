import { describe, expect, it } from 'vitest';
import { createEntries } from './create-menu';

const keys = (can: (p: string) => boolean, path: string) => createEntries(can as never, path).map((e) => e.key);

describe('what the "+" offers', () => {
  it('gives a plain member the khoản and a task', () => {
    expect(keys(() => false, '/home')).toEqual(['task', 'bill']);
  });

  it('offers only what the member may create', () => {
    expect(keys((p) => p === 'posts.manage', '/home')).toEqual(['task', 'bill', 'post']);
  });

  it('never offers more than seven, the most a menu of this kind should hold', () => {
    expect(createEntries(() => true, '/home').length).toBeLessThanOrEqual(7);
  });

  it('puts what belongs to the screen first, also deeper in it', () => {
    expect(keys(() => true, '/events')[0]).toBe('event');
    expect(keys(() => true, '/events/93')[0]).toBe('event');
    expect(keys(() => true, '/mail')[0]).toBe('campaign');
    expect(keys(() => false, '/home')[0]).toBe('task');
    expect(keys(() => true, '/bills')[0]).toBe('bill');
  });

  it('follows the order of the sidebar when nothing belongs to the screen', () => {
    expect(keys(() => true, '/home')).toEqual(['announcement', 'task', 'event', 'bill', 'doc', 'post', 'campaign']);
  });

  it('does not take a screen for another with a like name', () => {
    expect(keys(() => false, '/postscript')[0]).toBe('task');
  });
});
