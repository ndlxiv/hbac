import { expect, test } from '@playwright/test';
import { call, callAs, person, signIn, sql, type Person } from '../support/harness';

// Plan AR on the screens: paying the fund back needs the transfer, it can be taken back within 24 hours, and
// "not received" may say why.

// The smallest PNG there is: one transparent pixel.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const today = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
let tien: Person;

test.beforeAll(async () => {
  tien = await person('tien-ar@e2e.test', 'Nguyễn Văn Tiến', { bank: true });
});

test.beforeEach(async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
});

test('paying a reimbursement back asks for the transfer first, and can be taken back the same day', async ({ page }) => {
  const made = await callAs<{ billId: number }>(tien, 'POST', '/bills', { data: { kind: 'reimburse', description: 'Quà thầy AR', totalAmount: 350000, date: today(), paidByMemberId: tien.id, selectedMembers: [], splitType: 1, sendEmail: false, customAmounts: {} } });
  expect(made.ok).toBe(true);
  const id = made.data.billId;
  expect((await call('POST', `/bills/${id}/approve`, {})).ok).toBe(true);

  await page.goto(`/approvals?bill=${id}`);
  const dialog = page.getByRole('dialog').first();
  await expect(dialog.getByTestId('refund-needs-proof')).toBeVisible();
  await dialog.getByRole('button', { name: 'Đã hoàn tiền' }).click();
  await expect(page.getByText(/Đính kèm ảnh giao dịch chuyển tiền ở mục Minh chứng trước/)).toBeVisible();
  expect((await call('POST', `/bills/${id}/reimbursed`, {})).ok).toBe(false);

  // The transfer attached by the one paying.
  expect((await call('POST', `/bills/${id}/attachments`, { data: { filename: 'chuyen-khoan.png', dataBase64: PNG } })).ok).toBe(true);
  await page.reload();
  await expect(page.getByRole('dialog').first().getByTestId('refund-needs-proof')).toHaveCount(0);
  await page.getByRole('dialog').first().getByRole('button', { name: 'Đã hoàn tiền' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Đã hoàn' }).click();
  await expect(page.getByText('Đã ghi nhận hoàn tiền')).toBeVisible();

  // Taken back, with a reason.
  await page.getByRole('dialog').first().getByRole('button', { name: 'Thao tác với khoản' }).click();
  await page.getByRole('menuitem', { name: 'Hoàn tác đã hoàn tiền' }).click();
  const ask = page.getByRole('alertdialog');
  await ask.getByLabel('Lý do').fill('Bấm nhầm, chưa chuyển');
  await ask.getByRole('button', { name: 'Hoàn tác' }).click();
  await expect(page.getByText('Đã hoàn tác, khoản trở lại chờ hoàn')).toBeVisible();
  expect(sql<{ status: string }>(`SELECT status FROM bills WHERE id = ${id}`)[0]!.status).toBe('OPEN');
});

test('"not received" may say why, and the member reads it', async ({ page }) => {
  const made = await call<{ billId: number }>('POST', '/bills', { data: { kind: 'split', description: 'Nước AR', totalAmount: 100000, date: today(), paidByMemberId: '1', selectedMembers: ['1', tien.id], splitType: 1, sendEmail: false, customAmounts: {} } });
  expect(made.ok).toBe(true);
  const id = made.data.billId;
  expect((await callAs(tien, 'POST', `/bills/${id}/confirm-payment`, {})).ok).toBe(true);

  await page.goto(`/bills?bill=${id}`);
  const dialog = page.getByRole('dialog').first();
  await dialog.getByRole('button', { name: 'Thao tác với phần của Nguyễn Văn Tiến' }).click();
  await page.getByRole('menuitem', { name: 'Chưa nhận được' }).click();
  const ask = page.getByRole('alertdialog');
  await ask.getByLabel('Lý do (không bắt buộc)').fill('Chưa thấy giao dịch trong tài khoản');
  await ask.getByRole('button', { name: 'Chưa nhận được' }).click();
  await expect(page.getByText(/về chưa thanh toán/)).toBeVisible();
  const told = sql<{ body: string }>(`SELECT body FROM notifications WHERE member_id = ${tien.id} AND kind = 'PAYMENT_REJECTED' ORDER BY id DESC LIMIT 1`);
  expect(told[0]!.body).toContain('Chưa thấy giao dịch trong tài khoản');
});

test('the club list keeps its date range on reload and can clear it without leaving the club tab', async ({ page }) => {
  const description = 'Khoản chờ xác nhận để lọc ngày';
  const made = await call<{ billId: number }>('POST', '/bills', {
    data: { kind: 'split', description, totalAmount: 100000, date: today(), paidByMemberId: '1', selectedMembers: ['1', tien.id], splitType: 1, sendEmail: false, customAmounts: {} },
  });
  expect(made.ok, made.error).toBe(true);
  expect((await callAs(tien, 'POST', `/bills/${made.data.billId}/confirm-payment`, {})).ok).toBe(true);

  await page.goto('/bills?scope=club&range=2000-01-01..2000-01-01');
  const club = page.getByTestId('club-bills');
  await expect(club.getByText('Không có khoản nào khớp.')).toBeVisible();
  await page.reload();
  await expect(club.getByText(description, { exact: false })).toHaveCount(0);
  await club.getByRole('button', { name: 'Bỏ lọc' }).click();
  await expect(page).toHaveURL(/\?scope=club$/);
  await expect(club.getByText(description, { exact: false })).toBeVisible();
});
