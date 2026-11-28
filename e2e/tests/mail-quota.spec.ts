import { expect, test } from '@playwright/test';
import { call, makeCampaign, signIn, sql } from '../support/harness';

// Plan CH: what is left to send, counted on mail sent from the web against Gmail's own 500, in one compact card
// (a phone included); a campaign that reached nobody is deleted from the list, one that reached anyone cannot be.

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test('the quota card says what is left out of 500, on a computer and on a phone', async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 810 });
  await page.goto('/mail');
  const total = page.getByTestId('mail-quota-total');
  await expect(total).toContainText(/Còn \d+(\/\d+)? lượt/);
  const budget = (await call<{ budget: number; left: number; accounts: Array<{ budget: number }> }>('GET', '/mail/budget')).data;
  expect(budget.accounts[0]!.budget).toBe(500);
  await expect(total).toContainText(`Còn ${budget.left}/${budget.budget} lượt`);
  // Said once (28/11/2026): one account has no second line repeating the figure, and the days sent are gone.
  await expect(page.getByTestId('account-budgets')).toHaveCount(0);
  await expect(page.getByText('Đã gửi', { exact: false }).filter({ hasText: '/500' })).toHaveCount(0);
  await expect(page.getByText('Mail đã gửi theo ngày')).toHaveCount(0);
  const card = page.getByRole('region', { name: 'Hạn mức gửi mail' });
  expect((await card.boundingBox())!.height).toBeLessThan(80);
  await card.screenshot({ path: info.outputPath('quota-desktop.png') });

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(total).toBeVisible();
  const box = (await card.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await card.screenshot({ path: info.outputPath('quota-phone.png') });
});

test('a campaign that reached nobody is deleted from the list; one that reached anyone cannot be', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 810 });
  const draft = await makeCampaign('Xoá được CH', 'Họ tên,Email\nAn,xoaduoc@e2e.test');
  const sent = await makeCampaign('Đã gửi CH', 'Họ tên,Email\nBình,dagui@e2e.test');
  sql(`UPDATE mail_recipients SET status = 'sent', sent_at = datetime('now', '+7 hours') WHERE campaign_id = ${sent}`);
  sql(`UPDATE mail_campaigns SET status = 'done' WHERE id = ${sent}`);

  await page.goto('/mail');
  await page.getByRole('button', { name: 'Thêm thao tác: Đã gửi CH' }).click();
  await expect(page.getByRole('menuitem', { name: /Xoá đợt gửi/ })).toBeDisabled();
  await expect(page.getByRole('menuitem', { name: /Xoá đợt gửi/ })).toContainText('Đã gửi đi, không xoá được');
  await page.keyboard.press('Escape');
  expect((await call('DELETE', `/mail/campaigns/${sent}`)).ok).toBe(false);

  await page.getByRole('button', { name: 'Thêm thao tác: Xoá được CH' }).click();
  await page.getByRole('menuitem', { name: /Xoá đợt gửi/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Xoá' }).click();
  await expect(page.getByText('Đã xoá đợt gửi "Xoá được CH"')).toBeVisible();
  expect(sql(`SELECT id FROM mail_campaigns WHERE id = ${draft}`)).toHaveLength(0);
});
