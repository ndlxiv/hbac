import type { SiteContent } from './site-content.js';
import { SITE_ABOUT, SITE_ACTIVITIES, SITE_RECRUITMENT } from './site-content-data.js';
import { SITE_COMPETITION } from './site-content-hbaac.js';

/** Every public page's fixed words (Plan CJ), for the server (seo.ts, the sitemap, the library) and the later pages. */
export const SITE_CONTENT: SiteContent = { about: SITE_ABOUT, activities: SITE_ACTIVITIES, recruitment: SITE_RECRUITMENT, competition: SITE_COMPETITION };

/** Whether the public pages show a library picture (its key appears in them): the library keeps its file. */
export function siteContentUses(key: string): boolean {
  return Boolean(key) && JSON.stringify(SITE_CONTENT).includes(key);
}
