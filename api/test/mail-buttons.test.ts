import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// A system mail's button says the action and nothing else: no system name in it (Plan DI).
describe('system mail buttons', () => {
  const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
  const labels = [
    ...[...read('../src/mail/templates.ts').matchAll(/(?:button\(|button: )(?:[\w.?? ]*)'([^']+)'/g)].map((m) => m[1]!),
    ...[...read('../src/domain/outbox-kinds.ts').matchAll(/:\s*'([^']+)',?\s*$/gm)].map((m) => m[1]!),
  ];

  it('finds the labels it checks', () => {
    expect(labels).toContain('Đăng nhập');
    expect(labels).toContain('Xem chi tiết');
  });

  it('never has the club name in a button', () => {
    expect(labels.filter((l) => /HBAC/i.test(l))).toEqual([]);
  });
});
