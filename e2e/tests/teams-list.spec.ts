import { expect, test } from '@playwright/test';
import { call, signIn, sql } from '../support/harness';

// Who is in a Ban reads one per line (28/11/2026: chips wrapped across the card), each with Bỏ khỏi ban at its end,
// and a search once the Ban outgrows a screen.
test('a ban opens on a list of its people, searchable, each taken out from its own line', async ({ page }, info) => {
  if (sql("SELECT 1 FROM members WHERE email LIKE 'ban-tl-%@e2e.test'").length === 0) {
    const rows = Array.from({ length: 10 }, (_, i) => ({ fullName: `Người Ban TL ${i + 1}`, email: `ban-tl-${i + 1}@e2e.test` }));
    expect((await call('POST', '/members/import', { rows })).ok).toBe(true);
  }
  const ids = sql<{ id: number }>("SELECT id FROM members WHERE email LIKE 'ban-tl-%@e2e.test'").map((r) => String(r.id));
  const team = await call<{ id: number }>('POST', '/teams', { data: { name: `Ban TL ${Date.now()}`, description: '', sortOrder: 99 } });
  expect(team.ok, team.error).toBe(true);
  expect((await call('POST', '/teams/members', { memberIds: ids, teamId: team.data.id })).ok).toBe(true);

  await signIn(page);
  for (const [w, h] of [[1280, 800], [390, 844]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/portal?settings=teams');
    const row = page.getByTestId('team-row').filter({ hasText: 'Ban TL' }).last();
    await row.getByRole('button', { expanded: false }).first().click();
    await expect(row.getByTestId('team-member')).toHaveCount(10);
    await row.getByPlaceholder('Tìm theo tên').fill('ban tl 10');
    await expect(row.getByTestId('team-member')).toHaveCount(1);
    await row.getByPlaceholder('Tìm theo tên').fill('');
    await row.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`team-${w}.png`) });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
  }
  await page.getByTestId('team-row').filter({ hasText: 'Ban TL' }).last().getByRole('button', { name: 'Bỏ Người Ban TL 1 khỏi ban' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Bỏ khỏi ban' }).click();
  await expect(page.getByTestId('team-row').filter({ hasText: 'Ban TL' }).last().getByTestId('team-member')).toHaveCount(9);
});
