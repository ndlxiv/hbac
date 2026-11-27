/**
 * Cài đặt, one dialog over any screen (Plan BI, after Claude's settings; since Plan BY it holds every
 * setting, the member's own and the club's): which section is open lives in the address as
 * `?settings=<key>`, so Back closes it and a link opens it at the right section. `menu` is the phone's
 * list of sections.
 */
export type AccountSectionKey = 'profile' | 'bank' | 'notifications' | 'password' | 'appearance';

export interface SettingsEntry {
  key: string;
  label: string;
}

export interface AccountSection extends SettingsEntry {
  key: AccountSectionKey;
  /** The line under the title, as the club sections have (28/11/2026: without it the two kinds of head differed). */
  about: string;
}

export const ACCOUNT_SECTIONS: AccountSection[] = [
  { key: 'profile', label: 'Hồ sơ', about: 'Tên, email và ảnh của bạn; vai trò, ban và gen do CLB đặt.' },
  { key: 'bank', label: 'Ngân hàng nhận tiền', about: 'Cần đủ để tạo khoản. Dùng cho mã QR khi người khác trả bạn; chỉ người duyệt khoản thấy.' },
  { key: 'notifications', label: 'Thông báo qua mail', about: 'Tắt một nhóm thì không nhận mail nhóm đó; thông báo trong app vẫn đến.' },
  { key: 'password', label: 'Mật khẩu và đăng nhập', about: 'Đổi mật khẩu thì các máy khác phải đăng nhập lại.' },
  { key: 'appearance', label: 'Giao diện', about: 'Chỉ đổi trên máy này.' },
];

export const SETTINGS_PARAM = 'settings';
export const MENU = 'menu';

/**
 * The members table's own keys in the address (`member-table.ts`, `usePaged` with prefix `mem`). They
 * have a prefix because the dialog lies over a screen with its own `q` and `page`, and they go with the section.
 */
export const MEMBER_PARAMS = ['mq', 'mstate', 'mrole', 'mgen', 'mteam', 'msort', 'mdir', 'memPage', 'memSize'];

/**
 * What the dialog shows for the value in the address: a section (the member's own, or one of the
 * club's they may open, `club`), the phone's list (`null`), or nothing at all (`undefined`: the
 * dialog is closed). A computer has no list: it opens on Hồ sơ.
 */
export function accountView(value: string | null, wide: boolean, club: SettingsEntry[] = []): SettingsEntry | null | undefined {
  if (value === null) return undefined;
  const found = [...ACCOUNT_SECTIONS, ...club].find((s) => s.key === value);
  if (found) return found;
  return wide ? ACCOUNT_SECTIONS[0]! : null;
}

/** The address's query with the dialog set to `value`, or taken out (null); the screen's keys kept. */
export function withAccountDialog(search: string, value: string | null): string {
  const q = new URLSearchParams(search);
  if (value === null) q.delete(SETTINGS_PARAM);
  else q.set(SETTINGS_PARAM, value);
  if (value !== 'members') for (const k of MEMBER_PARAMS) q.delete(k);
  const s = q.toString();
  return s ? `?${s}` : '';
}

const OLD_MEMBER_PARAM: Record<string, string> = { q: 'mq', state: 'mstate', role: 'mrole', gen: 'mgen', team: 'mteam', sort: 'msort', dir: 'mdir', page: 'memPage', size: 'memSize' };

/**
 * `/settings?tab=…` as it was until Plan BY (in mail sent and links shared), for the dialog: its section,
 * and a members table's filters under their new names. No section asked for: the first the member may
 * open on a computer (`first`), the list on a phone.
 */
export function settingsFromOldAddress(search: string, first: string, wide: boolean): string {
  const old = new URLSearchParams(search);
  const tab = old.get('tab');
  const section = tab === 'account' ? 'profile' : tab || (wide ? first : MENU);
  const q = new URLSearchParams({ [SETTINGS_PARAM]: section });
  if (section === 'members') {
    for (const [from, to] of Object.entries(OLD_MEMBER_PARAM)) {
      const v = old.get(from);
      if (v) q.set(to, v);
    }
  }
  return `?${q.toString()}`;
}
