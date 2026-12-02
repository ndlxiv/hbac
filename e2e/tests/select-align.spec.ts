// While choosing several rows, the tick of all in the list's head and each row's tick stand in one column
// (28/11/2026: the head's was 2 to 6 px off the rows' in every list, its slot and padding not the rows').

import { expect, test, type Page } from '@playwright/test';
import { call, callAs, makeCampaign, people, person, signIn, sql } from '../support/harness';

test.beforeAll(async () => {
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  if (sql("SELECT 1 FROM members WHERE email LIKE '%@probe.test'").length === 0)
    await call('POST', '/members/import', { rows: ['A Một', 'B Hai', 'C Ba'].map((fullName, i) => ({ fullName, email: `p${i}@probe.test` })) });
  const ids = sql<{ id: number }>('SELECT id FROM members ORDER BY id').map((m) => String(m.id));
  for (let i = 0; i < 2; i++) {
    await call('POST', '/bills', { data: { kind: 'split', description: `Probe ${i}`, totalAmount: 300000, date: today, paidByMemberId: '1', selectedMembers: ids.slice(0, 3), splitType: 1, sendEmail: false, customAmounts: {} } });
    await call('POST', '/announcements', { data: { title: `Probe ${i}`, body: 'x', audience: { kind: 'all' }, requireAck: false, sendEmail: false } });
    await call('POST', '/posts', { data: { title: `Probe ${i}`, slug: `probe-${i}-${Date.now()}`, excerpt: 'x', body: 'x', category: 'news' } });
    await makeCampaign(`Probe ${i}`, people(`probe${i}`, 2));
  }
  const a = await person('pa@probe.test', 'P An', { bank: true });
  for (let i = 0; i < 2; i++) await callAs(a, 'POST', '/bills', { data: { kind: 'reimburse', description: `ProbeR ${i}`, totalAmount: 50000 + i, date: today, paidByMemberId: a.id, selectedMembers: [], splitType: 1, sendEmail: false, customAmounts: {} } });
  sql("UPDATE mail_campaigns SET status = 'paused' WHERE name LIKE 'Probe %'");
});

/** The tick of all (in the bar of Chọn) and every row's tick, their left edges in px. */
async function ticks(page: Page, name: string, headerInset = 0) {
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => {
    const scope = Array.from(document.querySelectorAll('dialog[open], [role="dialog"]')).pop() ?? document;
    const head = scope.querySelector('[data-testid="selection-header"] input[type="checkbox"]')?.getBoundingClientRect();
    const rows = Array.from(scope.querySelectorAll('input[type="checkbox"]')).filter((b) => !b.closest('[data-testid="selection-header"]') && (b as HTMLElement).offsetParent).map((b) => Math.round(b.getBoundingClientRect().left * 10) / 10);
    return { head: head ? Math.round(head.left * 10) / 10 : null, rows: [...new Set(rows)] };
  });
  expect(r.head, `${name}: the tick of all`).not.toBeNull();
  expect(r.rows.length, `${name}: rows with a tick`).toBeGreaterThan(0);
  for (const x of r.rows) expect(Math.abs(x + headerInset - r.head!), `${name}: a row's tick under the tick of all`).toBeLessThanOrEqual(0.5);
}

for (const [label, width, height] of [['pc', 1280, 800], ['ph', 390, 844]] as const) {
  test(`the tick of all stands over the rows' ticks, ${label}`, async ({ page }) => {
    test.setTimeout(240_000);
    await signIn(page);
    await page.setViewportSize({ width, height });
    const go = async (url: string, name: string, act?: () => Promise<void>, headerInset = 0) => {
      await page.goto(url); await page.waitForLoadState('networkidle').catch(() => {});
      if (act) await act();
      await ticks(page, `${label} ${name}`, headerInset);
    };
    const chon = async () => { await page.waitForTimeout(600); await page.getByRole('button', { name: /^Chọn/ }).first().click({ timeout: 5000 }); };
    await go('/portal?settings=members', 'members', chon);
    await go('/notifications', 'inbox', chon);
    await go('/posts', 'posts', chon);
    await go('/mail', 'mail', chon);
    // The compact mobile bill rows are inset 12 px and the selection header is inset 16 px.
    await go('/bills', 'bills', chon, label === 'ph' ? 4 : 0);
    await go('/approvals', 'approvals', chon);
    const bill = sql<{ public_id: string; id: number }>("SELECT id, public_id FROM bills WHERE description = 'Probe 0'")[0];
    await go(`/bills?bill=${bill?.id}`, 'bill-dialog', async () => { await page.waitForTimeout(800); await page.getByRole('dialog').getByTestId('select-toggle').click({ timeout: 5000 }); });
  });
}
