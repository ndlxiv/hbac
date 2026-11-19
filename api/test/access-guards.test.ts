import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { moneyDiffers } from '../src/domain/bill-edit';
import { forCaller, seesEmails } from '../src/domain/members';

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
  it.each(['updateMemberInfo', 'setMemberActive'])('%s checks the escalation guard first', (fn) => {
    const code = body(src('domain/members.ts'), fn);
    expect(code).toContain('assertMayManageMember(env, actor');
    expect(code.indexOf('assertMayManageMember')).toBeLessThan(code.indexOf('env.DB'));
  });
  it('a password-reset link is made only after the escalation guard, for each member', () => {
    const code = body(src('domain/password-reset.ts'), 'sendPasswordResetLinks');
    expect(code).toContain('assertMayManageMember(env, actor, id)');
    expect(code.indexOf('assertMayManageMember')).toBeLessThan(code.indexOf('newToken()'));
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
  it('sends a re-split approved bill back to approval whoever edits it, and a rejected one again (Plan AR)', () => {
    expect(edit).toContain("const status = bill.status === 'OPEN' || resubmit ? 'PENDING_APPROVAL' : bill.status;");
    expect(edit).toContain('billPendingApproval(env, billId)');
  });
  it('checks a new payer and keeps alumni to the description and date', () => {
    expect(edit).toContain("ineligibleForNewBill([payer])");
    expect(edit).toContain("actor.status === 'alumni'");
  });
  it('moves payments on live bills only, and never the payer\'s own share', () => {
    const code = src('domain/approvals.ts');
    expect(body(code, 'reviewPayment')).toContain('assertLive(bill)');
    const settle = body(code, 'settlePayment');
    expect(settle).toContain('assertLive(bill)');
    expect(settle).toContain('String(memberId) === String(bill.paid_by_member_id)');
  });
  it('re-checks who is on a bill when approving it', () => {
    expect(body(src('domain/approvals.ts'), 'approveBill')).toContain('ineligibleForNewBill(people)');
  });
});

describe('leaving the club revokes access to the work too', () => {
  const gen = src('domain/generations.ts');
  it.each(['setMemberStatus', 'startNewGeneration'])('%s takes leavers out of projects and open tasks', (fn) => {
    expect(body(gen, fn)).toContain('releaseMemberStatements(');
  });
  it('finished tasks keep the people who did them', () => {
    expect(body(src('db/tasks.ts').replace('export function releaseMemberStatements', 'export async function releaseMemberStatements'), 'releaseMemberStatements')).toContain("status != 'done'");
  });
});


describe('moneyDiffers: only a real change of figures sends a bill back to approval', () => {
  const bill = { total_amount: 90_000, paid_by_member_id: 1 };
  const custom = [{ member_id: 1, amount: 10_000 }, { member_id: 2, amount: 80_000 }];
  const equal = [{ member_id: 1, amount: 45_000 }, { member_id: 2, amount: 45_000 }];

  it('ignores the same figures sent again, and a description-only edit', () => {
    expect(moneyDiffers(bill, equal, { totalAmount: 90_000, paidByMemberId: '1', selectedMembers: ['2', '1'], splitType: 1 })).toBe(false);
    expect(moneyDiffers(bill, custom, {})).toBe(false);
    expect(moneyDiffers(bill, custom, { totalAmount: 90_000, paidByMemberId: '1', selectedMembers: ['1', '2'], splitType: 2, customAmounts: { 1: 10_000, 2: 80_000 } })).toBe(false);
  });

  it('sees a new total, payer, person or share', () => {
    expect(moneyDiffers(bill, equal, { totalAmount: 5_000_000 })).toBe(true);
    expect(moneyDiffers(bill, equal, { paidByMemberId: '2' })).toBe(true);
    expect(moneyDiffers(bill, equal, { selectedMembers: ['1', '2', '3'], splitType: 1 })).toBe(true);
    // Re-splitting a custom bill equally changes the shares.
    expect(moneyDiffers(bill, custom, { totalAmount: 90_000, selectedMembers: ['1', '2'], splitType: 1 })).toBe(true);
  });
});

describe('other members\' emails', () => {
  const m = { memberId: '2', fullName: 'B', email: 'b@x.vn', bankCode: 'VCB', bankNumber: '1', bankOwner: 'B', roles: [], active: true, status: 'active' as const, genName: null };
  it('are for those who manage membership; everyone sees their own', () => {
    expect(forCaller(m, '1', false).email).toBe('');
    expect(forCaller(m, '2', false).email).toBe('b@x.vn');
    expect(forCaller(m, '1', true).email).toBe('b@x.vn');
    expect(forCaller(m, '1', true).bankNumber).toBe('');
    expect(seesEmails({ permissions: ['members.manage'] })).toBe(true);
    expect(seesEmails({ permissions: ['generations.manage'] })).toBe(true);
    expect(seesEmails({ permissions: ['bills.approve', 'notifications.send'] })).toBe(false);
  });
  it('the profile leaves out the email for others and never sends a reason for leaving', () => {
    const code = src('domain/generations.ts');
    expect(body(code, 'getMemberProfile')).toContain("email: privateToo ? row.email : ''");
    expect(body(code, 'getMemberProfile')).toContain("leftReason: ''");
  });
});
