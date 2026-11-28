import { expect, test, type Locator } from '@playwright/test';
import { signIn } from '../support/harness';

// A tick sits in the middle of its row, beside a name and the line under it (28/11/2026: rows of two lines put it
// against the top edge, "Sửa vai trò" first, then other dialogs).

/** How far each visible tick in `scope` is from the vertical middle of the label holding it, in px. */
async function offsets(scope: Locator): Promise<number[]> {
  return scope.locator('label:has(input[type="checkbox"])').evaluateAll((labels) => labels
    .filter((l) => (l as HTMLElement).offsetParent)
    .map((l) => {
      const box = l.getBoundingClientRect();
      const tick = l.querySelector('input[type="checkbox"]')!.getBoundingClientRect();
      return Math.abs(tick.top + tick.height / 2 - (box.top + box.height / 2));
    }));
}

for (const [label, width, height] of [['computer', 1280, 800], ['phone', 390, 844]] as const) {
  test(`ticks sit in the middle of their rows, ${label}`, async ({ page }, info) => {
    await signIn(page);
    await page.setViewportSize({ width, height });

    await page.goto('/portal?settings=roles');
    await page.getByRole('button', { name: 'Tạo vai trò' }).first().click();
    const editor = page.getByRole('dialog', { name: 'Tạo vai trò' });
    await expect(editor.locator('input[type="checkbox"]').first()).toBeVisible();
    const role = await offsets(editor);
    expect(role.length).toBeGreaterThan(10);
    expect(Math.max(...role)).toBeLessThanOrEqual(1.5);
    await editor.screenshot({ path: info.outputPath('role-editor.png') });
    await page.keyboard.press('Escape');

    // Thông báo, Tự động: the kinds of mail; Đã gửi: the composer's two choices.
    await page.goto('/notifications?tab=auto');
    await expect(page.getByTestId('mail-kinds-save')).toBeVisible();
    const kinds = await offsets(page.locator('main'));
    expect(kinds.length).toBeGreaterThan(3);
    expect(Math.max(...kinds)).toBeLessThanOrEqual(1.5);

    await page.goto('/notifications?tab=sent');
    // Below xl the composer opens from its button; the button stands once the screen has loaded.
    if (width < 1280) await page.getByTestId('ann-compose-open').click();
    await expect(page.getByText('Gửi kèm email', { exact: true })).toBeVisible();
    const ann = await offsets(page.locator('section[aria-labelledby="ann-compose"]'));
    expect(ann.length).toBe(2);
    expect(Math.max(...ann)).toBeLessThanOrEqual(1.5);
  });
}
