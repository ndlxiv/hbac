import { expect, test } from '@playwright/test';
import { call, signIn, sql } from '../support/harness';

const sqlMembers = () => sql<{ id: number; email: string }>('SELECT id, email FROM members');

// Cài đặt → Thành viên (Plan CC): what stops a form is said in it, one dialog to edit, dialogs on the native <dialog>.

test.beforeEach(async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
});

test('adding a member says what is wrong beside the field, only once the person is done with it', async ({ page }) => {
  await page.goto('/settings?tab=members');
  await page.getByRole('button', { name: /Thêm/ }).first().click();
  const form = page.getByTestId('member-add-form');
  const name = form.getByLabel('Họ tên');
  const email = form.getByLabel('Email');

  // Nothing is said while typing the first time.
  await name.fill('Thành viên Mới');
  await email.fill('chua-xong');
  await expect(form.getByText('Nhập một email đúng dạng')).toHaveCount(0);

  // Left wrong: said in words, linked to the field, gone once right.
  await email.blur();
  await expect(form.getByText('Nhập một email đúng dạng')).toBeVisible();
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await email.fill('thanhvienmoi@cc.test');
  await expect(form.getByText('Nhập một email đúng dạng')).toHaveCount(0);

  await form.getByRole('button', { name: 'Thêm' }).click();
  await expect(page.getByText('Đã thêm Thành viên Mới')).toBeVisible();
});

test('a send with fields left empty marks them all and goes to the first', async ({ page }) => {
  await page.goto('/settings?tab=members');
  await page.getByRole('button', { name: /Thêm/ }).first().click();
  const form = page.getByTestId('member-add-form');
  await form.getByRole('button', { name: 'Thêm' }).click();
  await expect(form.getByText('Nhập họ tên')).toBeVisible();
  await expect(form.getByLabel('Họ tên')).toBeFocused();
});

test('a member is edited in one dialog, filled with what they are now', async ({ page }) => {
  await call('POST', '/members/import', { rows: [{ fullName: 'Người Sẽ Sửa', email: 'nguoisesua@cc.test' }] });
  await page.goto('/settings?tab=members');
  await page.getByRole('searchbox', { name: 'Tìm thành viên' }).fill('nguoisesua');
  const opener = page.getByRole('button', { name: 'Thao tác với Người Sẽ Sửa' }).first();
  await opener.click();

  const actions = page.getByRole('dialog', { name: 'Thao tác với Người Sẽ Sửa' });
  await expect(actions).toBeVisible();
  // The native dialog: Esc closes it and the focus goes back to the button that opened it.
  await page.keyboard.press('Escape');
  await expect(actions).toHaveCount(0);
  await expect(opener).toBeFocused();

  await opener.click();
  await page.getByRole('button', { name: 'Sửa tên và email' }).click();
  const edit = page.getByTestId('member-edit');
  await expect(edit.getByLabel('Họ tên')).toHaveValue('Người Sẽ Sửa');
  await expect(edit.getByLabel('Email')).toHaveValue('nguoisesua@cc.test');
  await expect(edit.getByRole('button', { name: 'Lưu' })).toBeDisabled();
  await edit.getByLabel('Họ tên').fill('Người Đã Sửa');
  await edit.getByRole('button', { name: 'Lưu' }).click();
  // The toast is in the top layer: seen even with a native dialog just closed over the settings popup.
  await expect(page.getByText('Đã cập nhật')).toBeVisible();
  await expect(page.getByText('Người Đã Sửa').first()).toBeVisible();
});

test('a confirmation is the native dialog: the page behind cannot be reached, Esc cancels', async ({ page }) => {
  await call('POST', '/members/import', { rows: [{ fullName: 'Người Sẽ Khoá', email: 'nguoisekhoa@cc.test' }] });
  await page.goto('/settings?tab=members');
  await page.getByRole('searchbox', { name: 'Tìm thành viên' }).fill('nguoisekhoa');
  await page.getByRole('button', { name: 'Thao tác với Người Sẽ Khoá' }).first().click();
  await page.getByRole('button', { name: 'Khoá tài khoản' }).click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('Khoá tài khoản');
  // Huỷ starts with the focus: one Enter must never lock someone.
  await expect(ask.getByRole('button', { name: 'Huỷ' })).toBeFocused();
  // The top one: Cài đặt under it is a native dialog too (Plan CY 2).
  expect(await page.evaluate(() => Array.from(document.querySelectorAll('dialog:modal')).pop()?.getAttribute('role'))).toBe('alertdialog');
  await page.keyboard.press('Escape');
  await expect(ask).toHaveCount(0);
});

test('a member added by mistake is deleted for good, after their email is typed back', async ({ page }) => {
  await call('POST', '/members/import', { rows: [{ fullName: 'Thêm Nhầm Người', email: 'themnham@cc.test' }] });
  await page.goto('/settings?tab=members');
  await page.getByRole('searchbox', { name: 'Tìm thành viên' }).fill('themnham');
  await page.getByRole('button', { name: 'Thao tác với Thêm Nhầm Người' }).first().click();
  await page.getByRole('button', { name: /Xoá hẳn thành viên/ }).click();

  const dialog = page.getByTestId('member-delete');
  await expect(dialog).toContainText('sẽ bị xoá vĩnh viễn');
  const confirmButton = dialog.getByRole('button', { name: 'Xoá hẳn' });
  await expect(confirmButton).toBeDisabled();
  await dialog.getByLabel('Gõ lại email để xác nhận').fill('sai@cc.test');
  await expect(confirmButton).toBeDisabled();
  await dialog.getByLabel('Gõ lại email để xác nhận').fill('themnham@cc.test');
  await confirmButton.click();

  await expect(page.getByText('Đã xoá hẳn Thêm Nhầm Người')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Thao tác với Thêm Nhầm Người' })).toHaveCount(0);
  const logs = await call<{ logs: Array<{ action: string; details: string }> }>('GET', '/logs', undefined, [{ search: 'themnham', limit: 20 }]);
  expect(logs.data.logs.some((l) => l.action === 'DELETE_MEMBER')).toBe(true);
});

test('a member with a share in a khoản is not deleted: what holds them is named, and rời CLB offered', async ({ page }) => {
  await call('POST', '/members/import', { rows: [{ fullName: 'Có Phần Chia', email: 'cophanchia@cc.test' }] });
  const members = sqlMembers();
  const target = members.find((m) => m.email === 'cophanchia@cc.test')!;
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const bill = await call('POST', '/bills', { data: { kind: 'split', description: 'Nước họp', totalAmount: 200000, date: today, paidByMemberId: '1', selectedMembers: ['1', String(target.id)], splitType: 1, sendEmail: false, customAmounts: {} } });
  expect(bill.ok).toBe(true);

  await page.goto('/settings?tab=members');
  await page.getByRole('searchbox', { name: 'Tìm thành viên' }).fill('cophanchia');
  await page.getByRole('button', { name: 'Thao tác với Có Phần Chia' }).first().click();
  await page.getByRole('button', { name: /Xoá hẳn thành viên/ }).click();
  const blocked = page.getByTestId('member-delete-blocked');
  await expect(blocked).toContainText('1 phần chia trong khoản');
  await expect(page.getByTestId('member-delete').getByRole('button', { name: 'Xoá hẳn' })).toHaveCount(0);
  await blocked.getByRole('button', { name: 'Chuyển thành cựu thành viên' }).click();
  await expect(page.getByRole('dialog', { name: 'Có Phần Chia rời CLB' })).toBeVisible();

  // The server refuses too, whatever the screen.
  const refused = await call('DELETE', '/members/' + target.id, { confirmEmail: 'cophanchia@cc.test' });
  expect(refused.ok).toBe(false);
  expect(refused.error).toContain('phần chia');
});
