import type { Permission } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { navFor, SETTINGS_PERMISSIONS } from '../../routes/paths';
import { openSection, SETTINGS_GROUPS, visibleGroups } from './settings-sections';

const admin = () => true;
const plain = (_p: Permission) => false;

describe('the sections of Cài đặt', () => {
  it('holds the club’s settings only: a plain member sees none, nor Cài đặt in the menu', () => {
    expect(visibleGroups(plain)).toEqual([]);
    expect(openSection(null, visibleGroups(plain), true)).toBeNull();
    expect(navFor(plain).some((i) => i.key === 'settings')).toBe(false);
    expect(navFor(admin).some((i) => i.key === 'settings')).toBe(true);
    expect(navFor((p) => p === 'teams.manage').some((i) => i.key === 'settings')).toBe(true);
  });

  it('gives every section a unique key, a hint and a permission', () => {
    const all = SETTINGS_GROUPS.flatMap((g) => g.sections);
    expect(new Set(all.map((s) => s.key)).size).toBe(all.length);
    expect(all.every((s) => s.hint.length > 0 && s.needs.length > 0)).toBe(true);
    expect(all.some((s) => (s.key as string) === 'account')).toBe(false);
    expect(new Set(SETTINGS_PERMISSIONS)).toEqual(new Set(all.flatMap((s) => s.needs)));
  });

  it('opens the list on a phone and the first section on a computer when none is asked for', () => {
    const groups = visibleGroups(admin);
    expect(openSection(null, groups, false)).toBeNull();
    expect(openSection(null, groups, true)?.key).toBe('members');
  });

  it('opens the asked section, and never one the member may not open', () => {
    expect(openSection('email', visibleGroups(admin), false)?.key).toBe('email');
    const site = visibleGroups((p) => p === 'site.manage');
    expect(openSection('email', site, true)?.key).toBe('site');
    expect(openSection('nonsense', visibleGroups(admin), true)?.key).toBe('members');
  });

  it('shows a section holder only the groups they can open', () => {
    const groups = visibleGroups((p) => p === 'site.manage');
    expect(groups.map((g) => g.label)).toEqual(['Trang công khai']);
  });
});
