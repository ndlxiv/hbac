import type { Permission } from '@hbac/contract';

/**
 * The sections of Cài đặt and how they are grouped (UX audit, 17/10/2026). Nine
 * sections in one row of tabs read as a wall of words and scrolled sideways on a
 * phone; settings pages are a grouped list instead (GitHub, Polaris, Material's
 * list-detail, iOS Settings): a column of sections beside the open one on a
 * computer, the list itself on a phone, each section opening on its own screen.
 */
export type SettingsKey = 'account' | 'system' | 'email' | 'google' | 'banks' | 'site' | 'members' | 'teams' | 'roles';

export interface SettingsSection {
  key: SettingsKey;
  label: string;
  /** One line under the label in the column: what is in there, so nobody opens three to find one. */
  hint: string;
  /** The line under the open section's title, when it says more than the hint (Plan BF). */
  about?: string;
  needs?: Permission[];
}

export interface SettingsGroup {
  label: string;
  sections: SettingsSection[];
}

export const SETTINGS_GROUPS: SettingsGroup[] = [
  {
    label: 'Cá nhân',
    sections: [{ key: 'account', label: 'Tài khoản', hint: 'Ảnh đại diện, ngân hàng, mật khẩu', about: 'Ảnh đại diện, ngân hàng nhận tiền, mật khẩu' }],
  },
  {
    label: 'Câu lạc bộ',
    sections: [
      { key: 'members', label: 'Thành viên', hint: 'Danh sách, trạng thái, nhập CSV', needs: ['members.manage'] },
      { key: 'teams', label: 'Ban', hint: 'Các ban và người trong ban', about: 'Các ban và người trong từng ban. Ban chỉ để nhóm người, không cấp quyền.', needs: ['teams.manage'] },
      { key: 'roles', label: 'Vai trò', hint: 'Vai trò và quyền', about: 'Một người có thể giữ nhiều vai trò; quyền là tất cả quyền của các vai trò đó.', needs: ['roles.manage'] },
    ],
  },
  {
    label: 'Trang công khai',
    // The landing and HBAAC copy, moved here from its own menu item (Plan X4).
    sections: [{ key: 'site', label: 'Nội dung trang', hint: 'Trang chủ CLB và HBAAC', about: 'Chữ và hình trên trang chủ CLB và trang HBAAC', needs: ['site.manage'] }],
  },
  {
    label: 'Hệ thống',
    sections: [
      { key: 'system', label: 'Thông tin chung', hint: 'Tên CLB, website', about: 'Tên CLB và địa chỉ website dùng trong mail', needs: ['settings.manage'] },
      { key: 'email', label: 'Email', hint: 'Tài khoản gửi mail', about: 'Tài khoản gửi mail của hệ thống', needs: ['settings.manage'] },
      { key: 'google', label: 'Google', hint: 'Đọc Google Sheets', about: 'Kết nối để đọc danh sách và câu trả lời từ Google Sheets', needs: ['settings.manage'] },
      { key: 'banks', label: 'Ngân hàng', hint: 'Ngân hàng cho mã QR', about: 'Danh sách ngân hàng thành viên chọn, và mã BIN để tạo mã QR', needs: ['settings.manage'] },
    ],
  },
];

/** The groups a member sees: sections they may open, empty groups left out. */
export function visibleGroups(can: (p: Permission) => boolean): SettingsGroup[] {
  return SETTINGS_GROUPS
    .map((g) => ({ ...g, sections: g.sections.filter((s) => !s.needs || s.needs.some(can)) }))
    .filter((g) => g.sections.length > 0);
}

/**
 * Which section is open. A key the member may not open falls back to their account.
 * On a phone with more than one section, no key means the list itself (null), so
 * /settings opens on the list and Back from a section returns to it.
 */
export function openSection(requested: string | null, groups: SettingsGroup[], wide: boolean): SettingsSection | null {
  const all = groups.flatMap((g) => g.sections);
  const found = all.find((s) => s.key === requested);
  if (found) return found;
  if (!wide && all.length > 1) return null;
  return all[0] ?? null;
}
