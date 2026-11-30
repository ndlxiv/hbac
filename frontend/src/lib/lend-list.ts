import { foldText, type TempGrant, type TempGrantKind } from '@hbac/contract';

/** Who may be lent to, as the lend list needs them (Plan DI B). */
export interface LendPerson {
  memberId: string;
  fullName: string;
  teamName: string | null;
}

/** People whose name or Ban holds the search, ignoring accents and case ("nguyen" finds "Nguyễn"). Pure. */
export function filterLendPeople<T extends LendPerson>(people: readonly T[], q: string): T[] {
  const needle = foldText(q.trim());
  if (!needle) return [...people];
  return people.filter((p) => foldText(`${p.fullName} ${p.teamName ?? ''}`).includes(needle));
}

/** The grant of this kind still open for a member, if any. */
export function openGrantOf(grants: readonly TempGrant[], memberId: string, kind: TempGrantKind): TempGrant | undefined {
  return grants.find((g) => g.memberId === memberId && g.kind === kind && g.state === 'open');
}

/** The open grants of these kinds (newest first as the server sends them), filtered by the same search. Pure. */
export function openGrants(grants: readonly TempGrant[], kinds: readonly TempGrantKind[], q: string): TempGrant[] {
  const needle = foldText(q.trim());
  return grants.filter((g) => g.state === 'open' && kinds.includes(g.kind) && (!needle || foldText(g.memberName).includes(needle)));
}

/** The grants no longer open (used, expired, taken back) of these kinds, filtered by the search, at most `limit`. */
export function recentGrants(grants: readonly TempGrant[], kinds: readonly TempGrantKind[], q: string, limit = 20): TempGrant[] {
  const needle = foldText(q.trim());
  return grants.filter((g) => g.state !== 'open' && kinds.includes(g.kind) && (!needle || foldText(g.memberName).includes(needle))).slice(0, limit);
}
