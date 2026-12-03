import type { Permission } from '@hbac/contract';

/**
 * The club's sections of Cài đặt and how they are grouped (UX audit, 17/10/2026). They sit under the
 * member's own in the one dialog (Plan BY, `account-dialog.ts`): a grouped list, as in GitHub, Polaris,
 * Material's list-detail and iOS Settings; a column of sections beside the open one on a computer,
 * the list itself on a phone, each section opening on its own screen.
 */
export type SettingsKey = 'system' | 'email' | 'automation' | 'google' | 'webhooks' | 'banks' | 'members' | 'teams' | 'roles' | 'grants' | 'analytics';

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
      { key: 'grants', label: 'Cấp tạm', hint: 'Đăng 1 bài, gửi 1 đợt mail', about: 'Cho một thành viên trong Ban đăng 1 bài hoặc gửi 1 đợt mail, trong 3 ngày; dùng xong thì quyền tự thu hồi.', needs: ['grants.post', 'grants.campaign'] },
      { key: 'roles', label: 'Vai trò và quyền', hint: 'Vai trò và quyền', about: 'Một người giữ được nhiều vai trò; quyền của họ là mọi quyền của các vai trò đó.', needs: ['roles.manage'] },
    ],
  },
  {
    label: 'Hệ thống',
    sections: [
      { key: 'system', label: 'Thông tin chung', hint: 'Tên CLB, website', about: 'Tên câu lạc bộ và địa chỉ website dùng trong mail.', needs: ['settings.manage'] },
      { key: 'email', label: 'Email', hint: 'Tài khoản gửi mail', about: 'Mọi mail đi từ tài khoản chính; hết hạn mức thì tự sang tài khoản dự phòng.', needs: ['settings.manage'] },
      { key: 'automation', label: 'Thông báo tự động', hint: 'Nhắc tự động, thông báo gửi kèm mail', about: 'Các tác vụ chạy theo giờ và loại thông báo nào gửi kèm mail, cho cả CLB.', needs: ['settings.manage'] },
      { key: 'google', label: 'Google Sheets', hint: 'Đọc Google Sheets', about: 'Kết nối để đọc danh sách và câu trả lời từ Google Sheets', needs: ['settings.manage'] },
      { key: 'webhooks', label: 'Kênh ngoài', hint: 'Đẩy tin ra ntfy, Discord, Telegram', about: 'Gửi một số thông báo của CLB vào kênh chat chung: ntfy, Discord, Telegram hoặc một webhook. Mỗi sự kiện chỉ một tin cho một kênh.', needs: ['settings.manage'] },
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
