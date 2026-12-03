/**
 * Cài đặt, one dialog over any screen (Plan BI, after Claude's settings; since Plan BY it holds every
 * setting, the member's own and the club's): which section is open lives in the address as
 * `?settings=<key>`, so Back closes it and a link opens it at the right section. `menu` is the phone's
 * list of sections.
 */
export type AccountSectionKey = 'profile' | 'bank' | 'notifications' | 'appearance';

export interface SettingsEntry {
  key: string;
  label: string;
}

export interface AccountSection extends SettingsEntry {
  key: AccountSectionKey;
  /** The line under the title, as the club sections have (28/11/2026: without it the two kinds of head differed). */
  about?: string;
}

export const ACCOUNT_SECTIONS: AccountSection[] = [
  { key: 'profile', label: 'Hồ sơ và đăng nhập', about: 'Tên, email và ảnh của bạn, mật khẩu và đăng nhập; vai trò, ban và gen do CLB đặt.' },
  { key: 'bank', label: 'Ngân hàng nhận tiền', about: 'Cần đủ để tạo khoản. Dùng cho mã QR khi người khác trả bạn; chỉ người duyệt khoản thấy.' },
  { key: 'notifications', label: 'Thông báo qua mail' },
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
 * A tab inside a section (Plan DW), the open provider card of Kết nối and the card to scroll to. `stab` and not
 * `tab`: the screens under the dialog (Gửi mail, Duyệt, Thống kê, Thông báo) already own `tab`, and closing the
 * dialog must never take their own away.
 */
export const TAB_PARAM = 'stab';
export const CONNECT_PARAM = 'connect';
export const ANCHOR_PARAM = 'anchor';

/** Which of the dialog's own keys belong to which section: they go when the dialog moves to another section or closes. */
const SECTION_PARAMS: Record<string, readonly string[]> = {
  members: [...MEMBER_PARAMS, TAB_PARAM],
  roles: [TAB_PARAM],
  connections: [CONNECT_PARAM],
  system: [ANCHOR_PARAM],
};

/** Where an address of the dialog points: a section, and inside it a tab, a connection card or a card to scroll to. */
export interface SettingsTarget {
  section: string;
  tab?: string;
  connect?: string;
  anchor?: string;
}

/**
 * The sections before Plan DW (03/12/2026) and where each went. Mail already sent, links shared and the
 * e2e specs carry these, so a row is never dropped (renaming a section again means adding one). `account` is
 * the key `/settings?tab=` used before Plan BY.
 */
export const LEGACY_SETTINGS: Readonly<Record<string, SettingsTarget>> = {
  account: { section: 'profile' },
  password: { section: 'profile' },
  banks: { section: 'system', anchor: 'banks' },
  teams: { section: 'members', tab: 'teams' },
  grants: { section: 'roles', tab: 'grants' },
  email: { section: 'connections', connect: 'email' },
  google: { section: 'connections', connect: 'google' },
  webhooks: { section: 'connections' },
};

/** The section a key stands for today: itself, or where an old section went. */
export function settingsTarget(key: string): SettingsTarget {
  return LEGACY_SETTINGS[key] ?? { section: key };
}

/**
 * What the dialog shows for the value in the address: a section (the member's own, or one of the
 * club's they may open, `club`), the phone's list (`null`), or nothing at all (`undefined`: the
 * dialog is closed). A computer has no list: it opens on Hồ sơ.
 */
export function accountView(value: string | null, wide: boolean, club: SettingsEntry[] = []): SettingsEntry | null | undefined {
  if (value === null) return undefined;
  const key = settingsTarget(value).section;
  const found = [...ACCOUNT_SECTIONS, ...club].find((s) => s.key === key);
  if (found) return found;
  return wide ? ACCOUNT_SECTIONS[0]! : null;
}

/** The keys of every other section go (a key two sections share, like the tab, stays for either); the screen's own stay. */
function dropOtherSectionParams(q: URLSearchParams, section: string | null) {
  const keep = new Set(section ? SECTION_PARAMS[section] ?? [] : []);
  for (const keys of Object.values(SECTION_PARAMS)) for (const k of keys) if (!keep.has(k)) q.delete(k);
}

/**
 * The address's query with the dialog set to `value` (an old section key lands where it moved), or taken
 * out (null); the screen's keys kept and the keys of the sections left behind dropped.
 */
export function withAccountDialog(search: string, value: string | SettingsTarget | null): string {
  const q = new URLSearchParams(search);
  if (value === null) {
    q.delete(SETTINGS_PARAM);
    dropOtherSectionParams(q, null);
  } else {
    // A key from an address may be an old section (it lands where it moved); a target built in the app never is.
    const target = typeof value === 'string' ? settingsTarget(value) : value;
    const legacy = typeof value === 'string' && value in LEGACY_SETTINGS;
    // The tab belongs to the section that was open, which may share its key with the next one.
    const current = q.get(SETTINGS_PARAM);
    if (current !== null && settingsTarget(current).section !== target.section) q.delete(TAB_PARAM);
    q.set(SETTINGS_PARAM, target.section);
    // An old key lands on what it names, not on whatever the section had open before.
    dropOtherSectionParams(q, legacy ? null : target.section);
    for (const [key, v] of [[TAB_PARAM, target.tab], [CONNECT_PARAM, target.connect], [ANCHOR_PARAM, target.anchor]] as const) {
      if (v) q.set(key, v);
    }
  }
  const s = q.toString();
  return s ? `?${s}` : '';
}

/** The in-app link builders refuse a section Plan DW moved: they say where it is now (see `LEGACY_SETTINGS`). */
export function assertCurrentTarget(target: SettingsTarget): SettingsTarget {
  if (target.section in LEGACY_SETTINGS) {
    const now = LEGACY_SETTINGS[target.section]!;
    throw new Error(`Cài đặt: "${target.section}" đã chuyển sang ${JSON.stringify(now)}; dùng địa chỉ mới.`);
  }
  return target;
}

/** The targets the app links to, so no screen builds a section by hand. */
export const SETTINGS_LINKS = {
  email: { section: 'connections', connect: 'email' },
  google: { section: 'connections', connect: 'google' },
  teams: { section: 'members', tab: 'teams' },
  bank: { section: 'bank' },
  menu: { section: 'menu' },
} as const satisfies Record<string, SettingsTarget>;

/** The address with the open section's own key (a tab, a card) set, or taken out (null). */
export function withSectionParam(search: string, key: typeof TAB_PARAM | typeof CONNECT_PARAM | typeof ANCHOR_PARAM, value: string | null): string {
  const q = new URLSearchParams(search);
  if (value === null) q.delete(key);
  else q.set(key, value);
  const s = q.toString();
  return s ? `?${s}` : '';
}

/** The address when it still holds a section Plan DW moved (null when it is already current): the dialog replaces it. */
export function currentSettingsAddress(search: string): string | null {
  const value = new URLSearchParams(search).get(SETTINGS_PARAM);
  if (value === null || !(value in LEGACY_SETTINGS)) return null;
  return withAccountDialog(search, value);
}

const OLD_MEMBER_PARAM: Record<string, string> = { q: 'mq', state: 'mstate', role: 'mrole', gen: 'mgen', team: 'mteam', sort: 'msort', dir: 'mdir', page: 'memPage', size: 'memSize' };

/**
 * `/settings?tab=…` as it was until Plan BY (in mail sent and links shared), for the dialog: its section,
 * and a members table's filters under their new names. No section asked for: the first the member may
 * open on a computer (`first`), the list on a phone. Old section names go through the same table as
 * `?settings=` does.
 */
export function settingsFromOldAddress(search: string, first: string, wide: boolean): string {
  const old = new URLSearchParams(search);
  const tab = old.get('tab');
  const target = settingsTarget(tab || (wide ? first : MENU));
  const q = new URLSearchParams({ [SETTINGS_PARAM]: target.section });
  if (target.tab) q.set(TAB_PARAM, target.tab);
  if (target.connect) q.set(CONNECT_PARAM, target.connect);
  if (target.anchor) q.set(ANCHOR_PARAM, target.anchor);
  if (target.section === 'members' && !target.tab) {
    for (const [from, to] of Object.entries(OLD_MEMBER_PARAM)) {
      const v = old.get(from);
      if (v) q.set(to, v);
    }
  }
  return `?${q.toString()}`;
}
