import { categoryFromSlug } from './legacy-paths.js';
import type { PostCategory, PostListResult, PublicPostDetail } from './types.js';
import type { SiteContent } from './site-content.js';

/**
 * What a public page's HTML carries so it renders without waiting for the API
 * (Plan AE 4.1). seo.ts fills it with exactly what the public actions answer,
 * and the SPA seeds its cache from it, under the keys its hooks use. Shared so
 * the server and the page can never disagree about which list a URL shows.
 */
export interface PublicBoot {
  siteContent?: SiteContent;
  posts?: { filter: PublicPostFilter; data: PostListResult };
  post?: { slug: string; data: PublicPostDetail };
}

export interface PublicPostFilter {
  category?: PostCategory;
  limit?: number;
  offset?: number;
}

/** Cards on one page of /news. */
export const NEWS_PAGE_SIZE = 6;
/** Cards in the landing page's news section. */
export const LATEST_NEWS_LIMIT = 3;

/** A page number from the URL, or null when it is not a plain positive integer. */
export function parsePageParam(raw: string | undefined): number | null {
  if (raw === undefined) return 1;
  if (!/^[1-9]\d{0,4}$/.test(raw)) return null;
  return Number(raw);
}

/** The list one page of /news shows. */
export function newsListFilter(category: PostCategory | null, page: number): PublicPostFilter {
  return { ...(category ? { category } : {}), limit: NEWS_PAGE_SIZE, offset: (page - 1) * NEWS_PAGE_SIZE };
}

/** The list of posts a public address shows first, or null for none. */
export function postsFilterFor(pathname: string, search: { get(name: string): string | null }): PublicPostFilter | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return { limit: LATEST_NEWS_LIMIT };
  const m = /^\/news(?:\/pages\/([^/]+))?$/.exec(path);
  if (!m) return null;
  const page = parsePageParam(m[1]);
  return page ? newsListFilter(categoryFromSlug(search.get('category')), page) : null;
}

/** The article slug of an address, or null. */
export function articleSlugOf(pathname: string): string | null {
  const m = /^\/news\/([^/]+)\/?$/.exec(pathname);
  if (!m?.[1] || m[1] === 'pages') return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return null;
  }
}
