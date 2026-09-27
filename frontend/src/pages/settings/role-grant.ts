import { PERMISSIONS, PERMISSION_NAMES, isGrantable, type Permission, type RoleSummary } from '@hbac/contract';

/**
 * Mirrors the server's escalation guard so the UI can grey out what would be
 * refused, and say why. The server still decides; this only avoids offering a
 * button that is certain to fail.
 */
export function missingFor(mine: readonly Permission[], role: Pick<RoleSummary, 'isSystem' | 'permissions'>): Permission[] {
  const needed = role.isSystem ? PERMISSION_NAMES : role.permissions;
  return needed.filter((p) => !mine.includes(p));
}

export function grantBlockedReason(mine: readonly Permission[], role: Pick<RoleSummary, 'isSystem' | 'permissions'>): string | null {
  const missing = missingFor(mine, role);
  if (missing.length === 0) return null;
  return `Bạn thiếu quyền: ${missing.map((p) => PERMISSIONS[p].label).join(', ')}`;
}

/** The grantable catalogue grouped for display, in catalogue order (admin-only permissions are never offered). */
export function permissionGroups(): Array<{ group: string; permissions: Permission[] }> {
  const groups = new Map<string, Permission[]>();
  for (const p of PERMISSION_NAMES.filter(isGrantable)) {
    const g = PERMISSIONS[p].group;
    groups.set(g, [...(groups.get(g) ?? []), p]);
  }
  return [...groups].map(([group, permissions]) => ({ group, permissions }));
}
