import { describe, expect, it } from 'vitest';
import tailwind from '../tailwind.config.ts?raw';
import appLayout from './AppLayout.tsx?raw';
import activities from './public/sections/Activities.tsx?raw';
import live from './contexts/live.tsx?raw';
import bell from './pages/notifications/NotificationBell.tsx?raw';
import taskInline from './pages/tasks/TaskInline.tsx?raw';

// Plan CF (26/11/2026): hover and the floating menus as the standards ask (WCAG 1.4.13, 2.2.1, APG).
describe('hover and floating menus', () => {
  it('hover: styles apply only where a real pointer hovers', () => {
    expect(tailwind).toMatch(/future: { hoverOnlyWhenSupported: true }/);
  });

  it('the folded sidebar opens for a mouse or pen only, from the keyboard on focus-visible, and folds on Esc', () => {
    expect(appLayout).not.toMatch(/onMouseEnter|onMouseLeave/);
    expect(appLayout).toContain("type === 'mouse' || type === 'pen'");
    expect(appLayout).toContain(":focus-visible')");
    expect(appLayout).toMatch(/e\.key === 'Escape' && peek/);
    expect(appLayout).toContain('PEEK_CLOSE_MS');
  });

  it('a card that cannot be pressed does not lift on hover', () => {
    expect(activities).not.toMatch(/hover:/);
  });

  it('the live pop-up holds while the keyboard is in it, as it does under the pointer', () => {
    expect(live).toMatch(/onFocus=\{\(\) => window\.clearTimeout\(timer\.current\)\}/);
  });

  it('the bell closes on pointerdown and Esc gives the focus back to it', () => {
    expect(bell).not.toContain("'mousedown'");
    expect(bell).toContain('button.current?.focus()');
  });

  it('what only hover reveals is shown on a touch screen', () => {
    for (const line of taskInline.split('\n').filter((l) => /group-hover\/\w+:opacity-100/.test(l))) {
      expect(line).toContain('[@media(pointer:coarse)]:opacity-100');
    }
  });
});
