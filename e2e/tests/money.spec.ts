import { expect, test } from '@playwright/test';
import { call, callAs, person, signIn, signInAs, sql, type Person } from '../support/harness';

// Plan CE A: "không biết mình nợ gì". Bảo owes two people: the administrator (two khoản) and Minh Anh (one).

let bao: Person;
let anh: Person;
const ids: Record<'san' | 'nuoc' | 'ao', number> = { san: 0, nuoc: 0, ao: 0 };

test.beforeAll(async () => {
  bao = await person('bao-ce@e2e.test', 'Trần Quốc Bảo');
  anh = await person('anh-ce@e2e.test', 'Nguyễn Minh Anh', { bank: true });
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const bill = async (who: Person | null, description: string, totalAmount: number, payer: string, people: string[]) => {
    const body = { data: { kind: 'split', description, totalAmount, date: today, paidByMemberId: payer, selectedMembers: people, splitType: 1, sendEmail: false, customAmounts: {}, allowDuplicate: true } };
    const r = who ? await callAs<{ billId: number }>(who, 'POST', '/bills', body) : await call<{ billId: number }>('POST', '/bills', body);
    if (!r.ok) throw new Error(`Không tạo được ${description}: ${r.error}`);
    return Number(r.data.billId);
  };
  ids.san = await bill(null, 'Thuê sân CE', 120000, '1', ['1', bao.id]);
  ids.nuoc = await bill(null, 'Nước họp CE', 80000, '1', ['1', bao.id]);
  ids.ao = await bill(anh, 'In áo CE', 200000, anh.id, [anh.id, bao.id]);
  // Minh Anh's needs the administrator's approval; and it is old: due long ago.
  const ok = await call('POST', `/bills/${ids.ao}/approve`, {});
  if (!ok.ok) throw new Error(`Không duyệt được: ${ok.error}`);
  // Overdue counts from the day it opened (Plan AR): both go back 12 days.
  sql(`UPDATE bills SET bill_date = date('now', '+7 hours', '-12 days'), opened_at = datetime('now', '+7 hours', '-12 days') WHERE id = ${ids.ao}`);
});

test('Thu/Chi says what is still to pay, by person, apart from what was reported', async ({ page }) => {
  await signInAs(page, bao);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/bills?payment=1');
  await expect(page.getByTestId('portal-to-pay')).toContainText('200.000');
  await expect(page.getByTestId('portal-reported')).toHaveCount(0);

  const groups = page.locator('section[aria-labelledby="portal-debts"]').getByTestId('pay-group');
  await expect(groups).toHaveCount(2);
  // The late one first, with the day it was due.
  await expect(groups.first()).toContainText('Trả cho Nguyễn Minh Anh');
  await expect(groups.first()).toContainText(/Hạn \d\d\/\d\d, quá \d+ ngày/);
  const admin = groups.filter({ hasText: 'Trả cho Quản trị E2E' });
  await expect(admin.getByTestId('pay-group-amount')).toContainText('100.000');
  await expect(admin).toContainText('2 khoản');

  // One QR for both: the sum, and both khoản named in the transfer content.
  await admin.getByTestId('pay-open').click();
  const qr = page.getByRole('dialog', { name: /Chuyển 100.000/ });
  await expect(qr).toContainText('2 khoản');
  await expect(qr.getByTestId('transfer-details')).toContainText(`HBAC ${Math.min(ids.san, ids.nuoc)} ${Math.max(ids.san, ids.nuoc)} BAO`);
  await page.keyboard.press('Escape');

  // One "Đã chuyển" for both.
  await admin.getByRole('button', { name: 'Báo đã chuyển 2 khoản cho Quản trị E2E' }).click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('gồm 2 khoản');
  await ask.getByRole('button', { name: 'Đã chuyển khoản' }).click();
  await expect(page.getByText('Đã báo 2 khoản, chờ Quản trị E2E xác nhận')).toBeVisible();

  await expect(page.getByTestId('portal-to-pay')).toContainText('100.000');
  await expect(page.getByTestId('portal-reported')).toContainText('100.000');
  await expect(admin).toContainText('Đã báo chuyển hết');
  // Waiting ones go last.
  await expect(groups.last()).toContainText('Trả cho Quản trị E2E');
});

test('Thu/Chi shows what a member owes instead of the form', async ({ page }) => {
  await signInAs(page, bao);
  await page.goto('/bills');
  await expect(page).toHaveURL(/\/bills/);
  const owed = page.getByTestId('bills-owed');
  await expect(owed).toContainText('Tôi cần trả');
  await expect(owed).toContainText('Trả cho Nguyễn Minh Anh');
  await owed.getByTestId('bills-owed-pay').click();
  await expect(page).toHaveURL(/\/bills\?payment=1/);
});

test('the one who fronted it sees who waits on them in the list', async ({ page }) => {
  await signIn(page);
  await page.goto('/bills');
  const row = page.getByTestId('bill-row').filter({ hasText: 'Thuê sân CE' });
  // Since #116 the compact row carries the title and its state chip; the people waiting on the payer are in the dialog.
  await expect(row).toBeVisible();
  await row.click();
  await expect(page.getByRole('dialog')).toContainText('1 người chờ bạn xác nhận');
  await page.keyboard.press('Escape');
  await expect(row).not.toContainText('chưa thanh toán');
});

test('a phone shows the same groups, a card each, nothing wider than the screen', async ({ page }) => {
  await signInAs(page, bao);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/bills?payment=1');
  const groups = page.locator('section[aria-labelledby="portal-debts-m"]').getByTestId('pay-group');
  await expect(groups.first()).toContainText('Trả cho Nguyễn Minh Anh');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
});
