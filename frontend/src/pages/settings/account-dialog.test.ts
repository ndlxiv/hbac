import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readPreference } from '../../contexts/theme';
import { accountView, assertCurrentTarget, currentSettingsAddress, SETTINGS_LINKS, LEGACY_SETTINGS, MEMBER_PARAMS, settingsFromOldAddress, withAccountDialog } from './account-dialog';

describe('the account settings dialog in the address', () => {
  it('is closed without the key', () => {
    expect(accountView(null, true)).toBeUndefined();
    expect(accountView(null, false)).toBeUndefined();
  });

  it('opens the section asked for, on any screen', () => {
    expect(accountView('bank', true)?.key).toBe('bank');
    expect(accountView('appearance', false)?.key).toBe('appearance');
  });

  it('shows the list on a phone and Hồ sơ on a computer for anything else', () => {
    expect(accountView('menu', false)).toBeNull();
    expect(accountView('menu', true)?.key).toBe('profile');
    expect(accountView('nonsense', false)).toBeNull();
    expect(accountView('', true)?.key).toBe('profile');
  });

  it('sets and takes out its key, keeping the screen’s own', () => {
    expect(withAccountDialog('?task=12', 'bank')).toBe('?task=12&settings=bank');
    expect(withAccountDialog('?task=12&settings=bank', 'appearance')).toBe('?task=12&settings=appearance');
    expect(withAccountDialog('?task=12&settings=bank', null)).toBe('?task=12');
    expect(withAccountDialog('?settings=menu', null)).toBe('');
  });

  it('opens a club section only for someone it was offered to', () => {
    const club = [{ key: 'members', label: 'Thành viên' }];
    expect(accountView('members', true, club)?.key).toBe('members');
    expect(accountView('members', true)?.key).toBe('profile');
    expect(accountView('members', false)).toBeNull();
  });

  it('takes the members table keys away with its section, never the screen’s own', () => {
    expect(MEMBER_PARAMS).toContain('memPage');
    expect(withAccountDialog('?q=mine&page=2&settings=members&mq=an&memPage=3', null)).toBe('?q=mine&page=2');
    expect(withAccountDialog('?settings=members&mq=an', 'connections')).toBe('?settings=connections');
    expect(withAccountDialog('?settings=members&mq=an', 'members')).toBe('?settings=members&mq=an');
  });
});

describe('the old /settings address', () => {
  it('opens its section in the dialog', () => {
    expect(settingsFromOldAddress('?tab=email', 'members', true)).toBe('?settings=connections&connect=email');
    expect(settingsFromOldAddress('?tab=site', 'members', false)).toBe('?settings=site');
    expect(settingsFromOldAddress('?tab=account', 'members', true)).toBe('?settings=profile');
  });

  it('opens the first section on a computer and the list on a phone when none is named', () => {
    expect(settingsFromOldAddress('', 'members', true)).toBe('?settings=members');
    expect(settingsFromOldAddress('', 'members', false)).toBe('?settings=menu');
  });

  it('keeps a members table’s filters under their new names', () => {
    expect(settingsFromOldAddress('?tab=members&state=alumni&q=an&dir=desc&page=2', 'members', true)).toBe('?settings=members&mq=an&mstate=alumni&mdir=desc&memPage=2');
    expect(settingsFromOldAddress('?tab=email&q=an', 'members', true)).toBe('?settings=connections&connect=email');
  });
});

describe('the sections Plan DW moved', () => {
  it('maps every old section to where it went, none dropped', () => {
    expect(Object.keys(LEGACY_SETTINGS).sort()).toEqual(['account', 'banks', 'email', 'google', 'grants', 'password', 'teams', 'webhooks']);
    const go = (key: string) => withAccountDialog('', key);
    expect(go('password')).toBe('?settings=profile');
    expect(go('account')).toBe('?settings=profile');
    expect(go('banks')).toBe('?settings=system&anchor=banks');
    expect(go('teams')).toBe('?settings=members&stab=teams');
    expect(go('grants')).toBe('?settings=roles&stab=grants');
    expect(go('email')).toBe('?settings=connections&connect=email');
    expect(go('google')).toBe('?settings=connections&connect=google');
    expect(go('webhooks')).toBe('?settings=connections');
  });

  it('opens the new section for an old key in the address, and replaces the address', () => {
    expect(accountView('google', true, [{ key: 'connections', label: 'Kết nối' }])?.key).toBe('connections');
    expect(accountView('teams', true, [{ key: 'members', label: 'Thành viên' }])?.key).toBe('members');
    expect(accountView('password', true)?.key).toBe('profile');
    expect(currentSettingsAddress('?task=12&settings=grants')).toBe('?task=12&settings=roles&stab=grants');
    expect(currentSettingsAddress('?settings=webhooks&connect=x')).toBe('?settings=connections');
    expect(currentSettingsAddress('?settings=roles')).toBeNull();
    expect(currentSettingsAddress('?task=1')).toBeNull();
  });

  it('sends the old /settings?tab= addresses through the same table', () => {
    expect(settingsFromOldAddress('?tab=password', 'members', true)).toBe('?settings=profile');
    expect(settingsFromOldAddress('?tab=banks', 'members', true)).toBe('?settings=system&anchor=banks');
    expect(settingsFromOldAddress('?tab=teams', 'members', true)).toBe('?settings=members&stab=teams');
    expect(settingsFromOldAddress('?tab=grants', 'members', true)).toBe('?settings=roles&stab=grants');
    expect(settingsFromOldAddress('?tab=google', 'members', true)).toBe('?settings=connections&connect=google');
    expect(settingsFromOldAddress('?tab=webhooks', 'members', true)).toBe('?settings=connections');
  });

  it('keeps a section’s own keys with it and takes them away when the dialog moves or closes, never the screen’s tab', () => {
    expect(withAccountDialog('?tab=forms&settings=members&stab=teams', null)).toBe('?tab=forms');
    expect(withAccountDialog('?tab=forms&settings=connections&connect=discord', null)).toBe('?tab=forms');
    expect(withAccountDialog('?settings=connections&connect=discord', 'members')).toBe('?settings=members');
    expect(withAccountDialog('?settings=members&stab=teams&mq=an', 'roles')).toBe('?settings=roles');
    expect(withAccountDialog('?settings=members&stab=teams', 'members')).toBe('?settings=members&stab=teams');
  });
});

describe('the app’s own links to Cài đặt', () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) && !/\.test\./.test(n) ? [p] : [];
  });
  const src = files(join(__dirname, '..', '..'));

  it('names only current sections, and builds the address with them', () => {
    for (const t of Object.values(SETTINGS_LINKS)) expect(() => assertCurrentTarget(t)).not.toThrow();
    for (const old of Object.keys(LEGACY_SETTINGS)) expect(() => assertCurrentTarget({ section: old })).toThrow();
    expect(withAccountDialog('?task=1', SETTINGS_LINKS.email)).toBe('?task=1&settings=connections&connect=email');
    expect(withAccountDialog('', SETTINGS_LINKS.google)).toBe('?settings=connections&connect=google');
    expect(withAccountDialog('', SETTINGS_LINKS.teams)).toBe('?settings=members&stab=teams');
  });

  it('is never written by hand: no /settings?tab= link and no old key given to a link builder', () => {
    const old = Object.keys(LEGACY_SETTINGS).join('|');
    const byHand = new RegExp(String.raw`/settings\?tab=|\.(link|open)\(\s*['"](${old})['"]`);
    const found = src.filter((f) => byHand.test(readFileSync(f, 'utf8')) && !/SettingsRedirect|account-dialog/.test(f)).map((f) => f.slice(f.indexOf('src')));
    expect(found).toEqual([]);
  });
});

describe('the stored theme choice', () => {
  it('is the device’s unless a theme was picked', () => {
    expect(readPreference('dark')).toBe('dark');
    expect(readPreference('light')).toBe('light');
    expect(readPreference(null)).toBe('system');
    expect(readPreference('system')).toBe('system');
    expect(readPreference('purple')).toBe('system');
  });
});
