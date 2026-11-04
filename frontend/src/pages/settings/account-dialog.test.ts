import { describe, expect, it } from 'vitest';
import { readPreference } from '../../contexts/theme';
import { accountView, MEMBER_PARAMS, settingsFromOldAddress, withAccountDialog } from './account-dialog';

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
    expect(withAccountDialog('?task=12&settings=bank', 'password')).toBe('?task=12&settings=password');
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
    expect(withAccountDialog('?settings=members&mq=an', 'email')).toBe('?settings=email');
    expect(withAccountDialog('?settings=members&mq=an', 'members')).toBe('?settings=members&mq=an');
  });
});

describe('the old /settings address', () => {
  it('opens its section in the dialog', () => {
    expect(settingsFromOldAddress('?tab=email', 'members', true)).toBe('?settings=email');
    expect(settingsFromOldAddress('?tab=site', 'members', false)).toBe('?settings=site');
    expect(settingsFromOldAddress('?tab=account', 'members', true)).toBe('?settings=profile');
  });

  it('opens the first section on a computer and the list on a phone when none is named', () => {
    expect(settingsFromOldAddress('', 'members', true)).toBe('?settings=members');
    expect(settingsFromOldAddress('', 'members', false)).toBe('?settings=menu');
  });

  it('keeps a members table’s filters under their new names', () => {
    expect(settingsFromOldAddress('?tab=members&state=alumni&q=an&dir=desc&page=2', 'members', true)).toBe('?settings=members&mq=an&mstate=alumni&mdir=desc&memPage=2');
    expect(settingsFromOldAddress('?tab=email&q=an', 'members', true)).toBe('?settings=email');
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
