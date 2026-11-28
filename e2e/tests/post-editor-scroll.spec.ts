import { expect, test } from '@playwright/test';
import { signIn } from '../support/harness';

// Writing an article scrolls one thing, the page (Plan CQ 3, 28/11/2026): the body grows with its text instead of
// scrolling inside itself, the preview beside it stays put and fits the screen (it was 713 px on a 657 px laptop,
// and turning the wheel over the body made it jump), and the toolbar stays under the title bar.

for (const [width, height] of [[1366, 657], [1440, 900]] as const) {
  test(`the post editor scrolls as one page, ${width}x${height}`, async ({ page }) => {
    await signIn(page);
    await page.setViewportSize({ width, height });
    await page.goto('/posts/new');
    await page.getByLabel(/Tiêu đề/).first().fill('Bài thử cuộn');
    const body = Array.from({ length: 80 }, (_, i) => `## Mục ${i}\n\nĐoạn văn số ${i}, đủ dài để bài cao hơn màn hình nhiều lần.`).join('\n\n');
    await page.locator('#post-body').fill(body);
    await page.waitForTimeout(800);

    const pane = page.getByTestId('post-preview-pane');
    expect(await page.locator('#post-body').evaluate((t) => t.scrollHeight - t.clientHeight), 'the body scrolls inside itself').toBeLessThanOrEqual(1);
    const box = (await pane.boundingBox())!;
    expect(box.y + box.height, 'the preview fits the screen').toBeLessThanOrEqual(height);
    // One scrollbar in the preview, the article's own inside its frame: the pane itself does not scroll.
    expect(await pane.evaluate((el) => el.scrollHeight - el.clientHeight), 'the pane scrolls as well as its frame').toBeLessThanOrEqual(1);
    expect(await pane.evaluate((el) => getComputedStyle(el).overflowY)).not.toMatch(/auto|scroll/);

    // Turn the wheel over the body, from its top down: once the preview has stuck, it never moves.
    await page.locator('#post-body').evaluate((t) => t.closest('main')!.scrollTo(0, 0));
    const at = (await page.locator('#post-body').boundingBox())!;
    await page.mouse.move(at.x + 80, Math.min(at.y + 200, height - 40));
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 120);
    await page.waitForTimeout(200);
    const tops: number[] = [];
    for (let i = 0; i < 20; i++) {
      await page.mouse.wheel(0, 120);
      await page.waitForTimeout(30);
      tops.push(Math.round((await pane.boundingBox())!.y));
    }
    expect(new Set(tops).size, `the preview moved while the body scrolled: ${tops.join(',')}`).toBe(1);

    // The toolbar stands under the title bar, not behind it.
    const tool = (await page.getByRole('button', { name: 'Căn giữa' }).boundingBox())!;
    expect(tool.y).toBeGreaterThanOrEqual(tops[0]! - 20);
    expect(tool.y).toBeGreaterThan(0);
  });
}

// Phóng to opens the article at its own size and closes again, with its button and with Esc (28/11/2026: the
// preview pane's `contain: paint` held the old fixed overlay inside the pane, so Đóng could not be reached).
for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`the zoomed preview opens and closes, ${width}`, async ({ page }, info) => {
    await signIn(page);
    await page.setViewportSize({ width, height });
    await page.goto('/posts/new');
    await page.getByLabel(/Tiêu đề/).first().fill('Bài thử phóng to');
    if (width < 1024) await page.getByRole('tab', { name: 'Xem trước' }).click();
    await page.getByTestId('preview-zoom').click();
    const dialog = page.getByRole('dialog', { name: 'Xem trước bài viết' });
    await expect(dialog).toBeVisible();
    const box = (await dialog.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
    const close = dialog.getByRole('button', { name: 'Đóng xem trước' });
    await expect(close).toBeInViewport();
    await dialog.screenshot({ path: info.outputPath('zoom.png') });
    await close.click();
    await expect(dialog).toBeHidden();
    await page.getByTestId('preview-zoom').click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });
}
