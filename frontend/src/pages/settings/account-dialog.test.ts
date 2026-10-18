import { describe, expect, it } from 'vitest';
import { readPreference } from '../../contexts/theme';
import { accountView, withAccountDialog } from './account-dialog';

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
