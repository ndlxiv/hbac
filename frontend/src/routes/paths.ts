import { ClipboardCheck, Home, List, PieChart, Plus, Settings, type LucideIcon } from 'lucide-react';

/**
 * Route table.
 *
 * Replaces the hand-written hash router. Paths stay the same slugs the old
 * `#/tab` scheme used, so reminder emails already in people's inboxes keep
 * working — see the hash-compatibility redirect in App.tsx.
 */
export const paths = {
  portal: '/portal',
  dashboard: '/dashboard',
  create: '/create',
  approvals: '/approvals',
  settings: '/settings',
  logs: '/logs',
} as const;

export type PathKey = keyof typeof paths;

export interface NavItem {
  key: PathKey;
  path: string;
  icon: LucideIcon;
  label: string;
  /** Admin-only routes are hidden from the nav AND blocked by the guard. */
  adminOnly?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { key: 'portal', path: paths.portal, icon: Home, label: 'Cá nhân' },
  { key: 'dashboard', path: paths.dashboard, icon: PieChart, label: 'Thống kê', adminOnly: true },
  { key: 'create', path: paths.create, icon: Plus, label: 'Tạo bill' },
  { key: 'approvals', path: paths.approvals, icon: ClipboardCheck, label: 'Duyệt' },
  { key: 'settings', path: paths.settings, icon: Settings, label: 'Cài đặt' },
  { key: 'logs', path: paths.logs, icon: List, label: 'Logs', adminOnly: true },
];

export const navFor = (isAdmin: boolean): NavItem[] =>
  NAV_ITEMS.filter((i) => isAdmin || !i.adminOnly);
