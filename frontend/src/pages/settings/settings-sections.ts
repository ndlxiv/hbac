import type { Permission } from '@hbac/contract';

/**
 * The club's sections of Cài đặt and how they are grouped (UX audit, 17/10/2026). They sit under the
 * member's own in the one dialog (Plan BY, `account-dialog.ts`): a grouped list, as in GitHub, Polaris,
 * Material's list-detail and iOS Settings; a column of sections beside the open one on a computer,
 * the list itself on a phone, each section opening on its own screen.
 */
export type SettingsKey = 'system' | 'members' | 'roles' | 'automation' | 'connections' | 'analytics';

/** A tab inside a section (Plan DW): each follows its own permission, and a viewer with one sees no tab row. */
export interface SectionTab {
  key: string;
  label: string;
  needs: Permission[];
}

export interface SettingsSection {
  key: SettingsKey;
  label: string;
  /** One line under the label in the column: what is in there, so nobody opens three to find one. */
  hint: string;
  /** The line under the open section's title, when it says more than the hint (Plan BF). */
  about?: string;
  needs: Permission[];
  /** The section's tabs, the first one the viewer may open being the default; none when it is one screen. */
  tabs?: SectionTab[];
}

export interface SettingsGroup {
  label: string;
  sections: SettingsSection[];
}

/**
 * Plan DW (03/12/2026): the club's 11 sections became 6. Members and Ban share one (tabs), so do Vai trò and Cấp tạm;
 * Email, Google Sheets and Kênh ngoài are the cards of Kết nối; Ngân hàng is a card of Thông tin CLB.
 */
export const SETTINGS_GROUPS: SettingsGroup[] = [
  {
    label: 'Câu lạc bộ',
    sections: [
      { key: 'system', label: 'Thông tin CLB', hint: 'Tên CLB, website, ngân hàng cho mã QR', about: 'Tên câu lạc bộ, địa chỉ website dùng trong mail và danh sách ngân hàng cho mã QR.', needs: ['settings.manage'] },
      {
        key: 'members',
        label: 'Thành viên',
        hint: 'Danh sách, ban, nhập CSV',
        needs: ['members.manage', 'teams.manage'],
        tabs: [
          { key: 'list', label: 'Danh sách', needs: ['members.manage'] },
          { key: 'teams', label: 'Ban', needs: ['teams.manage'] },
        ],
      },
      {
        key: 'roles',
        label: 'Vai trò và quyền',
        hint: 'Vai trò, quyền, cấp tạm',
        about: 'Một người giữ được nhiều vai trò; quyền của họ là mọi quyền của các vai trò đó.',
        needs: ['roles.manage', 'grants.post', 'grants.campaign'],
        tabs: [
          { key: 'roles', label: 'Vai trò', needs: ['roles.manage'] },
          { key: 'grants', label: 'Cấp tạm', needs: ['grants.post', 'grants.campaign'] },
        ],
      },
    ],
  },
  {
    label: 'Hệ thống',
    sections: [
      { key: 'automation', label: 'Thông báo tự động', hint: 'Nhắc tự động, thông báo gửi kèm mail', about: 'Các tác vụ chạy theo giờ và loại thông báo nào gửi kèm mail, cho cả CLB.', needs: ['settings.manage'] },
      { key: 'connections', label: 'Kết nối', hint: 'Email, Google Sheets, ntfy, Discord, Telegram', about: 'Nối HBAC với dịch vụ ngoài: gửi mail, đọc Google Sheets, đẩy tin ra kênh chat.', needs: ['settings.manage'] },
      { key: 'analytics', label: 'Dữ liệu phân tích', hint: 'Kỳ thời gian, Power BI, Looker Studio', about: 'Các kỳ CLB khai báo, khoá đọc dữ liệu và các bảng cho Power BI, Looker Studio.', needs: ['analytics.manage'] },
    ],
  },
];

/** The groups a member sees: sections they may open, empty groups left out. */
export function visibleGroups(can: (p: Permission) => boolean): SettingsGroup[] {
  return SETTINGS_GROUPS
    .map((g) => ({ ...g, sections: g.sections.filter((s) => s.needs.some(can)) }))
    .filter((g) => g.sections.length > 0);
}

/** The tabs of a section the viewer may open; with fewer than two there is nothing to choose, so no tab row. */
export function visibleTabs(section: SettingsSection, can: (p: Permission) => boolean): SectionTab[] {
  return (section.tabs ?? []).filter((t) => t.needs.some(can));
}

/** The tab shown: the one asked for in the address if the viewer may open it, else the first they may. */
export function activeTab(section: SettingsSection, asked: string | null, can: (p: Permission) => boolean): string | null {
  const tabs = visibleTabs(section, can);
  return tabs.find((t) => t.key === asked)?.key ?? tabs[0]?.key ?? null;
}
