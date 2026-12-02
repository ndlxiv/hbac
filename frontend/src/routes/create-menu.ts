import type { Permission } from '@hbac/contract';
import { BookMarked, CalendarPlus, CircleDollarSign, FileText, FolderKanban, Mail, Megaphone, type LucideIcon } from 'lucide-react';
import { paths } from './paths';

export interface CreateEntry {
  key: string;
  label: string;
  /** Where it starts: a form's own page, or a screen that opens its form on `new` or `compose`. */
  to: string;
  icon: LucideIcon;
  /** The screen it belongs to. */
  home: string;
  permission?: Permission;
  /** Any one of these is enough. */
  anyPermission?: Permission[];
}

// In the order of the sidebar's tabs (Thông báo, Công việc, Sự kiện, Thu/Chi, Tài liệu, Bài viết, Gửi mail), so the
// list reads like the menu beside it.
const ENTRIES: CreateEntry[] = [
  { key: 'announcement', label: 'Thông báo', to: `${paths.notifications}?tab=sent&compose=1`, icon: Megaphone, home: paths.notifications, permission: 'notifications.send' },
  // Anyone in a project adds tasks (Plan AS); the board says why when this member is in none yet.
  { key: 'task', label: 'Công việc', to: `${paths.tasks}?new=1`, icon: FolderKanban, home: paths.tasks },
  { key: 'event', label: 'Sự kiện', to: `${paths.events}?new=1`, icon: CalendarPlus, home: paths.events, permission: 'events.manage' },
  { key: 'bill', label: 'Khoản thu chi', to: paths.create, icon: CircleDollarSign, home: paths.bills },
  { key: 'doc', label: 'Tài liệu', to: paths.docNew, icon: BookMarked, home: paths.docs, permission: 'docs.manage' },
  { key: 'post', label: 'Bài viết', to: paths.postNew, icon: FileText, home: paths.posts, permission: 'posts.manage' },
  { key: 'campaign', label: 'Đợt gửi mail', to: `${paths.mail}?new=1`, icon: Mail, home: paths.mail, anyPermission: ['mail.campaigns', 'mail.draft'] },
];

/**
 * What the phone bar's "+" offers (Plan BY): only what this member may create, with what belongs to
 * the screen they stand on first. One entry means no choice: the button goes straight there (a member always has
 * the khoản and a task, so in practice it is a list).
 */
export function createEntries(can: (p: Permission) => boolean, pathname: string): CreateEntry[] {
  const mine = ENTRIES.filter((e) => (!e.permission || can(e.permission)) && (!e.anyPermission || e.anyPermission.some(can)));
  const here = mine.filter((e) => pathname === e.home || pathname.startsWith(`${e.home}/`));
  return [...here, ...mine.filter((e) => !here.includes(e))];
}
