import { docAccess, foldText } from '@hbac/contract';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pickSlug, sanitizeDoc, searchText } from '../src/domain/docs';

describe('docAccess: who reads and who edits a document', () => {
  const open = { editorRoleIds: [3], readerRoleIds: [] };
  const limited = { editorRoleIds: [3], readerRoleIds: [5] };
  const member = { current: true, manage: false, roleIds: [] };

  it('lets every current member read an open document, and nobody else edit it', () => {
    expect(docAccess(open, member)).toEqual({ read: true, edit: false });
  });

  it('lets holders of an editor role edit, and read even when limited to other roles', () => {
    expect(docAccess(open, { ...member, roleIds: [3] })).toEqual({ read: true, edit: true });
    expect(docAccess(limited, { ...member, roleIds: [3] })).toEqual({ read: true, edit: true });
  });

  it('hides a limited document from members without one of its reader roles', () => {
    expect(docAccess(limited, member)).toEqual({ read: false, edit: false });
    expect(docAccess(limited, { ...member, roleIds: [5] })).toEqual({ read: true, edit: false });
  });

  it('gives docs.manage everything, and alumni nothing', () => {
    expect(docAccess(limited, { ...member, manage: true })).toEqual({ read: true, edit: true });
    expect(docAccess(open, { current: false, manage: true, roleIds: [3] })).toEqual({ read: false, edit: false });
  });
});

describe('sanitizeDoc', () => {
  const ok = {
    title: '  Quy trình   mượn phòng ', category: 'process', summary: 'Đặt phòng D9', body: '## Bước 1\r\nGửi form',
    links: [{ url: 'https://forms.gle/abc', title: 'Form mượn phòng' }], pinned: true, editorRoleIds: [2, '2', 4], readerRoleIds: [],
  };

  it('trims, normalises line ends and de-duplicates roles', () => {
    expect(sanitizeDoc(ok)).toEqual({
      title: 'Quy trình mượn phòng', category: 'process', summary: 'Đặt phòng D9', body: '## Bước 1\nGửi form',
      links: [{ url: 'https://forms.gle/abc', title: 'Form mượn phòng' }], pinned: true, editorRoleIds: [2, 4], readerRoleIds: [],
    });
  });

  it.each([
    ['no title', { ...ok, title: ' ' }, 'tiêu đề'],
    ['unknown category', { ...ok, category: 'secret' }, 'Nhóm'],
    ['an http link', { ...ok, links: [{ url: 'http://x.vn', title: '' }] }, 'https://'],
    ['a script link', { ...ok, links: [{ url: 'javascript:alert(1)', title: '' }] }, 'https://'],
    ['a bad role id', { ...ok, readerRoleIds: [0] }, 'vai trò'],
    ['a huge body', { ...ok, body: 'x'.repeat(50_001) }, 'Nội dung'],
  ])('refuses %s', (_n, data, msg) => {
    expect(() => sanitizeDoc(data)).toThrow(msg);
  });
});

describe('slugs and search', () => {
  it('keeps the slug from the title, numbering duplicates and avoiding the editor page', () => {
    expect(pickSlug('quy-trinh-muon-phong', new Set())).toBe('quy-trinh-muon-phong');
    expect(pickSlug('quy-trinh-muon-phong', new Set(['quy-trinh-muon-phong', 'quy-trinh-muon-phong-2']))).toBe('quy-trinh-muon-phong-3');
    expect(pickSlug('new', new Set())).toBe('new-2');
    expect(pickSlug('', new Set())).toBe('tai-lieu');
  });

  it('matches without diacritics, including link titles', () => {
    expect(foldText('Đơn XIN mượn Phòng')).toBe('don xin muon phong');
    const text = searchText({ title: 'Quy trình', summary: '', body: 'Liên hệ ban Nhân sự', links: [{ url: 'https://forms.gle/a', title: 'Mẫu đề xuất' }] });
    expect(text).toContain('ban nhan su');
    expect(text).toContain('mau de xuat');
  });
});

describe('the docs boundary', () => {
  it('is not reachable from the public side', () => {
    for (const f of ['../src/domain/posts.ts', '../src/domain/site-content.ts', '../src/seo.ts']) {
      expect(readFileSync(new URL(f, import.meta.url), 'utf8')).not.toMatch(/\bdocs\b|doc_reader_roles/);
    }
  });
});
