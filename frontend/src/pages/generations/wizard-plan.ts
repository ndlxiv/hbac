import type { HandoverNewMember, HandoverPlan } from '@hbac/contract';

/** Someone in the new gen: an existing member (by id) or a newcomer (by email). */
export type PersonKey = `id:${string}` | `email:${string}`;

export interface WizardState {
  gen: { name: string; term: string; startedAt: string };
  newMembers: HandoverNewMember[];
  /** memberId → reason. Present = leaving. */
  leaving: Record<string, string>;
  /** Role sets as edited in step 4, per person. */
  roles: Record<PersonKey, number[]>;
  sendInvites: boolean;
  welcome: string;
}

export const keyOfMember = (memberId: string): PersonKey => `id:${memberId}`;
export const keyOfEmail = (email: string): PersonKey => `email:${email.trim().toLowerCase()}`;

/**
 * Role sets people start step 4 with: staying members keep what they hold,
 * leavers and newcomers hold nothing.
 */
export function initialRoles(members: ReadonlyArray<{ memberId: string; roleIds: number[] }>, leaving: Record<string, string>): Record<PersonKey, number[]> {
  const out: Record<PersonKey, number[]> = {};
  for (const m of members) if (!(m.memberId in leaving)) out[keyOfMember(m.memberId)] = [...m.roleIds];
  return out;
}

const same = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((x) => b.includes(x));

/**
 * The plan sent to the server. Only role sets that differ from today are
 * listed (the server keeps everyone else's roles), plus every newcomer who
 * gets a role. Leavers are never listed: they lose everything regardless.
 */
export function buildPlan(state: WizardState, current: ReadonlyArray<{ memberId: string; roleIds: number[] }>): HandoverPlan {
  const before = new Map(current.map((m) => [m.memberId, m.roleIds]));
  const newEmails = new Set(state.newMembers.map((n) => n.email.trim().toLowerCase()));
  const roles: HandoverPlan['roles'] = [];
  for (const [key, ids] of Object.entries(state.roles) as Array<[PersonKey, number[]]>) {
    if (key.startsWith('id:')) {
      const id = key.slice(3);
      if (id in state.leaving || !before.has(id)) continue;
      if (!same(before.get(id)!, ids)) roles.push({ memberId: id, roleIds: ids });
    } else {
      const email = key.slice(6);
      if (newEmails.has(email) && ids.length > 0) roles.push({ email, roleIds: ids });
    }
  }
  return {
    gen: state.gen,
    newMembers: state.newMembers,
    leaving: Object.entries(state.leaving).map(([memberId, reason]) => ({ memberId, reason })),
    roles,
    sendInvites: state.sendInvites,
    welcome: state.welcome,
  };
}

/** Everyone who will be in the new gen, for step 4's pickers. */
export function peopleInNewGen(
  members: ReadonlyArray<{ memberId: string; fullName: string }>,
  leaving: Record<string, string>,
  newMembers: readonly HandoverNewMember[],
): Array<{ key: PersonKey; name: string; isNew: boolean }> {
  return [
    ...members.filter((m) => !(m.memberId in leaving)).map((m) => ({ key: keyOfMember(m.memberId), name: m.fullName, isNew: false })),
    ...newMembers.map((n) => ({ key: keyOfEmail(n.email), name: n.fullName, isNew: true })),
  ];
}
