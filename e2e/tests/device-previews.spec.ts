import { expect, test, type Locator, type Page } from '@playwright/test';
import { BODY, makeCampaign, signIn } from '../support/harness';

// Previews in a device's real shape (Plan CT, 28/11/2026): a computer's screen at 16:9, a phone's at 9:16, in the
// post editor's pane, in its zoom over the whole screen, and in a campaign's Xem lại with its own full screen.

async function ratio(screen: Locator): Promise<number> {
  const b = (await screen.boundingBox())!;
  return b.width / b.height;
}

async function fitsWindow(page: Page, screen: Locator): Promise<void> {
  const b = (await screen.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(vp.width + 1);
  expect(b.y + b.height).toBeLessThanOrEqual(vp.height + 1);
}

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`the post preview is 16:9 or 9:16, in the pane and over the whole screen, ${width}`, async ({ page }) => {
    await signIn(page);
    await page.setViewportSize({ width, height });
    await page.goto('/posts/new');
    await page.getByLabel(/Tiêu đề/).first().fill('Bài thử khung');
    if (width < 1024) await page.getByRole('tab', { name: 'Xem trước' }).click();
    const screen = page.getByTestId('preview-screen');
    const switcher = page.getByTestId('post-preview').getByRole('radiogroup', { name: 'Khung xem' });

    await switcher.getByRole('radio', { name: 'Máy tính' }).click();
    expect(Math.abs((await ratio(screen)) - 16 / 9)).toBeLessThan(0.02);
    await switcher.getByRole('radio', { name: 'Điện thoại' }).click();
    expect(Math.abs((await ratio(screen)) - 9 / 16)).toBeLessThan(0.01);
    if (width >= 1024) await fitsWindow(page, screen);

    await page.getByTestId('preview-zoom').click();
    const full = page.getByTestId('preview-full-screen');
    await expect(full).toBeVisible();
    expect(Math.abs((await ratio(full)) - 9 / 16)).toBeLessThan(0.01);
    await fitsWindow(page, full);
    await page.getByTestId('preview-full').getByRole('radio', { name: 'Máy tính' }).click();
    expect(Math.abs((await ratio(full)) - 16 / 9)).toBeLessThan(0.02);
    await fitsWindow(page, full);
    await page.keyboard.press('Escape');
    await expect(full).toBeHidden();
  });
}

test('the campaign preview is 16:9 or 9:16 and opens over the whole screen', async ({ page }) => {
  const id = await makeCampaign('Khung CT', 'Họ tên,Email\nAn,khungct@e2e.test', { subject: 'Khung', body: BODY });
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/mail/${id}?step=4`);
  const screen = page.getByTestId('campaign-preview-frame');
  await expect(screen).toBeVisible();
  expect(Math.abs((await ratio(screen)) - 16 / 9)).toBeLessThan(0.02);
  const preview = page.getByTestId('campaign-preview');
  await preview.getByRole('radio', { name: 'Điện thoại' }).click();
  expect(Math.abs((await ratio(page.getByTestId('campaign-preview-frame'))) - 9 / 16)).toBeLessThan(0.01);

  await preview.getByRole('button', { name: 'Toàn màn hình' }).click();
  const full = page.getByTestId('preview-full-screen');
  await expect(full).toBeVisible();
  await fitsWindow(page, full);
  expect(Math.abs((await ratio(full)) - 9 / 16)).toBeLessThan(0.01);
  await page.getByTestId('preview-full').getByRole('button', { name: 'Đóng xem trước' }).click();
  await expect(full).toBeHidden();
});
