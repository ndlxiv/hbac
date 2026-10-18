/**
 * The account settings dialog (Plan BI, after Claude's settings): which section is open lives in
 * the address as `?settings=<key>`, over whatever screen the member is on, so Back closes it and a
 * link opens it at the right section. `menu` is the phone's list of sections.
 */
export type AccountSectionKey = 'profile' | 'bank' | 'password' | 'appearance';

export interface AccountSection {
  key: AccountSectionKey;
  label: string;
}

export const ACCOUNT_SECTIONS: AccountSection[] = [
  { key: 'profile', label: 'Hồ sơ' },
  { key: 'bank', label: 'Ngân hàng nhận tiền' },
  { key: 'password', label: 'Mật khẩu và đăng nhập' },
  { key: 'appearance', label: 'Giao diện' },
];

export const SETTINGS_PARAM = 'settings';
export const MENU = 'menu';

/**
 * What the dialog shows for the value in the address: a section, the phone's list (`null`), or
 * nothing at all (`undefined`: the dialog is closed). A computer has no list: it opens on Hồ sơ.
 */
export function accountView(value: string | null, wide: boolean): AccountSection | null | undefined {
  if (value === null) return undefined;
  const found = ACCOUNT_SECTIONS.find((s) => s.key === value);
  if (found) return found;
  return wide ? ACCOUNT_SECTIONS[0]! : null;
}

/** The address's query with the dialog set to `value`, or taken out (null); every other key kept. */
export function withAccountDialog(search: string, value: string | null): string {
  const q = new URLSearchParams(search);
  if (value === null) q.delete(SETTINGS_PARAM);
  else q.set(SETTINGS_PARAM, value);
  const s = q.toString();
  return s ? `?${s}` : '';
}
