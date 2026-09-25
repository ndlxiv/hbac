import type { Permission } from '@hbac/contract';
import {
  Bell, ClipboardCheck, FileText, Home, LayoutTemplate, List, PieChart, Plus, Settings, type LucideIcon,
} from 'lucide-react';

/**
 * Route table.
 *
 * Split in two halves that are governed by different rules:
 *
 *   `publicPaths` — reachable with no account at all. Every addition here
 *   widens the surface anyone on the internet can reach, so the list is short
 *   and deliberate.
 *
 *   `paths` — the member area. Everything here redirects to the login screen
 *   when signed out.
 */
export const publicPaths = {
  home: '/',
  news: '/tin-tuc',
  newsDetail: '/tin-tuc/:slug',
  competition: '/hbaac',
  login: '/dang-nhap',
} as const;

export const paths = {
  portal: '/portal',
  dashboard: '/dashboard',
  create: '/create',
  approvals: '/approvals',
  settings: '/settings',
  posts: '/bai-viet',
  logs: '/logs',
  notifications: '/thong-bao',
  siteContent: '/noi-dung',
} as const;

export type PathKey = keyof typeof paths;

export interface NavItem {
  key: PathKey;
  path: string;
  icon: LucideIcon;
  label: string;
  /** Routes needing a permission are hidden from the nav AND blocked by the guard. */
  permission?: Permission;
}

export const NAV_ITEMS: NavItem[] = [
  { key: 'portal', path: paths.portal, icon: Home, label: 'Cá nhân' },
  { key: 'dashboard', path: paths.dashboard, icon: PieChart, label: 'Thống kê', permission: 'reports.view' },
  { key: 'create', path: paths.create, icon: Plus, label: 'Tạo bill' },
  { key: 'approvals', path: paths.approvals, icon: ClipboardCheck, label: 'Duyệt' },
  { key: 'notifications', path: paths.notifications, icon: Bell, label: 'Thông báo' },
  { key: 'posts', path: paths.posts, icon: FileText, label: 'Bài viết', permission: 'posts.manage' },
  { key: 'siteContent', path: paths.siteContent, icon: LayoutTemplate, label: 'Nội dung trang', permission: 'site.manage' },
  { key: 'settings', path: paths.settings, icon: Settings, label: 'Cài đặt' },
  { key: 'logs', path: paths.logs, icon: List, label: 'Logs', permission: 'logs.view' },
];

export const navFor = (can: (p: Permission) => boolean): NavItem[] =>
  NAV_ITEMS.filter((i) => !i.permission || can(i.permission));

/** Anchors on the club landing page, used by its own header. */
export const homeAnchors = [
  { id: 've-hbac', label: 'Về HBAC' },
  { id: 'hoat-dong', label: 'Hoạt động' },
  { id: 'tin-tuc', label: 'Tin tức' },
  { id: 'tuyen-thanh-vien', label: 'Tuyển thành viên' },
  { id: 'lien-he', label: 'Liên hệ' },
] as const;
