import type { Permission } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { openSection, SETTINGS_GROUPS, visibleGroups } from './settings-sections';

const admin = () => true;
const plain = (_p: Permission) => false;

describe('the sections of Cài đặt', () => {
  it('shows a plain member only their account, in one group', () => {
    const groups = visibleGroups(plain);
    expect(groups.map((g) => g.label)).toEqual(['Cá nhân']);
    expect(openSection(null, groups, false)?.key).toBe('account');
  });

  it('gives every section a unique key and a hint', () => {
    const all = SETTINGS_GROUPS.flatMap((g) => g.sections);
    expect(new Set(all.map((s) => s.key)).size).toBe(all.length);
    expect(all.every((s) => s.hint.length > 0)).toBe(true);
  });

  it('opens the list on a phone and the account on a computer when no section is asked for', () => {
    const groups = visibleGroups(admin);
    expect(openSection(null, groups, false)).toBeNull();
    expect(openSection(null, groups, true)?.key).toBe('account');
  });

  it('opens the asked section, and never one the member may not open', () => {
    expect(openSection('email', visibleGroups(admin), false)?.key).toBe('email');
    expect(openSection('email', visibleGroups(plain), true)?.key).toBe('account');
    expect(openSection('nonsense', visibleGroups(admin), true)?.key).toBe('account');
  });

  it('shows a section holder only the groups they can open', () => {
    const groups = visibleGroups((p) => p === 'site.manage');
    expect(groups.map((g) => g.label)).toEqual(['Cá nhân', 'Trang công khai']);
  });
});
