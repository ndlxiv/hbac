import { ClipboardCheck, Home, List, PieChart, Plus, Settings, type LucideIcon } from 'lucide-react';
import { Tab, type TabKey } from './lib/hash-router';

export interface NavItem {
  key: TabKey;
  icon: LucideIcon;
  label: string;
}

export const NAV_ITEMS: NavItem[] = [
  { key: Tab.PORTAL, icon: Home, label: 'Cá nhân' },
  { key: Tab.DASHBOARD, icon: PieChart, label: 'Thống kê' },
  { key: Tab.CREATE, icon: Plus, label: 'Tạo bill' },
  { key: Tab.APPROVALS, icon: ClipboardCheck, label: 'Duyệt' },
  { key: Tab.SETTINGS, icon: Settings, label: 'Cài đặt' },
  { key: Tab.LOGS, icon: List, label: 'Logs' },
];

/**
 * Members get their account, bill creation, their own settings, and Duyệt —
 * where they approve payments on bills THEY own, since only the bill owner can
 * confirm the money actually arrived. Admins see everything.
 */
export const MEMBER_TABS: TabKey[] = [Tab.PORTAL, Tab.CREATE, Tab.APPROVALS, Tab.SETTINGS];
