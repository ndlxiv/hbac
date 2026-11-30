import { expect, test } from '@playwright/test';
import { callAs, person, signInAs } from '../support/harness';

// The draft kept on the account can arrive after the form is already in use. Whoever opened a given step and moved on
// stays where they went: step 2 has no `?step`, and the late draft used to read that as "no step asked" and jump ahead.

test('a draft arriving late does not move someone who opened a step and pressed Tiếp', async ({ page }) => {
  const me = await person('nhap-den-muon@e2e.test', 'Người Nháp Đến Muộn', { bank: true });
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const saved = await callAs(me, 'POST', '/bill-draft', { data: { kind: 'split', desc: 'Nháp cũ', amount: 90_000, date: today, payer: me.id, selected: [me.id], mode: 1, custom: {}, tag: '', sendEmail: false, step: 6 } });
  expect(saved.ok, saved.error).toBe(true);

  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route('**/api/bill-draft', async (route) => {
    if (route.request().method() === 'GET') await held;
    await route.continue();
  });
  await signInAs(page, me);
  await page.goto('/create-bill?step=1');
  await page.getByTestId('bill-next').click();
  await expect(page.locator('#bill-desc')).toBeVisible();
  release();
  await expect(page.locator('#bill-desc')).toHaveValue('Nháp cũ');
  await expect(page).toHaveURL(/\/create-bill$/);
});
