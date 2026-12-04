import type { Permission } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { navFor } from '../../routes/paths';
import { activeTab, SETTINGS_GROUPS, visibleGroups, visibleTabs } from './settings-sections';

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

describe('the six club sections (Plan DW)', () => {
  const all = SETTINGS_GROUPS.flatMap((g) => g.sections);
  const section = (key: string) => all.find((s) => s.key === key)!;
  const only = (...held: Permission[]) => (p: Permission) => held.includes(p);

  it('has the six, in their two groups', () => {
    expect(SETTINGS_GROUPS.map((g) => [g.label, g.sections.map((s) => s.key)])).toEqual([
      ['Câu lạc bộ', ['system', 'members', 'roles']],
      ['Hệ thống', ['automation', 'connections', 'analytics']],
    ]);
  });

  it('shows a section to the holder of any of its tabs’ permissions', () => {
    expect(visibleGroups(only('teams.manage')).flatMap((g) => g.sections.map((s) => s.key))).toEqual(['members']);
    expect(visibleGroups(only('grants.campaign')).flatMap((g) => g.sections.map((s) => s.key))).toEqual(['roles']);
    expect(visibleGroups(only('settings.manage')).flatMap((g) => g.sections.map((s) => s.key))).toEqual(['system', 'automation', 'connections']);
  });

  it('shows each tab by its own permission, and no tab row to someone with one', () => {
    expect(visibleTabs(section('members'), only('members.manage', 'teams.manage')).map((t) => t.key)).toEqual(['list', 'teams']);
    expect(visibleTabs(section('members'), only('teams.manage')).map((t) => t.key)).toEqual(['teams']);
    expect(visibleTabs(section('roles'), only('roles.manage', 'grants.post')).map((t) => t.key)).toEqual(['roles', 'grants']);
    expect(visibleTabs(section('roles'), only('grants.post')).map((t) => t.key)).toEqual(['grants']);
    expect(visibleTabs(section('system'), only('settings.manage'))).toEqual([]);
  });

  it('opens on the first tab the viewer may open when the address asks for none or one they may not', () => {
    expect(activeTab(section('members'), null, only('members.manage', 'teams.manage'))).toBe('list');
    expect(activeTab(section('members'), 'teams', only('members.manage', 'teams.manage'))).toBe('teams');
    expect(activeTab(section('members'), null, only('teams.manage'))).toBe('teams');
    expect(activeTab(section('members'), 'list', only('teams.manage'))).toBe('teams');
    expect(activeTab(section('roles'), 'nonsense', only('roles.manage', 'grants.post'))).toBe('roles');
    expect(activeTab(section('connections'), 'teams', only('settings.manage'))).toBeNull();
  });
});
