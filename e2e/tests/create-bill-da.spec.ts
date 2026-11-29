import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { person, signInAs, type Person } from '../support/harness';

// Tạo khoản of one size and fewer words (Plan DA, 29/11/2026): every field 44 px, the controls of Chia cho ai one row of
// one height, each thing said once (no stale draft sentence, the summary figures only), no summary beside the read-back.

let me: Person;
test.beforeAll(async () => {
  me = await person('tao-khoan-da@e2e.test', 'Người Tạo Khoản DA', { bank: true });
  await person('chia-cung-da@e2e.test', 'Người Chia Cùng DA');
});

const height = async (page: Page, selector: string) => Math.round((await page.locator(selector).first().boundingBox())!.height);

for (const [label, width, h] of [['computer', 1440, 900], ['phone', 390, 844]] as const) {
  test(`Tạo khoản reads as one form, ${label}`, async ({ page }) => {
    await page.setViewportSize({ width, height: h });
    await signInAs(page, me);
    await page.goto('/create-bill?step=1');
    const form = page.getByTestId('create-bill');
    await expect(form).toBeVisible();
    await expect(form).not.toContainText('Bản nháp được giữ');
    await page.getByTestId('bill-next').click();

    // Khoản chi: one height, what it is first.
    for (const id of ['#bill-desc', '#bill-amount', '#bill-date']) expect(await height(page, id), id).toBe(44);
    const [desc, amount] = [(await page.locator('#bill-desc').boundingBox())!, (await page.locator('#bill-amount').boundingBox())!];
    expect(desc.y).toBeLessThan(amount.y);
    await expect(form).not.toContainText('Ai đọc cũng biết');
    await page.locator('#bill-desc').fill('Nước uống DA');
    await page.locator('#bill-amount').fill('90000');
    await page.getByTestId('bill-next').click();

    expect(await height(page, '[data-testid="payer-picker"]')).toBe(44);
    await page.getByTestId('bill-next').click();

    // Chia cho ai: how it is split and the search on one row of one height.
    const split = page.getByRole('radiogroup', { name: 'Cách chia' });
    expect(await height(page, '[role="radiogroup"][aria-label="Cách chia"]')).toBe(44);
    expect(await height(page, 'input[type="search"][placeholder="Tìm thành viên"]')).toBe(44);
    await page.locator('input[type="search"][placeholder="Tìm thành viên"]').fill('Chia Cung DA');
    await page.getByRole('checkbox', { name: 'Chọn Người Chia Cùng DA' }).check();
    await split.getByRole('radio', { name: 'Tuỳ chỉnh' }).click();
    // What is missing is said in the bar, not again in the summary.
    await expect(page.getByTestId('bill-bar-status')).toContainText(/thiếu|khác/);
    if (width >= 1024) await expect(page.getByTestId('bill-summary')).not.toContainText('Còn thiếu');
    await split.getByRole('radio', { name: 'Chia đều' }).click();
    await page.getByTestId('bill-next').click();
    await page.getByTestId('bill-next').click();

    // The read-back stands alone.
    await expect(page.getByTestId('bill-review-step')).toBeVisible();
    await expect(page.getByTestId('bill-summary')).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const axe = await new AxeBuilder({ page }).include('[data-testid="create-bill"]').analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);
  });
}
