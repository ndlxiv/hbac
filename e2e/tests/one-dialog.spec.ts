import { expect, test } from '@playwright/test';
import { call, signIn } from '../support/harness';

// Every dialog is the native one (Plan CY 2, 29/11/2026): what used to be hand-made overlays behaves as before.

const today = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const topDialog = (page: import('@playwright/test').Page) =>
  page.evaluate(() => Array.from(document.querySelectorAll('dialog:modal')).map((d) => d.getAttribute('data-testid') ?? d.getAttribute('role') ?? ''));

test('a khoản on a phone: its ⋯ sheet stands above the dialog, and Esc closes the sheet alone', async ({ page }) => {
  const bill = await call<{ billId: number }>('POST', '/bills', { data: { kind: 'split', description: 'Nước một khung CY', totalAmount: 90000, date: today(), paidByMemberId: '1', selectedMembers: ['1'], splitType: 1, sendEmail: false, customAmounts: {} } });
  expect(bill.ok, bill.error).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await page.goto(`/bills?bill=${bill.data.billId}`);
  const dialog = page.getByTestId('bill-dialog');
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((d) => d.tagName)).toBe('DIALOG');

  await dialog.getByRole('button', { name: 'Thao tác với khoản' }).click();
  const sheet = page.getByTestId('bottom-sheet');
  await expect(sheet).toBeVisible();
  // The sheet is the top dialog, so it can be pressed.
  expect((await topDialog(page)).at(-1)).toBe('bottom-sheet');
  await expect(sheet.getByRole('button', { name: 'Đóng' })).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('a task: Esc cancels an edit in place and keeps the dialog open', async ({ page }) => {
  const project = await call<{ id: number }>('POST', '/projects', { data: { name: 'Dự án một khung CY', description: '', kind: 'event', startsOn: null, endsOn: null, members: [] } });
  expect(project.ok, project.error).toBe(true);
  const task = await call<{ task: { id: number } }>('POST', `/projects/${project.data.id}/tasks`, { data: { title: 'Việc một khung CY', description: '', assigneeIds: ['1'], dueDate: null, priority: 'normal', links: [] } });
  expect(task.ok, task.error).toBe(true);
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  await page.goto(`/tasks?project=${project.data.id}&task=${task.data.task.id}`);
  const dialog = page.getByTestId('task-dialog');
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((d) => d.tagName)).toBe('DIALOG');

  await dialog.getByRole('button', { name: 'Sửa tiêu đề' }).click();
  const title = dialog.getByLabel('Tiêu đề việc');
  await title.fill('Không lưu');
  await page.keyboard.press('Escape');
  await expect(title).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Việc một khung CY').first()).toBeVisible();
  await expect(dialog.getByText('Không lưu')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('Cài đặt with unsaved changes: Esc asks, and staying keeps the dialog', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  await page.goto('/portal?settings=system');
  const settings = page.getByTestId('account-dialog');
  await expect(settings).toBeVisible();
  expect(await settings.evaluate((d) => d.tagName)).toBe('DIALOG');
  await page.getByTestId('settings-system').getByLabel('Địa chỉ website').fill('https://chua-luu.example');

  await page.keyboard.press('Escape');
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('Rời mục này?');
  await ask.getByRole('button', { name: 'Huỷ' }).click();
  await expect(ask).toHaveCount(0);
  await expect(settings).toBeVisible();
  await expect(page.getByTestId('settings-system').getByLabel('Địa chỉ website')).toHaveValue('https://chua-luu.example');

  await page.keyboard.press('Escape');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Rời đi' }).click();
  await expect(settings).toHaveCount(0);
});
