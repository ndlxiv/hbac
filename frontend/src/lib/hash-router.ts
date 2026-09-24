/**
 * URL-hash routing: maps `#/tab(?bill=id)` to the active tab.
 *
 * Three things depend on it: a refresh keeps you on the same screen, browser
 * Back/Forward moves between tabs, and deep links in reminder emails open the
 * right tab with the right bill highlighted. Tab values are already slugs, so
 * no separate slug table is needed.
 */

export const Tab = {
  PORTAL: 'portal',
  CREATE: 'create',
  DASHBOARD: 'dashboard',
  APPROVALS: 'approvals',
  SETTINGS: 'settings',
  LOGS: 'logs',
} as const;

export type TabKey = (typeof Tab)[keyof typeof Tab];

export const TAB_VALUES = Object.values(Tab) as TabKey[];

export interface ParsedHash {
  tab: TabKey | null;
  bill: string | null;
}

export function parseHash(): ParsedHash {
  const h = (window.location.hash || '').replace(/^#\/?/, ''); // "approvals?bill=12" | "portal" | ""
  const [tabPart, query] = h.split('?');
  const tab = TAB_VALUES.includes(tabPart as TabKey) ? (tabPart as TabKey) : null;

  let bill: string | null = null;
  if (query) {
    const m = query.match(/(?:^|&)bill=([^&]+)/);
    if (m?.[1]) {
      try {
        bill = decodeURIComponent(m[1]);
      } catch {
        bill = m[1]; // malformed escape: use it raw rather than losing the link
      }
    }
  }
  return { tab, bill };
}
