import { expect, test } from '@playwright/test';
import { call, signIn } from '../support/harness';

// Plan LIVE: a write somebody else makes reaches an open screen without F5, over the member's live channel.

test.beforeEach(async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
});

/** The channel is up once the board's dot is green; it is the same socket the whole app uses. */
async function channelUp(page: import('@playwright/test').Page) {
  await page.goto('/tasks');
  await expect(page.getByTestId('tasks-live')).toHaveAttribute('data-live', 'true', { timeout: 20_000 });
}

test('an event made elsewhere shows on the open list', async ({ page }) => {
  await channelUp(page);
  // Inside the app, so the socket stays open.
  await page.getByRole('link', { name: 'Sự kiện' }).first().click();
  await expect(page).toHaveURL(/\/events/);
  await expect(page.getByText('Họp LIVE E2E')).toHaveCount(0);
  const r = await call('POST', '/events', { data: { title: 'Họp LIVE E2E', kind: 'meeting', location: '', startsAt: '2031-01-01T19:00', lateMinutes: 15, audience: { kind: 'all' } } });
  expect(r.ok).toBe(true);
  await expect(page.getByText('Họp LIVE E2E')).toBeVisible({ timeout: 15_000 });
});

test('a document written elsewhere shows on the open list', async ({ page }) => {
  await channelUp(page);
  await page.getByRole('link', { name: 'Tài liệu' }).first().click();
  await expect(page).toHaveURL(/\/docs/);
  const r = await call('POST', '/docs', { data: { title: 'Quy trình LIVE E2E', category: 'process', summary: '', body: 'Nội dung', links: [], pinned: false, editorRoleIds: [], readerRoleIds: [] } });
  expect(r.ok).toBe(true);
  await expect(page.getByText('Quy trình LIVE E2E')).toBeVisible({ timeout: 15_000 });
});
