import type { Permission } from './permissions.js';

/**
 * A one-time grant (Plan DG C, 29/11/2026): a lead lets one member of their Ban write and publish one article, or write
 * and send one campaign without approval. It ends once used, after TEMP_GRANT_DAYS unused, or when taken back.
 */
export type TempGrantKind = 'post' | 'campaign';
export const TEMP_GRANT_DAYS = 3;
/** The permission that grants each kind. */
export const TEMP_GRANT_PERMISSION: Record<TempGrantKind, Permission> = { post: 'grants.post', campaign: 'grants.campaign' };
export const TEMP_GRANT_LABEL: Record<TempGrantKind, string> = { post: 'Đăng 1 bài', campaign: 'Gửi 1 đợt mail' };

export type TempGrantState = 'open' | 'used' | 'expired' | 'revoked';

export interface TempGrant {
  id: number;
  memberId: string;
  memberName: string;
  kind: TempGrantKind;
  grantedByName: string;
  createdAt: string;
  expiresAt: string;
  /** The article or campaign it was used on, once one was made with it. */
  objectId: number | null;
  usedAt: string | null;
  revokedAt: string | null;
  state: TempGrantState;
}

/** What the caller may see: the grants they gave or may give (their Ban, or everyone with members.manage), and their own. */
export interface TempGrantList {
  grants: TempGrant[];
  mine: TempGrant[];
}

/** Where a grant stands at a moment, from its times. Pure. */
export function tempGrantState(g: { usedAt: string | null; revokedAt: string | null; expiresAt: string }, nowMs: number): TempGrantState {
  if (g.revokedAt) return 'revoked';
  if (g.usedAt) return 'used';
  return Date.parse(g.expiresAt) <= nowMs ? 'expired' : 'open';
}

/** A permission a role adds only for those of its holders who are in that Ban now (Plan DG C). */
export interface RoleTeamPermission {
  teamId: number;
  permission: Permission;
}
