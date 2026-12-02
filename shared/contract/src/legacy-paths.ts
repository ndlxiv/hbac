import type { PostCategory } from './types.js';

/**
 * Old Vietnamese URLs and their English replacements (renamed 26/09/2026).
 *
 * Old links live where they cannot be edited: articles shared to Facebook and
 * Zalo, reminder emails already sent, bookmarks. The Worker answers them with
 * a 301 and the SPA maps them the same way for in-app navigation, both from
 * this one table.
 */
const RENAMES: ReadonlyArray<readonly [from: string, to: string]> = [
  ['/tin-tuc', '/news'],
  ['/dang-nhap', '/login'],
  ['/create', '/create-bill'],
  ['/thong-bao', '/notifications'],
  ['/bai-viet', '/posts'],
  ['/noi-dung', '/site-content'],
  // The Tuyển thành viên page was removed (Plan DF, 29/11/2026); its link lives on in mail and shared posts.
  ['/join', '/'],
  // The member home moved from /portal to /home (02/12/2026); links in mail, notifications and bookmarks (`/portal?bill=`) live on.
  ['/portal', '/home'],
];

/** The new path for an old one (sub-paths included), or null if it is not an old path. */
export function legacyPath(pathname: string): string | null {
  for (const [from, to] of RENAMES) {
    if (pathname === from || pathname === `${from}/`) return to;
    // A page folded into the home page takes no sub-path: '/' + '/x' would be '//x', another site's address.
    if (pathname.startsWith(`${from}/`)) return to === '/' ? '/' : to + pathname.slice(from.length);
  }
  return null;
}

/** Landing-page section anchors, old → new. A fragment never reaches the server, so the page maps these. */
export const LEGACY_ANCHORS: Readonly<Record<string, string>> = {
  've-hbac': 'about',
  'hoat-dong': 'activities',
  'tin-tuc': 'news',
  'tuyen-thanh-vien': 'join',
  'lien-he': 'contact',
};

/**
 * News filter in the URL (?category=…), in English. The stored category
 * values stay as they are; only the address changes.
 */
export const CATEGORY_SLUGS: Readonly<Record<PostCategory, string>> = {
  'tin-tuc': 'news',
  'thong-bao': 'announcements',
  'su-kien': 'events',
};

/** Reads ?category=, accepting the English slug and, for old links, the stored value. */
export function categoryFromSlug(slug: string | null | undefined): PostCategory | null {
  if (!slug) return null;
  const hit = (Object.entries(CATEGORY_SLUGS) as Array<[PostCategory, string]>).find(([value, s]) => s === slug || value === slug);
  return hit ? hit[0] : null;
}
