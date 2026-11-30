import { expect, test, type Page } from '@playwright/test';
import { person, signIn } from '../support/harness';

// Plan DI B: Cấp tạm from the screen that uses it, with a search without accents; lend, then take back.

for (const [name, size] of [['phone', { width: 390, height: 800 }], ['desktop', { width: 1280, height: 900 }]] as const) {
  test(`Bài viết → Cấp tạm → tìm → Cấp → Thu hồi on a ${name}`, async ({ page }: { page: Page }) => {
    const who = `Nguyễn Lượt ${name}`;
    await person(`lend-${name}@e2e.test`, who);
    await signIn(page);
    await page.setViewportSize(size);
    await page.goto('/posts');
    if (size.width < 768) {
      await page.getByRole('button', { name: 'Thao tác khác với bài viết' }).click();
      await page.getByRole('button', { name: 'Cấp tạm', exact: true }).click();
    } else {
      await page.getByTestId('lend-open-button').click();
    }
    const dialog = page.getByRole('dialog').first();
    await expect(dialog).toContainText('Cấp tạm: Đăng 1 bài');
    // No accents, no capitals.
    await dialog.getByTestId('lend-search').fill(`nguyen luot ${name}`);
    const row = dialog.getByTestId('grant-row');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(who);
    await row.getByRole('button', { name: 'Cấp', exact: true }).click();
    await page.locator('dialog[open]').filter({ hasText: 'dùng xong' }).getByRole('button', { name: 'Cấp', exact: true }).click();
    // Open at the top, ready to take back.
    const open = dialog.getByTestId('lend-open-row');
    await expect(open).toHaveCount(1);
    await expect(open).toContainText(who);
    await open.getByRole('button', { name: 'Thu hồi' }).click();
    await page.locator('dialog[open]').filter({ hasText: 'Thu hồi lượt' }).getByRole('button', { name: 'Thu hồi', exact: true }).click();
    await expect(dialog.getByTestId('lend-open-row')).toHaveCount(0);
    await expect(row.getByRole('button', { name: 'Cấp', exact: true })).toBeVisible();
  });
}
