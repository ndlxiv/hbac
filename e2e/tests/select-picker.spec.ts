import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signIn } from '../support/harness';

// Every choice from a list is Select (Plan CZ, 29/11/2026): with a mouse its open list is drawn in the club's look
// (appearance: base-select), picked by mouse or keyboard as before; a phone keeps its own picker.

const roleFilter = (page: Page) => page.getByTestId('account-dialog').locator('#member-filter-role');

for (const scheme of ['light', 'dark'] as const) {
  test(`a computer: the list opens in the club's look, picked by mouse and keyboard, ${scheme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page);
    await page.goto('/portal?settings=members');
    // The filters sit behind the one Lọc button (PR #116).
    await page.getByTestId('member-filter-button').click();
    const select = roleFilter(page);
    await expect(select).toBeVisible();
    expect(await select.evaluate((el) => getComputedStyle(el).appearance)).toBe('base-select');

    // The mouse: open, pick the second choice.
    await select.click();
    expect(await select.evaluate((el) => el.matches(':open'))).toBe(true);
    const picked = await select.locator('option').nth(1).textContent();
    await select.locator('option').nth(1).click();
    expect(await select.evaluate((el) => el.matches(':open'))).toBe(false);
    await expect(select).toHaveValue((await select.locator('option').nth(1).getAttribute('value'))!);
    expect(picked).toBeTruthy();

    // The keyboard: back to the first choice.
    // Space opens it, as a select always opened; Enter picks.
    await select.focus();
    await page.keyboard.press('Space');
    expect(await select.evaluate((el) => el.matches(':open'))).toBe(true);
    await page.keyboard.press('Home');
    await page.keyboard.press('Enter');
    await expect(select).toHaveValue('all');

    await select.click();
    await page.screenshot({ path: info.outputPath(`picker-${scheme}.png`) });
    const axe = await new AxeBuilder({ page }).include('[data-testid="account-dialog"]').analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);
    await page.keyboard.press('Escape');
  });
}

test.describe('a phone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('keeps its own picker', async ({ page }) => {
    await signIn(page);
    await page.goto('/portal?settings=members');
    // Below sm the filters sit behind Lọc, in a sheet.
    await page.getByTestId('member-filter-button').click();
    const anySelect = page.locator('select.hb-select').first();
    await anySelect.waitFor({ state: 'attached' });
    expect(await anySelect.evaluate((el) => getComputedStyle(el).appearance)).not.toBe('base-select');
  });
});
