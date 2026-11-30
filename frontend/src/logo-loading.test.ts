import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * A logo the screen does not show is not downloaded (Plan DL 3): the pages draw both the light and the dark copy, or
 * one for a phone and one for a computer, and hide one with CSS. Lazy, a hidden one has no box and is never asked for.
 */
const FILES = ['AppLayout.tsx', 'public/components/PublicHeader.tsx', 'public/components/PublicFooter.tsx', 'pages/auth/LoginArt.tsx', 'pages/auth/LoginScreen.tsx'];

describe('logos a page may hide are lazy', () => {
  it.each(FILES)('%s', (file) => {
    const logos = readFileSync(new URL(file, import.meta.url), 'utf8').match(/<img src="\/logo\/(ava|hbaac)[^>]*>/g) ?? [];
    expect(logos.length).toBeGreaterThan(0);
    for (const img of logos) expect(img).toContain('loading="lazy"');
  });
});
