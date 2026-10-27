import { describe, expect, it } from 'vitest';

// How a toast reads (Plan BS, 27/10/2026): the news itself, in one short line. No "Lỗi:" in front
// (an error toast is red already), no "!", no "Vui lòng". Same family of guard as no-separators.
const sources = import.meta.glob(['./**/*.{ts,tsx}', '!./**/*.test.*', '!./**/*.d.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const FIRST_TEXT = /toast\.(?:success|error|info|warning)\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g;

function toastTexts(src: string): string[] {
  return [...src.matchAll(FIRST_TEXT)].map((m) => m[2] ?? '');
}

function offenders(file: string, src: string): string[] {
  return toastTexts(src).flatMap((text) => {
    const why = [
      /^Lỗi\b/.test(text) && 'starts with "Lỗi"',
      /!\s*$/.test(text) && 'ends with "!"',
      /vui lòng/i.test(text) && 'says "Vui lòng"',
    ].filter(Boolean);
    return why.map((w) => `frontend/src/${file.slice(2)}: "${text}" ${w}`);
  });
}

describe('toast copy', () => {
  it('reads the source files', () => {
    expect(Object.values(sources).flatMap(toastTexts).length).toBeGreaterThan(50);
  });

  it('has no "Lỗi" prefix, no "!" and no "Vui lòng"', () => {
    const found = Object.entries(sources).flatMap(([file, src]) => offenders(file, src));
    expect(found, `Say what happened, briefly, in:\n${found.join('\n')}`).toEqual([]);
  });

  it('would catch the three', () => {
    expect(offenders('./x.tsx', "toast.error('Lỗi: x'); toast.success(`Xong!`); toast.info('Vui lòng đợi')")).toHaveLength(3);
  });
});
