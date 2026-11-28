import { expect, test } from '@playwright/test';
import { call, signIn, sql } from '../support/harness';

// The khoản's dialog, calmer (Plan CP 1 and 3): the facts under the title and no Thông tin tab, the history newest
// first with the same step by many people on one line ("và N người khác"), a phone's row one line high.
test('a khoản of many people reads at a glance', async ({ page }, info) => {
  if (sql("SELECT 1 FROM members WHERE email LIKE 'cp-%@e2e.test'").length === 0) {
    const rows = Array.from({ length: 12 }, (_, i) => ({ fullName: `Người CP ${String(i + 1).padStart(2, '0')}`, email: `cp-${i + 1}@e2e.test` }));
    expect((await call('POST', '/members/import', { rows })).ok).toBe(true);
  }
  const ids = sql<{ id: number }>("SELECT id FROM members WHERE email LIKE 'cp-%@e2e.test' ORDER BY id").map((r) => String(r.id));
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const made = await call<{ billId: number }>('POST', '/bills', { data: { kind: 'split', description: `Khoản đông người CP ${Date.now()}`, totalAmount: 1_300_000, date: today, paidByMemberId: '1', selectedMembers: ['1', ...ids], splitType: 1, sendEmail: false, customAmounts: {}, allowDuplicate: true } });
  expect(made.ok, made.error).toBe(true);
  const billId = made.data.billId;
  // Eight report having paid, a minute apart.
  ids.slice(0, 8).forEach((id, i) => sql(`UPDATE splits SET paid_status = 'PENDING', claimed_at = datetime('now', '+7 hours', '+${i + 1} minutes') WHERE bill_id = ${billId} AND member_id = ${id}`));

  await signIn(page);
  for (const [w, h] of [[1440, 900], [390, 844]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`/bills?bill=${billId}`);
    const dialog = page.getByRole('dialog', { name: `Khoản #${billId}` });
    await expect(dialog.getByTestId('bill-facts')).toContainText('Ngày chi');
    await expect(dialog.getByRole('tab', { name: 'Thông tin' })).toHaveCount(0);
    await expect(dialog.getByTestId('bill-work')).toContainText('8 người chờ bạn xác nhận');
    if (w < 1024) await dialog.getByRole('tab', { name: 'Lịch sử' }).scrollIntoViewIfNeeded();
    const history = dialog.getByTestId('bill-timeline');
    await expect(history.getByRole('heading', { name: 'Hôm nay' })).toBeVisible();
    const claims = history.locator('li[data-tone="warn"]');
    await expect(claims).toHaveCount(1);
    await expect(claims).toContainText('và 5 người khác');
    await claims.getByRole('button', { name: '5 người khác' }).click();
    await expect(claims).toContainText('Người CP 01');
    // Newest first: the reports, then the khoản's creation below them.
    await expect(history.locator('li').last()).toContainText('tạo khoản');
    if (w < 640) {
      const row = dialog.getByTestId('bill-people').locator('li').filter({ hasText: 'Người CP 01' });
      expect((await row.boundingBox())!.height).toBeLessThan(80);
    }
    await page.screenshot({ path: info.outputPath(`bill-${w}.png`), fullPage: false });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
  }
});
