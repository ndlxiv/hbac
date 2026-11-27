import { expect, test } from '@playwright/test';
import { call, signIn, sql } from '../support/harness';

// Thành viên and Vai trò read as one system (28/11/2026): who holds a role is a press away, and a member without one
// says so instead of leaving the cell empty.
test('a role shows who holds it, and a press opens Thành viên filtered to it', async ({ page }) => {
  if (sql("SELECT 1 FROM members WHERE email = 'giu-vai-tro-mr@e2e.test'").length === 0) {
    expect((await call('POST', '/members/import', { rows: [{ fullName: 'Người Giữ Vai Trò', email: 'giu-vai-tro-mr@e2e.test' }, { fullName: 'Người Không Vai Trò', email: 'plain-mr@e2e.test' }] })).ok).toBe(true);
  }
  const role = await call<{ id: number }>('POST', '/roles', { data: { name: 'Ban biên tập MR', description: '', permissions: ['posts.manage'] } });
  expect(role.ok, role.error).toBe(true);
  const holder = sql<{ id: number }>("SELECT id FROM members WHERE email = 'giu-vai-tro-mr@e2e.test'")[0]!.id;
  expect((await call('PATCH', `/members/${holder}/roles`, { roleIds: [role.data.id] })).ok).toBe(true);

  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/portal?settings=roles');
  const row = page.getByTestId('role-Ban biên tập MR');
  await row.getByRole('link', { name: /1 người giữ vai trò Ban biên tập MR/ }).click();
  await expect(page).toHaveURL(new RegExp(`settings=members.*mrole=${role.data.id}|mrole=${role.data.id}.*settings=members`));
  await expect(page.getByTestId('member-row')).toHaveCount(1);
  await expect(page.getByTestId('member-row')).toContainText('Người Giữ Vai Trò');

  // Both, so the Vai trò column is there (it shows only when someone in view holds a role).
  await page.goto('/portal?settings=members&mq=-mr@e2e.test');
  await expect(page.getByTestId('member-row')).toHaveCount(2);
  await expect(page.getByTestId('member-row').filter({ hasText: 'Người Không Vai Trò' })).toContainText('Thành viên');
  // The ⋯ stays at the right edge of the table whatever columns are shown.
  const table = (await page.locator('table').first().boundingBox())!;
  const more = (await page.getByTestId('member-row').first().getByRole('button').last().boundingBox())!;
  expect(table.x + table.width - (more.x + more.width)).toBeLessThan(32);
  await page.screenshot({ path: `${process.env.SHOTS_DIR ?? 'test-results'}/members-after.png` });
  await page.goto('/portal?settings=roles');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${process.env.SHOTS_DIR ?? 'test-results'}/roles-after.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/portal?settings=members');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${process.env.SHOTS_DIR ?? 'test-results'}/members-after-390.png` });
});
