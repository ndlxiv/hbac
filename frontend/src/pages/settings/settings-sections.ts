import type { Permission } from '@hbac/contract';

/**
 * The club's sections of Cài đặt and how they are grouped (UX audit, 17/10/2026). They sit under the
 * member's own in the one dialog (Plan BY, `account-dialog.ts`): a grouped list, as in GitHub, Polaris,
 * Material's list-detail and iOS Settings; a column of sections beside the open one on a computer,
 * the list itself on a phone, each section opening on its own screen.
 */
export type SettingsKey = 'system' | 'email' | 'google' | 'banks' | 'site' | 'members' | 'teams' | 'roles' | 'analytics';

export interface SettingsSection {
  key: SettingsKey;
  label: string;
  /** One line under the label in the column: what is in there, so nobody opens three to find one. */
  hint: string;
  /** The line under the open section's title, when it says more than the hint (Plan BF). */
  about?: string;
  needs: Permission[];
}

export interface SettingsGroup {
  label: string;
  sections: SettingsSection[];
}

export const SETTINGS_GROUPS: SettingsGroup[] = [
  {
    label: 'Câu lạc bộ',
    sections: [
      { key: 'members', label: 'Thành viên', hint: 'Danh sách, trạng thái, nhập CSV', needs: ['members.manage'] },
      { key: 'teams', label: 'Ban', hint: 'Các ban và người trong ban', about: 'Các ban và người trong từng ban. Ban chỉ để nhóm người, không cấp quyền.', needs: ['teams.manage'] },
      { key: 'roles', label: 'Vai trò và quyền', hint: 'Vai trò và quyền', about: 'Một người giữ được nhiều vai trò; quyền của họ là mọi quyền của các vai trò đó.', needs: ['roles.manage'] },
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
      { key: 'system', label: 'Thông tin chung', hint: 'Tên CLB, website', about: 'Tên câu lạc bộ và địa chỉ website dùng trong mail.', needs: ['settings.manage'] },
      { key: 'email', label: 'Email', hint: 'Tài khoản gửi mail', about: 'Thông báo khoản, nhắc thanh toán, đợt gửi và lời mời đều đi từ tài khoản này.', needs: ['settings.manage'] },
      { key: 'google', label: 'Google Sheets', hint: 'Đọc Google Sheets', about: 'Kết nối để đọc danh sách và câu trả lời từ Google Sheets', needs: ['settings.manage'] },
      { key: 'analytics', label: 'Dữ liệu phân tích', hint: 'Kỳ thời gian, Power BI, Looker Studio', about: 'Các kỳ CLB khai báo, khoá đọc dữ liệu và các bảng cho Power BI, Looker Studio.', needs: ['analytics.manage'] },
      { key: 'banks', label: 'Ngân hàng', hint: 'Ngân hàng cho mã QR', about: 'Danh sách ngân hàng thành viên chọn, và mã BIN để tạo mã QR', needs: ['settings.manage'] },
    ],
  },
];

/** The groups a member sees: sections they may open, empty groups left out. */
export function visibleGroups(can: (p: Permission) => boolean): SettingsGroup[] {
  return SETTINGS_GROUPS
    .map((g) => ({ ...g, sections: g.sections.filter((s) => s.needs.some(can)) }))
    .filter((g) => g.sections.length > 0);
}
