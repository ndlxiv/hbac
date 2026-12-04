import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { call, callAs, person, signIn, sql, until } from '../support/harness';

// Plan DV: the club's notifications pushed to outside channels. The Worker is the real one; the channels are a sink
// in server.mjs (what ntfy, Discord, Telegram and a generic receiver would be), the only http address a local run may
// call (WEBHOOK_TEST_ORIGIN, development only).

const SINK = 'http://127.0.0.1:8797';
const DISCORD_HOOK = `${SINK}/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz_ABCD`;
const TELEGRAM_TOKEN = '123456789:AAEhBOweik6ad9r_QXMENQjcrnTzlmBlfXY';

interface Hit { method: string; path: string; query: Record<string, string>; headers: Record<string, string>; body: string }
const hits = async (): Promise<Hit[]> => (await (await fetch(`${SINK}/__sink`)).json()) as Hit[];
const clearSink = () => fetch(`${SINK}/__sink`, { method: 'DELETE' });
const bodies = async (path: RegExp) => (await hits()).filter((h) => path.test(h.path)).map((h) => JSON.parse(h.body) as Record<string, unknown>);

interface Channel { id: number; name: string; hasSecret: boolean; secretTail: string; enabled: boolean; disabledReason: string | null; lastSentAt: string | null; lastError: string | null }
const list = async () => (await call<{ channels: Channel[]; canStore: boolean; enabled: boolean }>('GET', '/settings/webhooks')).data;
const make = async (data: Record<string, unknown>) => {
  const r = await call<Channel>('POST', '/settings/webhooks', { data });
  expect(r.ok, r.error).toBe(true);
  return r.data;
};
const announce = (title: string, audience: unknown) => call('POST', '/announcements', { data: { title, body: 'Nội dung thông báo', audience } });

test.beforeEach(async () => {
  await clearSink();
  for (const c of (await list()).channels) await call('DELETE', `/settings/webhooks/${c.id}`);
});

test.afterAll(async () => {
  for (const c of (await list()).channels) await call('DELETE', `/settings/webhooks/${c.id}`);
});

test('create, test, edit, switch off and delete a channel from Cài đặt', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/home?settings=connections&connect=webhook');
  const panel = page.getByTestId('webhooks-panel');
  const form = page.getByTestId('webhook-form');
  // Plan DX: a provider with no channel shows the numbered steps on the page itself, no dialog and no platform to pick.
  await expect(form).toBeVisible();
  await expect(panel).toContainText('Chưa có kênh nào');
  await expect(form.getByLabel('Nền tảng')).toHaveCount(0);
  await expect(page.getByTestId('webhook-add')).toHaveCount(0);
  await expect(page.getByTestId('connection-page-state')).toHaveText('Chưa kết nối');
  const step = (n: number) => form.getByTestId(`connect-step-${n}`);
  for (let n = 1; n <= 5; n++) await expect(step(n)).toHaveAttribute('data-done', 'false');
  // What a receiver is told stands under the steps, each sample with its copy button.
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByTestId('connect-notes').getByRole('button', { name: 'Sao chép mã kiểm chữ ký (node.js)' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('timingSafeEqual');
  await form.getByLabel('Tên kênh').fill('Kênh e2e');
  await form.getByLabel('Địa chỉ nhận').fill(`${SINK}/hook`);
  await form.getByLabel('Khoá ký (không bắt buộc)').fill('khoa-ky-e2e-123');

  // An address that is not allowed is refused in the form, in words.
  await form.getByLabel('Địa chỉ nhận').fill('http://example.com/hook');
  await page.getByTestId('webhook-save').click();
  await expect(page.getByTestId('webhook-form-error')).toContainText('https');
  await form.getByLabel('Địa chỉ nhận').fill(`${SINK}/hook`);

  await page.getByTestId('webhook-test').click();
  await expect(page.getByTestId('webhook-test-result')).toContainText('Đã gửi tin thử');
  for (let n = 1; n <= 4; n++) await expect(step(n)).toHaveAttribute('data-done', 'true');
  const [test1] = (await hits()).filter((h) => h.path === '/hook');
  expect(test1!.headers['x-hbac-event']).toBe('TEST');
  expect(test1!.headers['x-hbac-signature']).toMatch(/^sha256=[0-9a-f]{64}$/);

  await form.getByRole('button', { name: 'Kết nối Webhook chung' }).click();
  const row = panel.getByRole('row').filter({ hasText: 'Kênh e2e' });
  await expect(row).toContainText('Webhook chung');
  // With a channel there, the guide folds under the list.
  await expect(page.getByTestId('connection-page-state')).toHaveText('1 kênh');
  await expect(page.getByTestId('connect-notes')).toBeHidden();
  await page.getByTestId('connect-guide').getByText('Cách kết nối').click();
  await expect(page.getByTestId('connect-notes')).toBeVisible();
  await expect(row).toContainText('10/10 loại');

  // The secret is saved and never comes back.
  const saved = await list();
  expect(saved.channels[0]).toMatchObject({ hasSecret: true, secretTail: '-123' });
  expect(JSON.stringify(saved)).not.toContain('khoa-ky-e2e');

  // Edit: the secret field says one is saved; an empty one keeps it.
  await row.getByRole('button', { name: 'Thao tác với kênh Kênh e2e' }).click();
  await page.getByRole('menuitem', { name: 'Sửa' }).click();
  await expect(page.getByLabel('Khoá ký (không bắt buộc)')).toHaveAttribute('placeholder', /Đã lưu/);
  await page.getByLabel('Tên kênh').fill('Kênh e2e đổi tên');
  await page.getByRole('checkbox', { name: 'Việc chờ duyệt' }).uncheck();
  await page.getByTestId('webhook-save').click();
  const renamed = panel.getByRole('row').filter({ hasText: 'Kênh e2e đổi tên' });
  await expect(renamed).toContainText('9/10 loại');
  expect((await list()).channels[0]).toMatchObject({ hasSecret: true, secretTail: '-123' });

  // Test from the row's menu.
  await clearSink();
  await renamed.getByRole('button', { name: /Thao tác với kênh/ }).click();
  await page.getByRole('menuitem', { name: 'Gửi thử' }).click();
  await until('tin thử', async () => (await hits()).some((h) => h.path === '/hook'));
  expect((await hits())[0]!.headers['x-hbac-signature']).toBeTruthy();

  // Off, then on.
  await renamed.getByRole('switch', { name: 'Bật kênh Kênh e2e đổi tên' }).click();
  await until('tắt kênh', async () => (await list()).channels[0]!.enabled === false);
  await renamed.getByRole('switch', { name: 'Bật kênh Kênh e2e đổi tên' }).click();
  await until('bật kênh', async () => (await list()).channels[0]!.enabled === true);

  // Delete.
  await renamed.getByRole('button', { name: /Thao tác với kênh/ }).click();
  await page.getByRole('menuitem', { name: 'Xoá' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Xoá' }).click();
  await expect(panel).toContainText('Chưa có kênh nào');
  expect((await list()).channels).toEqual([]);
  // Saving and deleting are in the log, with no secret and no address.
  const logged = sql<{ action: string; details: string }>("SELECT action, details FROM system_log WHERE action LIKE 'WEBHOOK_%'");
  expect(logged.map((l) => l.action)).toEqual(expect.arrayContaining(['WEBHOOK_SAVE', 'WEBHOOK_DELETE']));
  expect(JSON.stringify(logged)).not.toMatch(/khoa-ky|127\.0\.0\.1/);
});

test('a notice for the whole club reaches the channel once; one for a role does not', async () => {
  const channel = await make({ name: 'Chung', provider: 'generic', target: { url: `${SINK}/club` }, secret: 'khoa', kinds: ['ANNOUNCEMENT'], enabled: true });
  const roles = (await call<Array<{ id: number }>>('GET', '/roles')).data;
  expect((await announce('Chỉ một vai trò', { kind: 'roles', roleIds: [roles[0]!.id] })).ok).toBe(true);
  expect((await announce('Chỉ vài người', { kind: 'members', memberIds: ['1'] })).ok).toBe(true);
  expect((await announce('Họp toàn CLB e2e', { kind: 'all' })).ok).toBe(true);

  await until('tin tới kênh', async () => (await bodies(/^\/club$/)).length > 0);
  const sent = await bodies(/^\/club$/);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ kind: 'ANNOUNCEMENT', title: 'Họp toàn CLB e2e', body: 'Nội dung thông báo', club: expect.any(String) });
  expect(String(sent[0]!.url)).toMatch(/\/notifications$/);
  expect(String(sent[0]!.id)).toMatch(/^a:\d+$/);
  await until('ghi nhận lần gửi', async () => (await list()).channels.find((c) => c.id === channel.id)!.lastSentAt !== null);
});

test('discord gets an embed that can mention nobody, telegram its HTML and a button, ntfy its JSON', async ({ page }) => {
  const threadId = '123456789012345679';
  await make({ name: 'Discord', provider: 'discord', target: { threadId }, secret: DISCORD_HOOK, kinds: ['ANNOUNCEMENT'], enabled: true });
  await make({ name: 'Telegram', provider: 'telegram', target: { chatId: '-1001234567890' }, secret: TELEGRAM_TOKEN, kinds: ['ANNOUNCEMENT'], enabled: true });
  await make({ name: 'ntfy', provider: 'ntfy', target: { origin: SINK, topic: 'hbac-e2e' }, secret: 'tk_e2e_token', kinds: ['ANNOUNCEMENT'], enabled: true });
  expect((await announce('Họp <b>@everyone</b> & mang theo', { kind: 'all' })).ok).toBe(true);
  await until('ba kênh', async () => (await hits()).length >= 3);

  const all = await hits();
  const discord = all.find((h) => h.path.startsWith('/api/webhooks/'))!;
  expect(discord.query).toMatchObject({ wait: 'true', thread_id: threadId });
  const embed = JSON.parse(discord.body) as { allowed_mentions: unknown; embeds: Array<{ title: string; url: string }> };
  expect(embed.allowed_mentions).toEqual({ parse: [] });
  expect(embed.embeds[0]!.title).toBe('Họp <b>@everyone</b> & mang theo');

  const telegram = all.find((h) => h.path === `/bot${TELEGRAM_TOKEN}/sendMessage`)!;
  const tg = JSON.parse(telegram.body) as { parse_mode: string; text: string; reply_markup: { inline_keyboard: Array<Array<{ text: string }>> } };
  expect(tg.parse_mode).toBe('HTML');
  expect(tg.text).toContain('<b>Họp &lt;b&gt;@everyone&lt;/b&gt; &amp; mang theo</b>');
  expect(tg.reply_markup.inline_keyboard[0]![0]!.text).toBe('Mở trên HBAC');

  const ntfy = all.find((h) => h.path === '/')!;
  expect(ntfy.headers.authorization).toBe('Bearer tk_e2e_token');
  expect(JSON.parse(ntfy.body)).toMatchObject({ topic: 'hbac-e2e', title: 'Họp <b>@everyone</b> & mang theo' });

  // The screen finds the Telegram group for whoever typed the bot's token.
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/home?settings=connections&connect=telegram');
  await page.getByTestId('webhook-add').click();
  const form = page.getByTestId('webhook-form');
  await expect(form).toBeVisible();
  await form.getByLabel('Token bot Telegram').fill(TELEGRAM_TOKEN);
  await form.getByRole('button', { name: 'Tìm nhóm' }).click();
  await form.getByTestId('telegram-chats').getByRole('button', { name: /CLB HBAC/ }).click();
  await expect(form.getByLabel('Chat ID của nhóm')).toHaveValue('-1001234567890');
});

test('a webhook deleted at its end switches the channel off, says so, and nothing more is sent to it', async ({ page }) => {
  const gone = await make({ name: 'Webhook đã xoá', provider: 'discord', target: {}, secret: `${SINK}/api/webhooks/123456789012345678/gonegonegonegonegonegone`, kinds: ['ANNOUNCEMENT'], enabled: true });
  expect((await announce('Tin thứ nhất', { kind: 'all' })).ok).toBe(true);
  await until('kênh tự tắt', async () => (await list()).channels.find((c) => c.id === gone.id)!.enabled === false);
  const off = (await list()).channels.find((c) => c.id === gone.id)!;
  expect(off.disabledReason).toContain('404');
  expect(off.disabledReason).not.toContain('gonegone');
  const before = (await hits()).length;
  expect((await announce('Tin thứ hai', { kind: 'all' })).ok).toBe(true);
  await new Promise((r) => setTimeout(r, 1500));
  expect((await hits()).length).toBe(before);

  await signIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/home?settings=connections&connect=discord');
  await expect(page.getByTestId('webhook-problem').filter({ visible: true })).toContainText('Đã tự tắt');
});

test('a member without settings.manage is refused with 403', async () => {
  const member = await person('webhook-member@e2e.test', 'Thành Viên Thường');
  for (const [method, path, body] of [
    ['GET', '/settings/webhooks', undefined],
    ['POST', '/settings/webhooks', { data: { name: 'x', provider: 'generic', target: { url: `${SINK}/x` }, kinds: ['ANNOUNCEMENT'], enabled: true } }],
    ['POST', '/settings/webhooks/test', { data: { provider: 'generic', target: { url: `${SINK}/x` } } }],
    ['POST', '/settings/webhooks/telegram-chats', { data: { provider: 'telegram', target: {}, secret: TELEGRAM_TOKEN } }],
    ['DELETE', '/settings/webhooks/1', undefined],
  ] as const) {
    const r = await callAs(member, method, path, body);
    expect([method, path, r.http]).toEqual([method, path, 403]);
  }
  expect(await hits()).toEqual([]);
});

for (const [label, width, height] of [['phone', 390, 844], ['computer', 1280, 800]] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`the section and its form have no accessibility problem or overflow, ${label}, ${theme}`, async ({ page }) => {
      await make({ name: 'Kênh có lỗi', provider: 'ntfy', target: { origin: SINK, topic: 'hbac-e2e' }, secret: '', kinds: ['ANNOUNCEMENT', 'TASK_SUBMITTED'], enabled: true });
      await signIn(page);
      await page.addInitScript((t) => { if (window === window.top) localStorage.setItem('hbac-theme', t); }, theme);
      await page.setViewportSize({ width, height });
      await page.goto('/home?settings=connections&connect=ntfy');
      await expect(page.getByTestId('webhooks-panel')).toBeVisible();
      await expect(page.locator('html').first()).toHaveClass(theme === 'dark' ? /dark/ : /^(?!.*\bdark\b).*$/);
      await expectClean(page, 'danh sách kênh');

      await page.getByTestId('webhook-add').click();
      await expect(page.getByTestId('webhook-form')).toBeVisible();
      await page.getByLabel('Máy chủ ntfy').fill('https://ntfy.sh');
      await expect(page.getByTestId('ntfy-public-warning')).toBeVisible();
      await page.getByTestId('webhook-save').click();
      await expect(page.getByTestId('webhook-form-error')).toBeVisible();
      await expectClean(page, 'form kênh');
    });
  }
}

test('an ntfy channel moved to another server says its saved token stays behind', async ({ page }) => {
  await make({ name: 'ntfy riêng', provider: 'ntfy', target: { origin: SINK, topic: 'hbac-e2e' }, secret: 'tk_e2e_token', kinds: ['ANNOUNCEMENT'], enabled: true });
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/home?settings=connections&connect=ntfy');
  await page.getByRole('button', { name: 'Thao tác với kênh ntfy riêng' }).click();
  await page.getByRole('menuitem', { name: 'Sửa' }).click();
  const form = page.getByTestId('webhook-form');
  await expect(form.getByLabel('Token (không bắt buộc)')).toHaveAttribute('placeholder', /Đã lưu/);
  await expect(page.getByTestId('ntfy-token-dropped')).toHaveCount(0);
  await form.getByLabel('Máy chủ ntfy').fill('https://ntfy.sh');
  await expect(page.getByTestId('ntfy-token-dropped')).toBeVisible();
  await page.getByTestId('webhook-save').click();
  await until('bỏ token cũ', async () => (await list()).channels[0]!.hasSecret === false);
});

for (const [label, width, height] of [['phone', 390, 844], ['computer', 1280, 800]] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`the steps of a provider with no channel have no accessibility problem or overflow, ${label}, ${theme}`, async ({ page }) => {
      await signIn(page);
      await page.addInitScript((t) => { if (window === window.top) localStorage.setItem('hbac-theme', t); }, theme);
      await page.setViewportSize({ width, height });
      for (const provider of ['ntfy', 'discord', 'telegram', 'webhook']) {
        await page.goto(`/home?settings=connections&connect=${provider}`);
        await expect(page.getByTestId('webhook-form')).toBeVisible();
        await expect(page.getByTestId('connect-notes')).toBeVisible();
        await expectClean(page, `các bước ${provider}`);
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
