import { expect, test } from '@playwright/test';
import { call, callAs, person, signIn, signInAs, type Person } from '../support/harness';

// Plan DK: Thu/Chi → Toàn CLB lists every khoản of the club to a holder of bills.viewAll (here the administrator),
// opens without a filter and is closed to a plain member, on the screen and on the server.

const today = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
let lan: Person;
let binh: Person;
let waiting: number;
let quiet: number;

test.beforeAll(async () => {
  lan = await person('lan-dk@e2e.test', 'Phạm Thị Lan DK', { bank: true });
  binh = await person('binh-dk@e2e.test', 'Trần Văn Bình DK', { bank: true });
  const make = async (description: string) => {
    const made = await callAs<{ billId: number }>(lan, 'POST', '/bills', { data: { kind: 'split', description, totalAmount: 200000, date: today(), paidByMemberId: lan.id, selectedMembers: [lan.id, binh.id], splitType: 1, sendEmail: false, customAmounts: {}, allowDuplicate: true } });
    expect(made.ok, made.error).toBe(true);
    expect((await call('POST', `/bills/${made.data.billId}/approve`, {})).ok).toBe(true);
    return made.data.billId;
  };
  waiting = await make('Sân DK đã báo');
  quiet = await make('Nước DK chưa ai báo');
  expect((await callAs(binh, 'POST', `/bills/${waiting}/confirm-payment`, {})).ok).toBe(true);
});

test('a member without bills.viewAll gets no tab and the server refuses the list', async ({ page }) => {
  await signInAs(page, binh);
  await page.goto('/bills');
  await expect(page.getByTestId('bills-page')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Toàn CLB' })).toHaveCount(0);
  const refused = await callAs(binh, 'GET', '/club/bills');
  expect(refused.ok).toBe(false);
  expect(refused.http).toBe(403);
});

for (const { w, h } of [{ w: 390, h: 844 }, { w: 1280, h: 800 }]) {
  for (const theme of ['light', 'dark'] as const) {
    test(`the administrator reads every khoản of the club at ${w}px, ${theme}`, async ({ page }) => {
      await page.addInitScript((t) => { if (window === window.top) localStorage.setItem('hbac-theme', t); }, theme);
      await signIn(page);
      await page.setViewportSize({ width: w, height: h });
      await page.goto('/bills?scope=club');
      const list = page.getByTestId('club-bills');
      await expect(list).toBeVisible();

      const reported = list.getByText(`#${waiting}: Sân DK đã báo`, { exact: true });
      const unreported = list.getByText(`#${quiet}: Nước DK chưa ai báo`, { exact: true });
      const search = page.getByRole('searchbox', { name: 'Tìm trong các khoản của CLB' });
      await expect(reported).toBeVisible();
      await expect(unreported).toBeVisible();

      await search.fill('nuoc dk chua ai');
      await expect(list.getByTestId('bill-row')).toHaveCount(1);
      await expect(unreported).toBeVisible();
      await search.fill(`#${waiting}`);
      await expect(reported).toBeVisible();
      await search.fill('pham thi lan');
      await expect(list.getByTestId('bill-row')).toHaveCount(2);
      await expect(reported).toBeVisible();
      await expect(unreported).toBeVisible();

      // A shared link can still open just the bills with a payment awaiting confirmation.
      await page.goto('/bills?scope=club&stage=reported');
      await expect(reported).toBeVisible();
      await expect(unreported).toHaveCount(0);
      await page.getByRole('button', { name: 'Lọc khoản thu chi, đang bật bộ lọc' }).click();
      await expect(page.getByRole('checkbox', { name: 'Chờ xác nhận' })).toBeChecked();

      // The page never scrolls sideways.
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    });
  }
}

test('a row of someone else\'s khoản opens its dialog', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/bills?scope=club&stage=all');
  await page.getByTestId('bill-row').filter({ hasText: `#${quiet}:` }).click();
  await expect(page.getByRole('dialog').first()).toContainText('Nước DK chưa ai báo');
});
