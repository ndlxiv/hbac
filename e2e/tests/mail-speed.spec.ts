import { expect, test } from '@playwright/test';
import { call, campaign, makeCampaign, people, signIn } from '../support/harness';

// Plan CI: a campaign keeps sending while its screen is open, round after round, with no job tick at all.

test('a list of 60 goes out while the campaign screen is open, without waiting for the job', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1600, height: 900 });
  const id = await makeCampaign('Gửi nhanh CI', people('nhanh', 60));
  expect((await call('POST', `/mail/campaigns/${id}/send`)).ok).toBe(true);
  await page.goto(`/mail/${id}`);
  await expect.poll(async () => (await campaign(id)).sent, { timeout: 30_000 }).toBe(60);
  expect((await campaign(id)).status).toBe('done');
  await expect(page.getByTestId('campaign-progress')).toContainText('Đã gửi 60/60');
});
