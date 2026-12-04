import { expect, test, type Locator } from '@playwright/test';
import { signIn } from '../support/harness';

// 04/12/2026: the Thu/Chi scope box cut its words in half (the field's own padding beat `py-0`), and on a phone the
// post editor's formatting bar slid under a three-line title bar, with the bottom menu over the words.

/** The room a field leaves its line of text. */
const room = (el: Locator) =>
  el.evaluate((n) => {
    const s = getComputedStyle(n);
    return n.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom) - parseFloat(s.lineHeight);
  });

for (const [width, height] of [[390, 760], [1280, 800]] as const) {
  test(`the Thu/Chi scope box shows its words whole, ${width}px`, async ({ page }) => {
    await signIn(page);
    await page.setViewportSize({ width, height });
    await page.goto('/bills');
    const box = page.getByTestId('bills-scope');
    await expect(box).toBeVisible();
    expect(await room(box), 'px of room left over the line of text').toBeGreaterThanOrEqual(0);
  });
}

for (const width of [320, 390]) {
  test(`writing a post on a phone, ${width}px`, async ({ page }) => {
    await signIn(page);
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/posts/new');
    await page.getByLabel(/Tiêu đề/).first().fill('Bài thử trên điện thoại');
    await page.locator('#post-body').fill(Array.from({ length: 60 }, (_, i) => `Đoạn văn số ${i}.`).join('\n\n'));

    // The actions stand at the foot, one line each, and the app's own bottom menu is out of the way.
    const bar = page.getByTestId('post-editor-bar');
    await expect(bar).toBeVisible();
    await expect(page.getByRole('link', { name: 'Trang chủ' })).toBeHidden();
    for (const name of ['Lưu nháp', 'Hẹn giờ', 'Đăng bài']) {
      const b = (await bar.getByRole('button', { name }).boundingBox())!;
      expect(b.height, `${name} wraps`).toBeLessThanOrEqual(48);
    }

    // Scrolled into the body, the formatting bar sticks right under the title bar, not behind it.
    await page.locator('#post-body').evaluate((t) => { const m = t.closest('main')!; m.scrollTo(0, 0); m.scrollTo(0, t.getBoundingClientRect().top + 400); });
    await page.waitForTimeout(200);
    const title = (await page.getByTestId('post-editor-head').boundingBox())!;
    const tools = (await page.getByRole('toolbar', { name: 'Định dạng' }).boundingBox())!;
    expect(tools.y, 'the formatting bar is under the title bar').toBeGreaterThanOrEqual(title.y + title.height - 1);
    expect(tools.y - (title.y + title.height), 'a gap the words show through').toBeLessThanOrEqual(12);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
