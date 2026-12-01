import { expect, test } from '@playwright/test';
import { call, callAs, person, signIn, signInAs, type Person } from '../support/harness';

// Plan DK: Thu/Chi → Toàn CLB lists every khoản of the club to a holder of bills.viewAll (here the administrator),
// filters by "Chờ xác nhận" on request, and is closed to a plain member, on the screen and on the server.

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
      await page.goto('/bills?scope=club&reported=1');
      const list = page.getByTestId('club-bills');
      await expect(list).toBeVisible();

      // The "Chờ xác nhận" refinement: only the khoản with a share reported.
      await expect(list.getByText(`#${waiting}: Sân DK đã báo`)).toBeVisible();
      await expect(list.getByText(`#${quiet}: Nước DK chưa ai báo`)).toHaveCount(0);
      await expect(list.getByText('Người tạo: Phạm Thị Lan DK').first()).toBeVisible();

      // "Tất cả" (the default view) shows the khoản nobody has reported on, found by number and by who created it.
      await page.goto('/bills?scope=club');
      await expect(page.getByTestId('club-bills').getByText(`#${quiet}: Nước DK chưa ai báo`)).toBeVisible();
      await page.getByLabel('Tìm trong các khoản của CLB').fill('nuoc dk chua ai');
      await expect(page.getByTestId('bill-row')).toHaveCount(1);
      await page.getByLabel('Tìm trong các khoản của CLB').fill(`#${waiting}`);
      await expect(page.getByTestId('bill-row').filter({ hasText: `#${waiting}:` })).toHaveCount(1);
      await page.getByLabel('Tìm trong các khoản của CLB').fill('pham thi lan');
      await expect(page.getByTestId('bill-row').first()).toContainText('Người tạo: Phạm Thị Lan DK');

      // The page never scrolls sideways.
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    });
  }
}

test('a row of someone else\'s khoản opens its dialog', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/bills?scope=club');
  await page.getByTestId('bill-row').filter({ hasText: `#${quiet}:` }).click();
  await expect(page.getByRole('dialog').first()).toContainText('Nước DK chưa ai báo');
});
