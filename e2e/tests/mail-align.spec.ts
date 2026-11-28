import { expect, test } from '@playwright/test';
import { call, makeCampaign, signIn, until } from '../support/harness';

// Plan CG 6: Sửa nhanh aligns a line and sizes a picture as inline styles; the preview draws the mail at a
// computer's width, shrunk to its column, and opens at its real size.

const BODY = '<!doctype html><html><body><p>Dòng căn giữa</p><p><img src="https://hbac.io.vn/logo/ava.webp" alt="Logo"></p></body></html>';

test.beforeEach(async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
});

test('a line is aligned and a picture sized from the toolbar, written inline into the mail', async ({ page }) => {
  const id = await makeCampaign('Căn lề CG', 'Họ tên,Email\nAn,canle@e2e.test', { subject: 'Căn lề', body: BODY });
  await page.goto(`/mail/${id}?step=3`);
  const frame = page.frameLocator('iframe[title^="Mail, bấm"]');
  const center = page.getByRole('toolbar', { name: 'Căn lề' }).getByRole('button', { name: 'Căn giữa' });
  await expect(center).toBeDisabled();

  // The editor marks what can be edited once the mail is in its frame.
  const line = frame.locator('p', { hasText: 'Dòng căn giữa' });
  await expect(line).toHaveAttribute('contenteditable', 'true');
  await line.click();
  await expect(center).toBeEnabled();
  await center.click();
  await expect(center).toHaveAttribute('aria-pressed', 'true');

  await frame.locator('img').click();
  await page.getByTestId('visual-inspector').getByRole('button', { name: 'Vừa' }).click();

  await until('lưu căn lề và cỡ ảnh', async () => {
    const body = (await call<{ body: string }>('GET', `/mail/campaigns/${id}`)).data.body;
    return /<p style="text-align: center">Dòng căn giữa<\/p>/.test(body) && /<img[^>]*style="width: 66%; max-width: 100%; height: auto"/.test(body);
  });
  const saved = (await call<{ body: string }>('GET', `/mail/campaigns/${id}`)).data.body;
  expect(saved).not.toMatch(/contenteditable|data-hbac/);
});

test('the preview is a 1024 px screen shrunk to its column, and opens over the whole screen at its real size', async ({ page }) => {
  const id = await makeCampaign('Xem trước CG', 'Họ tên,Email\nAn,xemtruoc@e2e.test', { subject: 'Xem trước', body: BODY });
  await page.goto(`/mail/${id}?step=4`);
  const frame = page.getByTestId('campaign-preview-frame');
  await expect(frame).toBeVisible();
  await expect(frame.locator('iframe')).toHaveCSS('width', '1024px');
  const scale = Number(await frame.getAttribute('data-scale'));
  expect(scale).toBeGreaterThan(0.3);
  expect(scale).toBeLessThan(1);

  await page.getByRole('button', { name: 'Toàn màn hình' }).click();
  const full = page.getByTestId('preview-full');
  await expect(full).toBeVisible();
  await expect(full.getByTestId('preview-full-screen')).toHaveAttribute('data-scale', '1.000');
  await page.keyboard.press('Escape');
  await expect(full).toBeHidden();
});
