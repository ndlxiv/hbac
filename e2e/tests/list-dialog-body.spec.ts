import { expect, test } from '@playwright/test';
import { call, signIn, sql } from '../support/harness';

// A dialog of the list size is as tall as what it holds (29/11/2026): its body (`min-h-0 flex-1`) collapsed to nothing in
// Chrome, so "Thêm người vào ban" showed its title and its buttons and no one to pick.
for (const [label, width, height] of [['computer', 1440, 900], ['phone', 390, 844]] as const) {
  test(`Thêm người vào ban shows its search and its people, ${label}`, async ({ page }, info) => {
    // As many people as the club has, so the list is longer than the screen.
    if (sql("SELECT 1 FROM members WHERE email LIKE 'than-dialog-%@e2e.test'").length === 0) {
      const rows = Array.from({ length: 60 }, (_, i) => ({ fullName: `Người Thân Dialog ${String(i + 1).padStart(2, '0')}`, email: `than-dialog-${i + 1}@e2e.test` }));
      expect((await call('POST', '/members/import', { rows })).ok).toBe(true);
    }
    const team = await call<{ id: number }>('POST', '/teams', { data: { name: `Ban thân dialog ${label} ${Date.now()}`, description: '', sortOrder: 98 } });
    expect(team.ok, team.error).toBe(true);
    await page.setViewportSize({ width, height });
    await signIn(page);
    await page.goto('/portal?settings=teams');
    const row = page.getByTestId('team-row').filter({ hasText: `Ban thân dialog ${label}` }).last();
    await row.getByRole('button', { name: /Thao tác/ }).first().click();
    await page.getByRole('menuitem', { name: 'Thêm người vào ban' }).or(page.getByRole('button', { name: 'Thêm người vào ban' })).first().click();
    const dialog = page.getByRole('dialog', { name: /Thêm người vào ban/ });
    await expect(dialog).toBeVisible();
    const search = dialog.getByPlaceholder('Tìm theo tên');
    await expect(search).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: info.outputPath('add-people.png') });
    expect((await search.boundingBox())!.height).toBeGreaterThan(36);
    // The body holds several people, not a sliver.
    expect((await dialog.boundingBox())!.height).toBeGreaterThan(height * 0.5);
    // The people to pick are there, below the search, inside the dialog.
    const first = dialog.getByRole('checkbox').first();
    await expect(first).toBeVisible();
    const [box, d] = [(await first.boundingBox())!, (await dialog.boundingBox())!];
    expect(box.y + box.height).toBeLessThanOrEqual(d.y + d.height);
  });
}
