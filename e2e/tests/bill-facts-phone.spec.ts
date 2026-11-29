import { expect, test } from '@playwright/test';
import { call, person, signIn } from '../support/harness';

// A khoản's facts on a phone are read whole (Plan DA 9, 29/11/2026): each label over its value, which wraps, on a row
// of their own the whole width of the dialog. Beside ⋯ and Đóng they had 240 px and every value was cut.
test('a khoản\'s facts on a phone: nothing cut, a long name read whole', async ({ page }) => {
  const payer = await person('ten-rat-dai-da@e2e.test', 'Nguyễn Thị Phương Thảo Quỳnh Như', { bank: true });
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const made = await call<{ billId: number }>('POST', '/bills', { data: { kind: 'split', description: 'Thông tin trên điện thoại DA', totalAmount: 1_250_000, date: today, paidByMemberId: payer.id, selectedMembers: ['1', payer.id], splitType: 1, sendEmail: false, customAmounts: {}, allowDuplicate: true } });
  expect(made.ok, made.error).toBe(true);

  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await page.goto(`/bills?bill=${made.data.billId}`);
  const facts = page.getByTestId('bill-facts');
  await expect(facts).toContainText('Ngày chi');
  await expect(facts).toContainText('Nguyễn Thị Phương Thảo Quỳnh Như');
  const cut = await facts.evaluate((dl) => Array.from(dl.querySelectorAll('dt, dd, dd *')).filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
  expect(cut).toEqual([]);
  // The facts take the dialog's width, not the column beside the buttons.
  const [box, dialog] = [(await facts.boundingBox())!, (await page.getByTestId('bill-dialog').boundingBox())!];
  expect(box.width).toBeGreaterThan(dialog.width - 60);
});
