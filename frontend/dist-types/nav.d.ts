import { type LucideIcon } from 'lucide-react';
import { type TabKey } from './lib/hash-router';
export interface NavItem {
    key: TabKey;
    icon: LucideIcon;
    label: string;
}
export declare const NAV_ITEMS: NavItem[];
/**
 * Members get their account, bill creation, their own settings, and Duyệt —
 * where they approve payments on bills THEY own, since only the bill owner can
 * confirm the money actually arrived. Admins see everything.
 */
export declare const MEMBER_TABS: TabKey[];
//# sourceMappingURL=nav.d.ts.map