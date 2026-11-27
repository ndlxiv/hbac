import { expect, test } from '@playwright/test';
import { call, signIn, sql } from '../support/harness';

// Screens whose address carries a UUID since PR #44: what read the number from the address must read the UUID too.

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test("a profile at its UUID address is named, and its Hoạt động tab loads, from an old numeric link too", async ({ page }) => {
  const [me] = sql<{ public_id: string }>('SELECT public_id FROM members WHERE id = 1');
  for (const ref of [me!.public_id, '1']) {
    await page.goto(`/members/${ref}?tab=activity`);
    await expect(page).toHaveURL(new RegExp(`/members/${me!.public_id}\\?tab=activity$`));
    await expect(page.getByRole('heading', { level: 1, name: 'Hồ sơ thành viên' })).toBeVisible();
    await expect(page).toHaveTitle(/^Hồ sơ thành viên \| HBAC Hub$/);
    await expect(page.getByTestId('activity-panel')).toBeVisible();
    await expect(page.getByText('Không tải được số liệu')).toHaveCount(0);
  }
  const r = await call('GET', `/members/${me!.public_id}/activity`, undefined, ['all']);
  expect(r.ok, r.error).toBe(true);
});

test('a campaign at its UUID address keeps its own bar on a phone, with no menu bar over it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const made = await call<{ id: number; publicId: string }>('POST', '/mail/campaigns', { data: { name: 'Thanh dưới UUID', subject: 'x', body: '<p>x</p>', format: 'html' } });
  expect(made.ok, made.error).toBe(true);
  await page.goto(`/mail/${made.data.publicId}`);
  await expect(page.getByTestId('campaign-bar')).toBeVisible();
  await expect(page.locator('nav.fixed.bottom-0')).toBeHidden();
});

test('the projector heals by itself when the event cannot be read at first: it says why, then shows the code', async ({ page }) => {
  const made = await call<{ id: number; publicId: string }>('POST', '/events', {
    data: { title: 'Chiếu QR tự hồi phục', kind: 'meeting', location: '', startsAt: '2031-01-01T19:00', lateMinutes: 15, audience: { kind: 'all' } },
  });
  expect(made.ok, made.error).toBe(true);
  // The first reads of the event fail as a dropped network or a 5xx would; the page's own retry included.
  let failures = 3;
  await page.route(`**/api/events/${made.data.publicId}`, (route) => {
    if (route.request().method() !== 'GET' || failures <= 0) return route.continue();
    failures -= 1;
    return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ success: false, error: 'Máy chủ đang bận.' }) });
  });
  await page.goto(`/events/${made.data.publicId}/present`);
  await expect(page.getByTestId('present-error')).toContainText('Máy chủ đang bận.');
  await expect(page.getByRole('img', { name: 'Mã QR điểm danh' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('present-error')).toBeHidden();
  expect(failures).toBe(0);
});
