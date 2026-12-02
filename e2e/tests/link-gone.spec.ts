import { expect, test, type Page } from '@playwright/test';
import { call, callAs, person, signIn, signInAs } from '../support/harness';

// Plan CK: a link (?bill=, ?task=) naming nothing this member may open still opens its dialog and says so,
// whether it is an old numeric link, a UUID, a deleted record, one that is not theirs, or not an id at all.
// The server gives "gone" and "not yours" one answer, so a link never tells a stranger a khoản exists.

const today = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

async function makeBill(description: string, people: string[]): Promise<{ id: number; publicId: string }> {
  const made = await call<{ billId: number }>('POST', '/bills', {
    data: { kind: 'split', description, totalAmount: 100_000, date: today(), paidByMemberId: '1', selectedMembers: people, splitType: 1, sendEmail: false, customAmounts: {} },
  });
  expect(made.ok, made.error).toBe(true);
  const link = await call<{ id: number; publicId: string }>('GET', `/links/bills/${made.data.billId}`);
  expect(link.ok, link.error).toBe(true);
  return { id: made.data.billId, publicId: link.data.publicId };
}

async function expectBillGone(page: Page, address: string) {
  await page.goto(address);
  const dialog = page.getByRole('dialog', { name: 'Khoản' });
  await expect(dialog.getByTestId('bill-gone')).toBeVisible();
  // Closing it takes the dead link out of the address, so a reload does not open it again.
  await dialog.getByRole('button', { name: 'Đóng' }).click();
  await expect(dialog).toBeHidden();
  await expect(page).not.toHaveURL(/bill=[^&]/);
}

test('a khoản that is not theirs: the same 404 as a missing one, and the dialog says it cannot be read', async ({ page }) => {
  const outsider = await person('link-ngoai@e2e.test', 'Người Ngoài Khoản');
  const bill = await makeBill('Khoản không phải của Ngoài', ['1']);

  for (const ref of [bill.publicId, String(bill.id), bill.publicId.toUpperCase()]) {
    const r = await callAs(outsider, 'GET', `/links/bills/${ref}`);
    expect(r.http, ref).toBe(404);
    expect(r.error, ref).toBe('LINK_NOT_FOUND');
  }
  const missing = await callAs(outsider, 'GET', '/links/bills/999999');
  expect([missing.http, missing.error]).toEqual([404, 'LINK_NOT_FOUND']);

  await signInAs(page, outsider);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expectBillGone(page, `/bills?bill=${bill.publicId}`);
  await expectBillGone(page, `/bills?bill=${bill.id}`);
  await expectBillGone(page, `/approvals?bill=${bill.publicId}`);
  await expect(page.getByText('Khoản không phải của Ngoài')).toHaveCount(0);
});

test('a deleted khoản: its UUID link and its old numeric link both say it is gone, on Thu/Chi and Duyệt', async ({ page }) => {
  const bill = await makeBill('Khoản sẽ bị xoá CK', ['1']);
  const removed = await call('DELETE', `/bills/${bill.id}`, { confirm: `#${bill.id}`, reason: 'Thử link hỏng' });
  expect(removed.ok, removed.error).toBe(true);

  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expectBillGone(page, `/bills?bill=${bill.publicId}`);
  await expectBillGone(page, `/bills?bill=${bill.id}`);
  await expectBillGone(page, `/approvals?bill=${bill.publicId}`);
  await expectBillGone(page, `/approvals?bill=${bill.id}`);
});

test('a link that is no id at all says it is gone, and a good link still opens its khoản', async ({ page }) => {
  const bill = await makeBill('Khoản link tốt CK', ['1']);
  await signIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectBillGone(page, '/bills?bill=khong-phai-ma');
  await expectBillGone(page, '/bills?bill=0');

  await page.goto(`/approvals?bill=${bill.id}`);
  await expect(page).toHaveURL(new RegExp(`bill=${bill.publicId}`));
  await expect(page.getByRole('dialog', { name: `Khoản #${bill.id}` }).getByText('Khoản link tốt CK')).toBeVisible();
});

// A link whose lookup fails for another reason (a network blip, a 5xx) says nothing about the khoản: the dialog says
// it could not be opened and offers Thử lại, which opens it once the server answers (Plan CK).
async function failLinks(page: Page, path: string, times: number) {
  let left = times;
  await page.route(`**/api/links/${path}/**`, (route) => {
    if (left <= 0) return route.continue();
    left -= 1;
    return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ success: false, error: 'Máy chủ đang bận.' }) });
  });
  return () => left;
}

test('a khoản link that fails to resolve says so, tries once more by itself, and opens on Thử lại', async ({ page }) => {
  const bill = await makeBill('Khoản link lỗi mạng CK', ['1']);
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });

  for (const screen of ['/bills', '/approvals', '/portal']) {
    // The lookup and its one automatic retry both fail; the third ask (Thử lại) goes through.
    const left = await failLinks(page, 'bills', 2);
    await page.goto(`${screen}?bill=${bill.id}`);
    const failed = page.getByTestId('bill-link-failed');
    await expect(failed, screen).toContainText('Máy chủ đang bận.');
    expect(left(), screen).toBe(0);
    await expect(page.getByTestId('bill-gone')).toHaveCount(0);
    await failed.getByRole('button', { name: 'Thử lại' }).click();
    if (screen === '/portal') {
      // The old link lands on the matching payment row. Its details are one click away.
      await expect(page).toHaveURL(/\/bills\?[^#]*payment=1/);
      await page.getByRole('button', { name: `Xem chi tiết và lịch sử khoản #${bill.id}` }).click();
    }
    await expect(page.getByRole('dialog', { name: `Khoản #${bill.id}` }).getByText('Khoản link lỗi mạng CK')).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`bill=${bill.publicId}`));
    await page.unrouteAll();
  }
});
