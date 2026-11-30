import { expect, test } from '@playwright/test';
import { call, signIn } from '../support/harness';

// Plan DK 8: a dialog closed gives the focus back to what opened it, with the ring only for the keyboard. Safari had
// drawn the ring on a khoản's row clicked open, as if it were stuck.

const today = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const state = (el: Element) => ({ focused: el === document.activeElement, ring: el.matches(':focus-visible') });

test('a khoản opened with the mouse comes back without the ring; with the keyboard, with it', async ({ page }) => {
  const made = await call<{ billId: number }>('POST', '/bills', { data: { kind: 'split', description: 'Khoản vòng focus DK', totalAmount: 100000, date: today(), paidByMemberId: '1', selectedMembers: ['1'], splitType: 1, sendEmail: false, customAmounts: {} } });
  expect(made.ok).toBe(true);
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/bills');
  const row = page.getByTestId('bill-row').filter({ hasText: `#${made.data.billId}:` });
  const dialog = page.locator('dialog[open]');

  await row.click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Đóng' }).first().click();
  await expect(dialog).toHaveCount(0);
  // Wherever the browser leaves the focus after a click (Safari focuses the row, Chrome too), no ring is drawn.
  await expect.poll(() => row.evaluate(state).then((s) => s.ring)).toBe(false);

  await row.focus();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => row.evaluate(state)).toEqual({ focused: true, ring: true });
});
