import { describe, expect, it } from 'vitest';
import { autoCollapsed, collapsedFor, situationOf } from './sidebar-state';

describe('sidebar: automatic', () => {
  it('shows icons only on narrow screens and the full menu from 1280px', () => {
    expect(autoCollapsed(1024, '/portal')).toBe(true);
    expect(autoCollapsed(1279, '/portal')).toBe(true);
    expect(autoCollapsed(1280, '/portal')).toBe(false);
    expect(autoCollapsed(1920, '/portal')).toBe(false);
  });

  it('gives the task board room until the screen is really wide', () => {
    expect(autoCollapsed(1366, '/tasks')).toBe(true);
    expect(autoCollapsed(1366, '/events')).toBe(false);
    expect(autoCollapsed(1536, '/tasks')).toBe(true);
    expect(autoCollapsed(1680, '/tasks')).toBe(true);
    expect(autoCollapsed(1680, '/events')).toBe(false);
    expect(autoCollapsed(1919, '/tasks')).toBe(true);
    expect(autoCollapsed(1920, '/tasks')).toBe(false);
  });
  it('folds on Cài đặt at every width, since it has its own column of sections', () => {
    expect(autoCollapsed(1366, '/settings')).toBe(true);
    expect(autoCollapsed(2560, '/settings')).toBe(true);
    expect(autoCollapsed(2560, '/portal')).toBe(false);
    // A choice made there stays there.
    const o = { [situationOf(1920, '/settings')]: false };
    expect(collapsedFor(1920, '/settings', o)).toBe(false);
    expect(collapsedFor(1920, '/portal', { [situationOf(1920, '/settings')]: true })).toBe(false);
  });
});

describe('sidebar: a click wins where it was made, and only there', () => {
  it('keeps the choice in the same width band and kind of page', () => {
    const o = { [situationOf(1366, '/portal')]: true };
    expect(collapsedFor(1400, '/members', o)).toBe(true);
  });

  it('goes back to automatic on another band or on the board', () => {
    const o = { [situationOf(1366, '/portal')]: true };
    expect(collapsedFor(1920, '/portal', o)).toBe(false);
    expect(collapsedFor(1100, '/portal', o)).toBe(true);
    const board = { [situationOf(1366, '/tasks')]: false };
    expect(collapsedFor(1366, '/tasks', board)).toBe(false);
    expect(collapsedFor(1366, '/tasks?project=4'.split('?')[0]!, board)).toBe(false);
  });
});
