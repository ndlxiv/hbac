import { describe, expect, it } from 'vitest';

// Every dialog is one frame (Plan CY 2, 29/11/2026, after eoffice's "Common Component First"): the native `Modal`
// with a size that says what it shows (Plan CW). Held by reading the source, so a hand-made overlay never comes back.
const sources = import.meta.glob(['../../**/*.tsx', '!../../**/*.test.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
// Keys are relative to this folder; written from src/ here ("pages/bills/Receipts.tsx").
const files = Object.entries(sources).map(([k, v]) => [new URL(k, 'file:///src/components/ui/').pathname.slice('/src/'.length), v] as const);

// Popovers anchored to their button keep `useModal`'s focus trap: they are not dialogs over the screen.
const POPOVERS = ['AppLayout.tsx', 'pages/tasks/TaskInline.tsx'];
// The public HBAAC gallery is the public half's own (no member code there).
const OWN_OVERLAY = [...POPOVERS, 'public/hbaac/Gallery.tsx'];

/** Every `<Modal …>` opening tag of a source, braces counted so a `>` inside an expression does not end it. */
function modalTags(s: string): string[] {
  const out: string[] = [];
  for (const m of s.matchAll(/<Modal\b/g)) {
    let depth = 0;
    let i = m.index! + m[0].length;
    for (; i < s.length; i++) {
      const c = s[i];
      if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0) break;
    }
    out.push(s.slice(m.index, i + 1));
  }
  return out;
}

describe('one dialog frame', () => {
  it('finds the sources', () => {
    expect(files.length).toBeGreaterThan(100);
    expect(files.some(([f]) => f.endsWith('components/ui/Modal.tsx'))).toBe(true);
  });

  it('every Modal says its size', () => {
    const missing = files.flatMap(([f, s]) => modalTags(s).filter((t) => !/\bsize=/.test(t)).map((t) => `${f}: ${t.slice(0, 80)}`));
    expect(missing).toEqual([]);
  });

  it('useModal is only for popovers anchored to their button', () => {
    const users = files.filter(([f, s]) => /\buseModal</.test(s) && !f.endsWith('hooks/use-modal.ts')).map(([f]) => f);
    expect(users.sort()).toEqual([...POPOVERS].sort());
  });

  it('no hand-made modal overlay outside Modal', () => {
    const own = files.filter(([f, s]) => s.includes('aria-modal="true"') && !OWN_OVERLAY.some((o) => f.endsWith(o))).map(([f]) => f);
    expect(own).toEqual([]);
  });
});
