import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { call, person, signIn, signInAs, sql } from '../support/harness';

// Plan DW (03/12/2026): Cài đặt's club sections went from 11 to 6. Kết nối is a grid of cards, Thành viên and Vai trò
// have tabs, and every old address still opens the right place.

test.beforeEach(async () => {
  const left = await call<{ channels: Array<{ id: number }> }>('GET', '/settings/webhooks');
  for (const c of left.data.channels) await call('DELETE', `/settings/webhooks/${c.id}`);
});

const CARDS = ['email', 'google', 'ntfy', 'discord', 'telegram', 'webhook'];

test('Kết nối is a grid of six cards, each with its state in words; a card opens its page and Back returns to the grid', async ({ page }) => {
  const made = await call('POST', '/settings/webhooks', { data: { name: 'Kênh ntfy e2e', provider: 'ntfy', target: { origin: 'https://ntfy.sh', topic: 'hbac-e2e-dw' }, secret: '', kinds: ['ANNOUNCEMENT'], enabled: true } });
  expect(made.ok, made.error).toBe(true);
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  // Opened the way people do, from the account menu, so closing has history entries to go back past.
  await page.goto('/home');
  await page.getByTestId('account-menu').click();
  await page.getByRole('menuitem', { name: 'Cài đặt tài khoản' }).click();
  await page.getByRole('navigation', { name: 'Mục cài đặt' }).getByRole('button', { name: 'Kết nối' }).click();
  for (const id of CARDS) await expect(page.getByTestId(`connection-${id}`)).toBeVisible();
  await expect(page.getByTestId('connection-ntfy-state')).toHaveText('1 kênh');
  await expect(page.getByTestId('connection-ntfy')).toContainText('Cấu hình');
  await expect(page.getByTestId('connection-discord-state')).toHaveText('Chưa kết nối');
  await expect(page.getByTestId('connection-discord')).toContainText('Kết nối');

  await page.getByTestId('connection-ntfy').click();
  await expect(page).toHaveURL(/settings=connections&connect=ntfy/);
  await expect(page.getByTestId('webhooks-panel')).toContainText('Kênh ntfy e2e');
  await page.goBack();
  await expect(page.getByTestId('connections-grid')).toBeVisible();
  await expect(page).not.toHaveURL(/connect=/);

  // Without a channel, "Kết nối" opens the page with its steps, which have no platform to pick (Plan DX).
  await page.getByTestId('connection-discord').click();
  const form = page.getByTestId('webhook-form');
  await expect(form).toBeVisible();
  await expect(form.getByLabel('Nền tảng')).toHaveCount(0);
  await expect(form.getByLabel('URL webhook Discord')).toBeVisible();

  // The page's own way back, then Email and Google open their panels.
  await page.getByTestId(/connection-page-/).getByRole('button', { name: 'Kết nối', exact: true }).click();
  await expect(page.getByTestId('connections-grid')).toBeVisible();
  await page.getByTestId('connection-email').click();
  await expect(page.getByTestId('connection-page-email')).toBeVisible();
  await page.goBack();
  await page.getByTestId('connection-google').click();
  await expect(page.getByTestId('google-panel')).toBeVisible();

  // Closing the dialog from a card goes back past every entry it stood on.
  await page.getByRole('button', { name: 'Đóng cài đặt' }).click();
  await expect(page.getByTestId('account-dialog')).toHaveCount(0);
  await expect(page).not.toHaveURL(/settings=/);
});

test('a card with unsaved edits asks before its own back button leaves it', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/home?settings=connections&connect=email');
  const card = page.getByTestId('connection-page-email');
  const field = card.getByLabel('Tên người gửi').first();
  await expect(field).toBeVisible();
  const before = await field.inputValue();
  await field.fill(`${before} sửa dở`);

  await card.getByRole('button', { name: 'Kết nối', exact: true }).click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('Rời mục này?');
  // Staying keeps the card and what was typed.
  await ask.getByRole('button', { name: 'Huỷ' }).click();
  await expect(ask).toHaveCount(0);
  await expect(card).toBeVisible();
  await expect(field).toHaveValue(`${before} sửa dở`);

  // Leaving goes back to the grid.
  await card.getByRole('button', { name: 'Kết nối', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Rời đi' }).click();
  await expect(page.getByTestId('connections-grid')).toBeVisible();

  // Nothing unsaved: no question.
  await page.getByTestId('connection-email').click();
  await page.getByTestId('connection-page-email').getByRole('button', { name: 'Kết nối', exact: true }).click();
  await expect(page.getByTestId('connections-grid')).toBeVisible();
});

test('steps half filled in are asked about before their page is left', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/home?settings=connections&connect=discord');
  const card = page.getByTestId('connection-page-discord');
  await card.getByLabel('Tên kênh').fill('Đang làm dở');
  await card.getByRole('button', { name: 'Kết nối', exact: true }).click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('Rời mục này?');
  await ask.getByRole('button', { name: 'Rời đi' }).click();
  await expect(page.getByTestId('connections-grid')).toBeVisible();
});

test('a link straight to a card has no grid behind it: its way back replaces the address', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/home?settings=connections&connect=telegram');
  await expect(page.getByTestId('connection-page-telegram')).toBeVisible();
  // The steps are on the page, as the provider has no channel yet.
  await expect(page.getByTestId('webhook-form')).toBeVisible();
  await page.getByTestId(/connection-page-/).getByRole('button', { name: 'Kết nối', exact: true }).click();
  await expect(page.getByTestId('connections-grid')).toBeVisible();
  await expect(page).toHaveURL(/settings=connections$/);
});

test('every address from before Plan DW opens its new place', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  const go = async (from: string, to: RegExp) => {
    await page.goto(from);
    await expect(page).toHaveURL(to);
  };

  await go('/home?settings=password', /settings=profile($|&)/);
  await expect(page.getByLabel('Mật khẩu hiện tại')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Đăng xuất' }).first()).toBeVisible();

  await go('/home?settings=banks', /settings=system&anchor=banks/);
  await expect(page.getByRole('heading', { name: 'Ngân hàng cho mã QR' })).toBeInViewport();
  await expect(page.getByLabel('Tên câu lạc bộ')).toBeVisible();

  await go('/home?settings=teams', /settings=members&stab=teams/);
  await expect(page.getByRole('tab', { name: 'Ban', selected: true })).toBeVisible();
  await go('/home?settings=grants', /settings=roles&stab=grants/);
  await expect(page.getByTestId('grants-panel')).toBeVisible();
  await go('/home?settings=email', /settings=connections&connect=email/);
  await expect(page.getByTestId('connection-page-email')).toBeVisible();
  await go('/home?settings=google', /settings=connections&connect=google/);
  await expect(page.getByTestId('google-panel')).toBeVisible();
  await go('/home?settings=webhooks', /settings=connections$/);
  await expect(page.getByTestId('connections-grid')).toBeVisible();

  // /settings?tab=… in mail already sent goes through the same table, and a screen's own tab is left alone.
  await go('/settings?tab=teams', /settings=members&stab=teams/);
  await go('/settings?tab=email', /settings=connections&connect=email/);
  await go('/mail?tab=forms&settings=teams', /tab=forms.*settings=members&stab=teams|settings=members&stab=teams.*tab=forms/);
  await page.getByRole('button', { name: 'Đóng cài đặt' }).click();
  await expect(page).toHaveURL(/tab=forms/);
  await expect(page).not.toHaveURL(/settings=|stab=/);
});

test('a tab follows its own permission: two tabs for two, none for one', async ({ page }) => {
  const stamp = Date.now();
  const roleOf = async (name: string, permissions: string[]) => {
    const r = await call<{ id: number }>('POST', '/roles', { data: { name: `${name} ${stamp}`, description: '', permissions, teamPermissions: [] } });
    expect(r.ok, r.error).toBe(true);
    return r.data.id;
  };
  const give = async (email: string, fullName: string, roleId: number) => {
    const who = await person(email, fullName);
    const had = sql<{ role_id: number }>(`SELECT role_id FROM member_roles WHERE member_id = ${who.id}`).map((r) => r.role_id);
    expect((await call('PATCH', `/members/${who.id}/roles`, { roleIds: [...had, roleId] })).ok).toBe(true);
    return person(email, fullName); // signs in again, so the profile holds the role
  };
  const both = await give('dw-both@e2e.test', 'Người Hai Tab DW', await roleOf('Hai tab', ['members.manage', 'teams.manage']));
  const teamsOnly = await give('dw-teams@e2e.test', 'Người Một Tab DW', await roleOf('Một tab', ['teams.manage']));
  await page.setViewportSize({ width: 1280, height: 800 });

  await signInAs(page, both);
  await page.goto('/home?settings=members');
  await expect(page.getByRole('tab', { name: 'Danh sách', selected: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Ban' }).click();
  await expect(page).toHaveURL(/stab=teams/);
  await expect(page.getByRole('tab', { name: 'Ban', selected: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Danh sách' }).click();
  await expect(page).toHaveURL(/stab=list/);

  const other = await page.context().newPage();
  await signInAs(other, teamsOnly);
  await other.setViewportSize({ width: 1280, height: 800 });
  await other.goto('/home?settings=members');
  await expect(other.getByTestId('settings-members')).toBeVisible();
  await expect(other.getByRole('tablist')).toHaveCount(0);
  await expect(other.getByRole('button', { name: 'Thêm thành viên' })).toHaveCount(0);
  // The tab asked for in the address is one they may not open: they get theirs.
  await other.goto('/home?settings=members&stab=list');
  await expect(other.getByRole('tablist')).toHaveCount(0);
  await expect(other.getByRole('button', { name: 'Thêm ban' }).or(other.getByTestId('team-row').first())).toBeVisible();
  // The club sections they may not open are not in the list.
  await expect(other.getByRole('navigation', { name: 'Mục cài đặt' }).getByRole('button', { name: 'Kết nối' })).toHaveCount(0);
});

for (const [label, width, height] of [['phone', 390, 844], ['computer', 1280, 800]] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`Kết nối, its card page and the merged sections have no accessibility problem or overflow, ${label}, ${theme}`, async ({ page }) => {
      await call('POST', '/settings/webhooks', { data: { name: 'Kênh có lỗi DW', provider: 'discord', target: {}, secret: 'http://127.0.0.1:8797/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz_ABCD', kinds: ['ANNOUNCEMENT'], enabled: true } });
      await signIn(page);
      await page.addInitScript((t) => { if (window === window.top) localStorage.setItem('hbac-theme', t); }, theme);
      await page.setViewportSize({ width, height });
      for (const [address, ready, name] of [
        ['/home?settings=connections', 'connections-grid', 'lưới Kết nối'],
        ['/home?settings=connections&connect=discord', 'webhooks-panel', 'trang Discord'],
        ['/home?settings=system', 'settings-system', 'Thông tin CLB'],
        ['/home?settings=members&stab=teams', 'settings-members', 'Thành viên, tab Ban'],
        ['/home?settings=roles&stab=grants', 'grants-panel', 'Vai trò, tab Cấp tạm'],
        ['/home?settings=profile', 'account-dialog', 'Hồ sơ và đăng nhập'],
      ] as const) {
        await page.goto(address);
        await expect(page.getByTestId(ready)).toBeVisible();
        await expect(page.locator('html').first()).toHaveClass(theme === 'dark' ? /dark/ : /^(?!.*\bdark\b).*$/);
        await expectClean(page, name);
      }
    });
  }
}

async function expectClean(page: Page, name: string) {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity), undefined, { timeout: 5_000 }).catch(() => undefined);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `${name}: rộng hơn màn hình`).toBeLessThanOrEqual(0);
  const axe = await new AxeBuilder({ page }).setLegacyMode(true).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(axe.violations.map((v) => `${v.id} ${v.nodes[0]?.target.join(' ')}`), name).toEqual([]);
}
