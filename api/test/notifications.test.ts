import { readFileSync } from 'node:fs';
import { safeInternalLink } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { audienceLabel, clampLimit, sanitizeAnnouncement, sanitizeAudience, sanitizeIds } from '../src/domain/inbox';

describe('safeInternalLink', () => {
  it.each(['/portal', '/portal?bill=12', '/approvals', '/thong-bao'])('keeps in-app path %j', (p) => {
    expect(safeInternalLink(p)).toBe(p);
  });

  it.each([
    'https://evil.example', '//evil.example/x', '/\\\\evil.example', 'javascript:alert(1)', 'portal', '', null,
    '/portal\nSet-Cookie: x', '/a b',
  ])('refuses %j, which could send someone off-site', (p) => {
    expect(safeInternalLink(p)).toBeNull();
  });
});

describe('the inbox is scoped to its owner', () => {
  // Every statement that reads or changes an inbox must carry the owner's id.
  // One that does not is, by definition, someone else's inbox.
  const src = readFileSync(new URL('../src/db/notifications.ts', import.meta.url), 'utf8');
  // SQL appears in all three quote styles in that file.
  const statements = [
    ...src.matchAll(/`([^`]*\b(?:SELECT|UPDATE|DELETE)\b[^`]*)`|'((?:SELECT|UPDATE|DELETE)[^']*)'|"((?:SELECT|UPDATE|DELETE)[^"]*)"/g),
  ].map((m) => m[1] ?? m[2] ?? m[3] ?? '');

  it('finds the statements it is guarding', () => {
    expect(statements.length).toBeGreaterThanOrEqual(4);
  });

  it('never deletes: members cannot remove notifications (decided 27/09/2026)', () => {
    expect(src).not.toMatch(/\bDELETE\s+FROM\b/i);
  });

  it.each(statements.map((s) => [s.replace(/\s+/g, ' ').slice(0, 70), s]))('%s… is filtered by member_id', (_label, sql) => {
    expect(sql).toMatch(/member_id = \?/);
  });

  it('never inserts: delivery lives elsewhere, so this file cannot write into another inbox', () => {
    expect(src).not.toMatch(/INSERT\s+INTO/i);
  });
});

describe('sanitizeIds', () => {
  it('accepts "all" and de-duplicates numeric ids', () => {
    expect(sanitizeIds('all')).toBe('all');
    expect(sanitizeIds([3, '3', 4])).toEqual([3, 4]);
  });

  it.each([[null], ['1,2'], [[0]], [[1.2]], [Array.from({ length: 91 }, (_, i) => i + 1)]])('refuses %j', (v) => {
    expect(() => sanitizeIds(v)).toThrow();
  });
});

describe('clampLimit', () => {
  it.each([
    [undefined, 20],
    [0, 20],
    [-5, 20],
    ['abc', 20],
    [10, 10],
    [500, 50],
  ])('%j → %i', (raw, want) => {
    expect(clampLimit(raw)).toBe(want);
  });
});

describe('sanitizeAnnouncement', () => {
  it('trims and keeps a valid announcement', () => {
    expect(sanitizeAnnouncement({ title: '  Họp CLB ', body: ' 19h thứ 6 ', audience: { kind: 'all' } })).toEqual({
      title: 'Họp CLB',
      body: '19h thứ 6',
      audience: { kind: 'all' },
      requireAck: false,
      sendEmail: false,
    });
  });

  it('keeps the confirmation flag only when it is exactly true', () => {
    const base = { title: 'Họp CLB', body: '', audience: { kind: 'all' } };
    expect(sanitizeAnnouncement({ ...base, requireAck: true }).requireAck).toBe(true);
    expect(sanitizeAnnouncement({ ...base, requireAck: 'yes' }).requireAck).toBe(false);
  });

  it.each([
    [{ title: '', audience: { kind: 'all' } }, 'tiêu đề'],
    [{ title: 'x'.repeat(121), audience: { kind: 'all' } }, 'Tiêu đề tối đa'],
    [{ title: 'A', body: 'b'.repeat(2001), audience: { kind: 'all' } }, 'Nội dung tối đa'],
    [{ title: 'A', audience: { kind: 'everyone' } }, 'Người nhận'],
    [{ title: 'A' }, 'Người nhận'],
  ])('refuses %j', (input, message) => {
    expect(() => sanitizeAnnouncement(input)).toThrow(message);
  });
});

describe('sanitizeAudience', () => {
  it('normalises member ids to strings and de-duplicates', () => {
    expect(sanitizeAudience({ kind: 'members', memberIds: [1, '1', 2] })).toEqual({ kind: 'members', memberIds: ['1', '2'] });
  });

  it('keeps role ids numeric', () => {
    expect(sanitizeAudience({ kind: 'roles', roleIds: ['2', 3] })).toEqual({ kind: 'roles', roleIds: [2, 3] });
  });

  it.each([
    [{ kind: 'members', memberIds: [] }],
    [{ kind: 'members', memberIds: ['x'] }],
    [{ kind: 'roles', roleIds: [] }],
    [{ kind: 'roles', roleIds: [0] }],
  ])('refuses an empty or malformed list %j', (a) => {
    expect(() => sanitizeAudience(a)).toThrow();
  });
});

describe('audienceLabel', () => {
  const roles = [{ id: 2, name: 'Thủ quỹ' }];
  it('describes each audience kind, including a role deleted since', () => {
    expect(audienceLabel({ kind: 'all' }, roles)).toBe('Cả CLB');
    expect(audienceLabel({ kind: 'members', memberIds: ['1', '2'] }, roles)).toBe('2 thành viên');
    expect(audienceLabel({ kind: 'roles', roleIds: [2, 9] }, roles)).toBe('Vai trò: Thủ quỹ, #9 (đã xoá)');
  });
});
