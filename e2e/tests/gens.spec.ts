import { expect, test } from '@playwright/test';
import { call, signIn, sql } from '../support/harness';

// Plan CD: every gen a member has been in. Someone who joined in one gen and stayed into the next carries both.

const GEN2 = 'Gen E2E 2';
let stayId = '';

test.beforeAll(async () => {
  if (sql(`SELECT 1 FROM generations WHERE name = '${GEN2}'`).length > 0) return;
  await call('POST', '/members/import', { rows: [{ fullName: 'Người Ở Lại', email: 'o-stay@e2e.test' }, { fullName: 'Người Rời Đi', email: 'o-leave@e2e.test' }] });
  const ids = Object.fromEntries(sql<{ id: number; email: string }>("SELECT id, email FROM members WHERE email LIKE 'o-%@e2e.test'").map((r) => [r.email, String(r.id)]));
  stayId = ids['o-stay@e2e.test']!;
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  // One role handed to someone staying and to a newcomer: each is told, with a link to their own profile (Plan CK).
  const [role] = sql<{ id: number }>('SELECT id FROM roles WHERE is_system = 0 ORDER BY id LIMIT 1');
  const roles = role ? [{ memberId: stayId, roleIds: [role.id] }, { email: 'o-new@e2e.test', roleIds: [role.id] }] : [];
  const r = await call('POST', '/generations/handover', {
    plan: { gen: { name: GEN2, term: '', startedAt: today }, newMembers: [{ fullName: 'Người Mới Vào', email: 'o-new@e2e.test' }], leaving: [{ memberId: ids['o-leave@e2e.test'], reason: '' }], roles, sendInvites: false, welcome: '' },
  });
  if (!r.ok) throw new Error(`Không đổi gen được: ${r.error}`);
});

test.beforeEach(async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
});

test('who stayed carries both gens, who left keeps the old one, who came in only the new', async ({ page }) => {
  await page.goto('/settings?tab=members');
  await page.getByRole('searchbox', { name: 'Tìm thành viên' }).fill('o-');
  const row = (name: string) => page.locator('tr', { hasText: name }).getByTestId('gen-chips');
  await expect(row('Người Ở Lại')).toContainText(`Gen hiện tại, ${GEN2}`);
  await expect(row('Người Ở Lại')).toContainText('2');
  await expect(row('Người Mới Vào')).toContainText(GEN2);
  await expect(row('Người Mới Vào')).not.toContainText('Gen hiện tại');
  await expect(row('Người Rời Đi')).toContainText('Gen hiện tại');
  await expect(row('Người Rời Đi')).not.toContainText(GEN2);

  // "Gen E2E 2" is everyone who was in it: the one who stayed too.
  await page.getByRole('button', { name: 'Lọc thành viên' }).click();
  await page.getByRole('combobox', { name: 'Gen', exact: true }).selectOption({ label: GEN2 });
  await expect(page.locator('tr', { hasText: 'Người Ở Lại' })).toBeVisible();
  await expect(page.locator('tr', { hasText: 'Người Mới Vào' })).toBeVisible();
  await expect(page.locator('tr', { hasText: 'Người Rời Đi' })).toHaveCount(0);
});

test('an administrator corrects the gens someone was in', async ({ page }) => {
  await page.goto('/settings?tab=members');
  await page.getByRole('searchbox', { name: 'Tìm thành viên' }).fill('o-leave');
  await page.getByRole('button', { name: 'Thao tác với Người Rời Đi' }).first().click();
  await page.getByRole('button', { name: 'Sửa tên và email' }).click();
  const edit = page.getByTestId('member-edit');
  await edit.getByTestId('member-edit-gens').getByLabel(`${GEN2} (hiện tại)`).check();
  await edit.getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByText('Đã cập nhật')).toBeVisible();
  const gens = sql<{ gen_id: number }>("SELECT mg.gen_id FROM member_gens mg JOIN members m ON m.id = mg.member_id WHERE m.email = 'o-leave@e2e.test' ORDER BY mg.gen_id");
  expect(gens.length).toBe(2);
});

test('the gen page counts everyone in a gen and the newcomers apart; the profile shows every gen', async ({ page }) => {
  await page.goto('/generations');
  await expect(page.getByText(/\d+ người, 1 người mới/).first()).toBeVisible();
  if (!stayId) stayId = String(sql<{ id: number }>("SELECT id FROM members WHERE email = 'o-stay@e2e.test'")[0]!.id);
  await page.goto(`/members/${stayId}`);
  await expect(page.getByTestId('gen-chips').first()).toContainText(`Gen hiện tại, ${GEN2}`);
});

test('a role handed over in the gen change tells its holder, linking to their own profile by UUID', () => {
  test.skip(sql('SELECT 1 FROM roles WHERE is_system = 0').length === 0, 'no role besides the system one to hand over');
  const notices = sql<{ email: string; link: string; public_id: string }>(
    "SELECT m.email, n.link, m.public_id FROM notifications n JOIN members m ON m.id = n.member_id WHERE n.kind = 'ROLE_GRANTED' AND m.email IN ('o-stay@e2e.test', 'o-new@e2e.test')",
  );
  expect(notices.map((n) => n.email).sort()).toEqual(['o-new@e2e.test', 'o-stay@e2e.test']);
  for (const n of notices) expect(n.link).toBe(`/members/${n.public_id}`);
});
