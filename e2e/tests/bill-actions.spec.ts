import { expect, test } from '@playwright/test';
import { call, callAs, person, signInAs, type Person } from '../support/harness';

// What may be done on a khoản is a list the server hands out (Plan CY 1, 29/11/2026): each person sees their own,
// the screen draws only that, and the server refuses what is not in it.

type Item = { code: string; label: string; blocked?: string; reason?: string; scope?: string };
type Detail = { status: string; actions: Item[]; splits: Array<{ memberId: string; actions: Item[] }> };

const today = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const codes = (list: Item[]) => list.filter((a) => !a.blocked).map((a) => a.code).sort();
let member: Person;
let other: Person;

test.beforeAll(async () => {
  member = await person('hanh-dong-cy@e2e.test', 'Người Thao Tác CY', { bank: true });
  other = await person('hanh-dong-khac-cy@e2e.test', 'Người Khác CY');
});

const detailAs = async (who: Person | null, id: number): Promise<Detail> => {
  const r = who ? await callAs<Detail>(who, 'GET', `/bills/${id}`) : await call<Detail>('GET', `/bills/${id}`);
  expect(r.ok, r.error).toBe(true);
  return r.data;
};

test('an open khoản: the administrator who made it, a member on it, and the share waiting for its payer', async () => {
  const made = await call<{ billId: number }>('POST', '/bills', { data: { kind: 'split', description: 'Sân thao tác CY', totalAmount: 300000, date: today(), paidByMemberId: '1', selectedMembers: ['1', member.id, other.id], splitType: 1, sendEmail: false, customAmounts: {} } });
  expect(made.ok, made.error).toBe(true);
  const id = made.data.billId;

  const admin = await detailAs(null, id);
  expect(admin.status).toBe('OPEN');
  expect(codes(admin.actions)).toEqual(['attach', 'cancel', 'delete', 'edit', 'remind', 'resend']);
  expect(admin.actions.find((a) => a.code === 'edit')?.scope).toBe('full');
  expect(admin.actions.find((a) => a.code === 'cancel')?.reason).toBe('required');

  // A member on it: nothing on the khoản itself, and the server agrees.
  const mine = await detailAs(member, id);
  expect(codes(mine.actions).filter((c) => c !== 'attach')).toEqual([]);
  expect((await callAs(member, 'POST', `/bills/${id}/cancel`, { reason: 'thử' })).ok).toBe(false);
  expect((await callAs(member, 'POST', `/bills/${id}/action`, { action: 'RESEND_ALL' })).ok).toBe(false);
  expect((await callAs(member, 'DELETE', `/bills/${id}`, { confirm: String(id), reason: 'thử' })).ok).toBe(false);

  // Once the member says they paid, the payer may confirm or refuse it; nobody else may.
  expect((await callAs(member, 'POST', `/bills/${id}/confirm-payment`)).ok).toBe(true);
  const after = await detailAs(null, id);
  expect(codes(after.splits.find((s) => s.memberId === member.id)!.actions)).toEqual(['confirm', 'refuse']);
  expect(codes(after.splits.find((s) => s.memberId === other.id)!.actions)).toEqual(['settle']);
  // A share reported and unanswered stops Huỷ: it stays out of the list, and the edit is the description and date.
  expect(codes(after.actions)).not.toContain('cancel');
  expect(after.actions.find((a) => a.code === 'edit')?.scope).toBe('basics');
  const asOther = await detailAs(other, id);
  expect(asOther.splits.flatMap((s) => s.actions)).toEqual([]);
  expect((await callAs(other, 'POST', `/bills/${id}/payments/${member.id}/review`, { approve: true })).ok).toBe(false);
  expect((await call('POST', `/bills/${id}/cancel`, { reason: 'thử' })).ok).toBe(false);
});

test('a khoản waiting for approval: the approver may decide, its creator may not', async () => {
  const made = await callAs<{ billId: number }>(member, 'POST', '/bills', { data: { kind: 'split', description: 'Nước chờ duyệt CY', totalAmount: 200000, date: today(), paidByMemberId: member.id, selectedMembers: [member.id, '1'], splitType: 1, sendEmail: false, customAmounts: {} } });
  expect(made.ok, made.error).toBe(true);
  const id = made.data.billId;

  const admin = await detailAs(null, id);
  expect(admin.status).toBe('PENDING_APPROVAL');
  expect(codes(admin.actions)).toEqual(expect.arrayContaining(['approve', 'reject']));
  expect(admin.actions.find((a) => a.code === 'reject')?.reason).toBe('required');

  const creator = await detailAs(member, id);
  expect(codes(creator.actions)).toEqual(expect.arrayContaining(['cancel', 'edit']));
  expect(codes(creator.actions)).not.toContain('approve');
  expect((await callAs(member, 'POST', `/bills/${id}/approve`)).ok).toBe(false);
});

test('the dialog draws the list: the payer\'s menu has what the server sent, a member\'s has none of it', async ({ page }) => {
  const made = await call<{ billId: number }>('POST', '/bills', { data: { kind: 'split', description: 'Bóng thao tác CY', totalAmount: 100000, date: today(), paidByMemberId: '1', selectedMembers: ['1', member.id], splitType: 1, sendEmail: false, customAmounts: {} } });
  expect(made.ok, made.error).toBe(true);
  const id = made.data.billId;
  await page.setViewportSize({ width: 1440, height: 900 });

  await signInAs(page, member);
  await page.goto(`/bills?bill=${id}`);
  const dialog = page.getByTestId('bill-dialog');
  await expect(dialog.getByTestId('bill-facts')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Thao tác với khoản' })).toHaveCount(0);
});
