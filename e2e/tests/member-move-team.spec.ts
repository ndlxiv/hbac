import { expect, test } from '@playwright/test';
import { BASE, call, person, signIn, signInAs } from '../support/harness';

// Plan DM: one member changes Ban from the ⋯ of their row in Cài đặt → Thành viên, or leaves every Ban; only a holder of
// teams.manage is offered it, as with Chọn's Chuyển vào ban.
test('the ⋯ of a member moves them into a Ban and out of any', async ({ page, browser }) => {
  const run = Date.now();
  const who = await person('chuyen-ban-dm@e2e.test', 'Người Chuyển Ban DM');
  const teamA = await call<{ id: number }>('POST', '/teams', { data: { name: `Ban DM A ${run}`, description: '', sortOrder: 98 } });
  const teamB = await call<{ id: number }>('POST', '/teams', { data: { name: `Ban DM B ${run}`, description: '', sortOrder: 99 } });
  expect(teamA.ok && teamB.ok).toBe(true);
  expect((await call('POST', '/teams/members', { memberIds: [who.id], teamId: teamA.data.id })).ok).toBe(true);

  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/portal?settings=members&mq=chuyen-ban-dm');
  const row = page.getByTestId('member-row').filter({ hasText: 'Người Chuyển Ban DM' });
  const open = async () => {
    await row.getByRole('button', { name: 'Thao tác với Người Chuyển Ban DM' }).click();
    await page.getByTestId('member-actions').getByRole('button', { name: /Chuyển ban/ }).click();
    return page.getByTestId('team-pick');
  };

  // Into another Ban: the current one is marked and chosen, Chuyển is off until another is picked.
  await row.getByRole('button', { name: 'Thao tác với Người Chuyển Ban DM' }).click();
  await expect(page.getByTestId('member-actions')).toContainText(`Đang ở Ban DM A ${run}`);
  await page.getByTestId('member-actions').getByRole('button', { name: /Chuyển ban/ }).click();
  let sheet = page.getByTestId('team-pick');
  await expect(sheet).toContainText('Chuyển Người Chuyển Ban DM vào ban');
  await expect(sheet.getByRole('radio', { name: `Ban DM A ${run}` })).toBeChecked();
  await expect(sheet.getByRole('button', { name: 'Chuyển', exact: true })).toBeDisabled();
  await sheet.getByRole('radio', { name: `Ban DM B ${run}` }).check();
  await sheet.getByRole('button', { name: 'Chuyển', exact: true }).click();
  await expect(row.getByTestId('member-team')).toHaveText(`Ban DM B ${run}`);

  // Out of any.
  sheet = await open();
  await sheet.getByRole('radio', { name: 'Không ở ban nào' }).check();
  await sheet.getByRole('button', { name: 'Chuyển', exact: true }).click();
  // The Ban column leaves the table once nobody in view is in one, so the row as a whole is read.
  await expect(row).not.toContainText(`Ban DM B ${run}`);
  await row.getByRole('button', { name: 'Thao tác với Người Chuyển Ban DM' }).click();
  await expect(page.getByTestId('member-actions')).toContainText('Chưa vào ban nào');

  // Without teams.manage the choice is not there.
  const role = await call<{ id: number }>('POST', '/roles', { data: { name: `Quản lý thành viên DM ${run}`, description: '', permissions: ['members.manage'] } });
  expect(role.ok, role.error).toBe(true);
  const manager = await person('quan-ly-tv-dm@e2e.test', 'Người Quản Lý DM');
  expect((await call('PATCH', `/members/${manager.id}/roles`, { roleIds: [role.data.id] })).ok).toBe(true);
  const ctx = await browser.newContext({ baseURL: BASE });
  const other = await ctx.newPage();
  await signInAs(other, manager);
  await other.setViewportSize({ width: 1280, height: 900 });
  await other.goto('/portal?settings=members&mq=chuyen-ban-dm');
  await other.getByRole('button', { name: 'Thao tác với Người Chuyển Ban DM' }).click();
  await expect(other.getByTestId('member-actions')).toContainText('Sửa tên và email');
  await expect(other.getByTestId('member-actions').getByRole('button', { name: /Chuyển ban/ })).toHaveCount(0);
  await ctx.close();
});
