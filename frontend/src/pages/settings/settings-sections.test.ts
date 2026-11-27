import type { Permission } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { navFor } from '../../routes/paths';
import { SETTINGS_GROUPS, visibleGroups } from './settings-sections';

const plain = (_p: Permission) => false;

describe('the club sections of Cài đặt', () => {
  it('shows a plain member none, though Cài đặt stays in their menu for their own account', () => {
    expect(visibleGroups(plain)).toEqual([]);
    expect(navFor(plain).some((i) => i.key === 'settings')).toBe(true);
  });

  it('gives every section a unique key, a hint and a permission', () => {
    const all = SETTINGS_GROUPS.flatMap((g) => g.sections);
    expect(new Set(all.map((s) => s.key)).size).toBe(all.length);
    expect(all.every((s) => s.hint.length > 0 && s.needs.length > 0)).toBe(true);
    expect(all.some((s) => (s.key as string) === 'account')).toBe(false);
  });

  it('shows a section holder only the groups they can open', () => {
    const groups = visibleGroups((p) => p === 'teams.manage');
    expect(groups.map((g) => g.label)).toEqual(['Câu lạc bộ']);
    // Plan CJ: the public pages' words are fixed in the code, no section edits them.
    expect(SETTINGS_GROUPS.flatMap((g) => g.sections).some((s) => (s.key as string) === 'site')).toBe(false);
  });
});
