import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Guards that need D1 to run, pinned by reading the source (as the inbox
 * scoping test does): removing one of these calls reopens a hole found in the
 * RBAC review of 27/09/2026.
 */
const src = (file: string) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
const body = (code: string, fn: string) => {
  const start = code.indexOf(`export async function ${fn}(`);
  expect(start, `${fn} not found`).toBeGreaterThan(-1);
  const next = code.indexOf('\nexport ', start + 1);
  return code.slice(start, next === -1 ? undefined : next);
};

describe('acting on a member needs every permission they hold', () => {
  // Otherwise members.manage changes an administrator's email to its own and resets the password.
  it.each(['updateMemberInfo', 'setMemberActive', 'adminInviteReset'])('%s checks the escalation guard first', (fn) => {
    const code = body(src('domain/members.ts'), fn);
    expect(code).toContain('assertMayManageMember(env, actor');
    expect(code.indexOf('assertMayManageMember')).toBeLessThan(code.indexOf('env.DB'));
  });
  it('the guard runs assertCanGrant over every role the member holds', () => {
    const code = body(src('domain/roles.ts'), 'assertMayManageMember');
    expect(code).toContain('roleIdsOf');
    expect(code).toContain('assertCanGrant(actor, role)');
  });
});

describe('an announcement is its sender\'s and the administrators\'', () => {
  it.each(['deleteAnnouncement', 'getAnnouncementReceipts', 'emailAnnouncement'])('%s checks the owner', (fn) => {
    expect(body(src('domain/inbox.ts'), fn)).toContain('await mustOwnAnnouncement(env, me, id)');
  });
});

describe('bills', () => {
  const edit = body(src('domain/bill-edit.ts'), 'updateBill');
  it('sends a re-split approved bill back to approval unless the editor could approve it', () => {
    expect(edit).toMatch(/bill\.status === 'OPEN' && !can\(actor, 'bills\.approve'\) \? 'PENDING_APPROVAL'/);
    expect(edit).toContain('billPendingApproval(env, billId)');
  });
  it('checks a new payer and keeps alumni to the description and date', () => {
    expect(edit).toContain("ineligibleForNewBill([payer])");
    expect(edit).toContain("actor.status === 'alumni'");
  });
  it('re-checks who is on a bill when approving it', () => {
    expect(body(src('domain/approvals.ts'), 'approveBill')).toContain('ineligibleForNewBill(people)');
  });
});

describe('leaving the club releases a member\'s work', () => {
  const gen = src('domain/generations.ts');
  it.each(['setMemberStatus', 'startNewGeneration'])('%s takes leavers out of projects and open tasks, then tells managers', (fn) => {
    const code = body(gen, fn);
    expect(code).toContain('releaseMemberStatements(');
    expect(code).toContain('tellUnassigned(env, releasedTasks');
  });
  it('finished tasks keep the people who did them', () => {
    expect(body(src('db/tasks.ts').replace('export function releaseMemberStatements', 'export async function releaseMemberStatements'), 'releaseMemberStatements')).toContain("status != 'done'");
  });
});
