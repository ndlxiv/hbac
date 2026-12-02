import { readFileSync } from 'node:fs';
import { CATEGORY_SLUGS, LEGACY_ANCHORS, categoryFromSlug, legacyPath } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { appLink } from '../src/mail/templates';
import { needsMeta } from '../src/seo';

describe('legacyPath — old Vietnamese URLs keep working', () => {
  it.each([
    ['/tin-tuc', '/news'],
    ['/tin-tuc/', '/news'],
    ['/tin-tuc/hoi-thao-2026', '/news/hoi-thao-2026'],
    ['/dang-nhap', '/login'],
    ['/create', '/create-bill'],
    ['/thong-bao', '/notifications'],
    ['/bai-viet', '/posts'],
    ['/noi-dung', '/site-content'],
    // The removed Tuyển thành viên page (Plan DF): the home page, never '//x' (another site's address).
    ['/join', '/'],
    ['/join/', '/'],
    ['/join//evil.example', '/'],
    // The member home moved to /home (02/12/2026); the mail and notification links already out still say /portal.
    ['/portal', '/home'],
    ['/portal/', '/home'],
  ])('%s → %s', (from, to) => {
    expect(legacyPath(from)).toBe(to);
  });

  it.each(['/', '/news', '/news/x', '/hbaac', '/home', '/create-bill', '/login', '/tin-tucx', '/api/posts'])(
    'leaves %s alone, so nothing redirects to itself or loops',
    (p) => {
      expect(legacyPath(p)).toBeNull();
    },
  );

  it('never maps a path onto another old path', () => {
    for (const p of ['/tin-tuc', '/dang-nhap', '/create', '/thong-bao', '/bai-viet', '/noi-dung', '/join', '/portal']) {
      expect(legacyPath(legacyPath(p)!)).toBeNull();
    }
  });
});

describe('landing anchors and news filter', () => {
  it('maps every old anchor to an English one', () => {
    expect(LEGACY_ANCHORS).toEqual({ 've-hbac': 'about', 'hoat-dong': 'activities', 'tin-tuc': 'news', 'tuyen-thanh-vien': 'join', 'lien-he': 'contact' });
  });

  it('reads the English slug and, for old links, the stored value', () => {
    expect(categoryFromSlug('events')).toBe('su-kien');
    expect(categoryFromSlug('tin-tuc')).toBe('tin-tuc');
    expect(categoryFromSlug('nope')).toBeNull();
    expect(categoryFromSlug(null)).toBeNull();
    expect(Object.values(CATEGORY_SLUGS)).toEqual(['news', 'announcements', 'events']);
  });
});

describe('server-rendered meta follows the new paths', () => {
  it.each([['/', true], ['/news', true], ['/news/abc', true], ['/hbaac', true], ['/tin-tuc/abc', false], ['/home', false], ['/api/x', false], ['/assets/a.js', false]])(
    '%s → %s',
    (p, want) => {
      expect(needsMeta(p)).toBe(want);
    },
  );
});

describe('email links', () => {
  it('uses real paths, with or without a trailing slash on the app URL', () => {
    expect(appLink('https://hbac.ndlxiv.workers.dev/', '/home?bill=12')).toBe('https://hbac.ndlxiv.workers.dev/home?bill=12');
    expect(appLink('https://hbac.ndlxiv.workers.dev', '/approvals')).toBe('https://hbac.ndlxiv.workers.dev/approvals');
  });

  it('no longer builds the old #/ hash links', () => {
    const src = readFileSync(new URL('../src/mail/templates.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/#\/(portal|approvals)/);
  });
});

describe('no code builds an old path', () => {
  it.each(['../src/domain/events.ts', '../src/domain/inbox.ts', '../src/seo.ts'])('%s', (file) => {
    const src = readFileSync(new URL(file, import.meta.url), 'utf8');
    expect(src).not.toMatch(/['"`]\/(tin-tuc|dang-nhap|thong-bao|bai-viet|noi-dung)\b/);
  });
});
