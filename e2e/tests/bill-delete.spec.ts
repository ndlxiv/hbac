import { expect, test } from '@playwright/test';
import { call, callAs, person, signIn, signInAs, sql } from '../support/harness';

// Plan CG 1: an administrator deletes a khoản for good from its ⋯ menu, after a reason and its number typed back;
// a member never sees that item, and an old link to the khoản says it is gone.

const today = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

test('an administrator deletes a khoản for good, and its old link says it is gone', async ({ page }) => {
  const an = await person('xoa-khoan@e2e.test', 'Người Có Khoản Xoá', { bank: true });
  const made = await call<{ billId: number }>('POST', '/bills', { data: { kind: 'split', description: 'Khoản tạo nhầm CG', totalAmount: 100000, date: today(), paidByMemberId: '1', selectedMembers: ['1', an.id], splitType: 1, sendEmail: false, customAmounts: {} } });
  expect(made.ok).toBe(true);
  const id = made.data.billId;

  // A member on the khoản: no such item in the menu, and the server refuses.
  await signInAs(page, an);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/bills?bill=${id}`);
  const dialog = page.getByRole('dialog', { name: `Khoản #${id}` });
  await expect(dialog.getByText('Khoản tạo nhầm CG')).toBeVisible();
  const menu = dialog.getByRole('button', { name: 'Thao tác với khoản' });
  if (await menu.count()) {
    await menu.click();
    await expect(page.getByRole('menuitem', { name: /Xoá vĩnh viễn/ })).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  expect((await callAs(an, 'DELETE', `/bills/${id}`, { confirm: `#${id}`, reason: 'thử' })).http).toBe(403);

  // The administrator: a later init script wins, so the page signs in as them from the next load.
  await signIn(page);
  await page.goto(`/bills?bill=${id}`);
  await expect(dialog.getByText('Khoản tạo nhầm CG')).toBeVisible();
  await dialog.getByRole('button', { name: 'Thao tác với khoản' }).click();
  await page.getByRole('menuitem', { name: /Xoá vĩnh viễn/ }).click();

  const confirm = page.getByTestId('bill-delete');
  await expect(confirm).toBeVisible();
  const submit = confirm.getByRole('button', { name: 'Xoá vĩnh viễn' });
  await confirm.getByLabel('Lý do xoá').fill('Tạo nhầm khi thử');
  await expect(submit).toBeDisabled();
  await confirm.getByLabel('Gõ lại số khoản để xác nhận').fill(`#${id}`);
  await submit.click();

  await expect(page.getByText(`Đã xoá hẳn khoản #${id}`)).toBeVisible();
  await expect(dialog).toBeHidden();
  expect(sql(`SELECT id FROM bills WHERE id = ${id}`)).toHaveLength(0);
  expect(sql(`SELECT bill_id FROM splits WHERE bill_id = ${id}`)).toHaveLength(0);
  expect(sql(`SELECT id FROM system_log WHERE action = 'DELETE_BILL' AND details LIKE '#${id} %'`).length).toBe(1);

  await page.goto(`/bills?bill=${id}`);
  await expect(page.getByTestId('bill-gone')).toBeVisible();
});
