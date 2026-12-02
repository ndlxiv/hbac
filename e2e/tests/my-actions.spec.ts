import { expect, test } from '@playwright/test';
import { callAs, person, signIn, signInAs } from '../support/harness';

// Plan CN 1: Việc của bạn on Cá nhân, everything waiting on the member, each with the button that does it.

const today = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

test('a member who owes sees what to transfer and to whom; an approver sees the khoản to approve', async ({ page, browser }) => {
  const payer = await person('actions-payer@e2e.test', 'Người Ứng Việc', { bank: true });
  const owes = await person('actions-owes@e2e.test', 'Người Nợ Việc', { bank: true });
  const made = await callAs<{ billId: number }>(payer, 'POST', '/bills', { data: { kind: 'split', description: 'Khoản việc của bạn', totalAmount: 100_000, date: today(), paidByMemberId: payer.id, selectedMembers: [payer.id, owes.id], splitType: 1, sendEmail: false, customAmounts: {} } });
  expect(made.ok, made.error).toBe(true);

  // The administrator approves khoản: it waits on them first.
  await signIn(page);
  await page.goto('/home');
  const mine = page.getByTestId('my-actions');
  await expect(mine.getByTestId('my-action-approve')).toContainText('khoản chờ bạn duyệt');
  await mine.getByTestId('my-action-approve').getByRole('link', { name: 'Duyệt' }).click();
  await expect(page).toHaveURL(/\/bills\?section=work/);
  const approved = await callAs(owes, 'GET', '/me/actions');
  expect(approved.ok).toBe(true);

  // Once approved the member owes it, and Cá nhân says so first.
  const admin = await browser.newPage();
  await signIn(admin);
  const { call } = await import('../support/harness');
  expect((await call('POST', `/bills/${made.data.billId}/approve`)).ok).toBe(true);
  await admin.close();
  const other = await browser.newPage();
  await signInAs(other, owes);
  await other.goto('/home');
  await expect(other.getByTestId('my-action-pay')).toContainText('Chuyển 50.000');
  await expect(other.getByTestId('my-action-pay')).toContainText('Người Ứng Việc');
  await other.close();
});

test('a member with nothing waiting is told they are done', async ({ page }) => {
  const done = await person('actions-done@e2e.test', 'Người Xong Việc', { bank: true });
  await signInAs(page, done);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/home');
  await expect(page.getByTestId('my-actions-done')).toContainText('Bạn đã xong hết việc');
});
