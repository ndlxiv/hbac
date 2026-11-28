import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { BASE, makeCampaign, signIn, sql } from '../support/harness';

// Plan CG 7: a reply to a campaign reaches the Worker's email() handler (wrangler's local email endpoint stands in
// for Cloudflare Email Routing), is read on the mail screen and answered there.

const STATE = join(dirname(fileURLToPath(import.meta.url)), '..', '.state');
const secret = () => /AUTH_SECRET=(\w+)/.exec(readFileSync(join(STATE, 'e2e.env'), 'utf8'))![1]!;
/** The token api/src/lib/crypto.ts replyToken makes. */
const token = (rid: number) => `${rid}x${createHmac('sha256', secret()).update(`reply.${rid}`).digest().subarray(0, 8).toString('hex')}`;

test.beforeEach(async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
});

test.afterAll(() => {
  sql("UPDATE system_config SET value = '' WHERE key = 'MAIL_REPLY_INBOX'");
});

test('a reply is filed under its campaign, read with its pictures held back, and answered from the web', async ({ page }) => {
  sql("INSERT INTO system_config (key, value) VALUES ('MAIL_REPLY_INBOX', 'phanhoi@hbac.io.vn') ON CONFLICT(key) DO UPDATE SET value = excluded.value");
  const id = await makeCampaign('Phản hồi CG', 'Họ tên,Email\nAn,traloi@e2e.test', { subject: 'Mời họp', body: '<!doctype html><html><body><p>Mời</p></body></html>' });
  const rid = Number(sql<{ id: number }>(`SELECT id FROM mail_recipients WHERE campaign_id = ${id}`)[0]!.id);

  const raw = [
    'From: An Trả Lời <traloi@e2e.test>',
    `To: phanhoi+${token(rid)}@hbac.io.vn`,
    'Subject: Re: Mời họp',
    'Message-ID: <reply-1@e2e.test>',
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=utf-8',
    '',
    '<p>Em sẽ đến ạ</p><img src="https://example.com/track.gif" alt="">',
    '',
  ].join('\r\n');
  const r = await fetch(`${BASE}/cdn-cgi/handler/email?from=traloi@e2e.test&to=phanhoi%2B${token(rid)}@hbac.io.vn`, { method: 'POST', body: raw });
  expect(r.ok).toBe(true);

  await page.goto('/mail?tab=replies');
  const list = page.getByTestId('reply-threads');
  await expect(list).toContainText('An Trả Lời');
  await expect(list).toContainText('Phản hồi CG');
  // The unread count on Hòm thư, in the hub's column from lg (Plan CR).
  await expect(page.getByRole('navigation', { name: 'Mục' }).getByRole('button', { name: /Hòm thư/ })).toContainText('1');
  await list.getByRole('button', { name: /An Trả Lời/ }).click();

  const thread = page.getByTestId('reply-thread');
  await expect(thread.frameLocator('iframe').first().getByText('Em sẽ đến ạ')).toBeVisible();
  await expect(thread.getByText('Ảnh từ bên ngoài đang ẩn.')).toBeVisible();
  await expect(thread.frameLocator('iframe').first().locator('img[data-src]')).toHaveCount(1);

  await thread.getByLabel('Trả lời traloi@e2e.test').fill('Cảm ơn em, hẹn gặp.');
  await thread.getByRole('button', { name: 'Gửi trả lời' }).click();
  await expect(page.getByText('Đã gửi trả lời tới traloi@e2e.test')).toBeVisible();
  await expect(thread.getByTestId('reply-message')).toHaveCount(2);
  expect(sql(`SELECT direction FROM mail_messages ORDER BY id`).map((m) => m.direction)).toEqual(['in', 'out']);
});

// Plan CL 4: mail sent straight to the inbox address is Thư đến, read and answered the same way.
test('mail sent straight to the inbox is filed under Thư đến and answered from the web', async ({ page }) => {
  sql("INSERT INTO system_config (key, value) VALUES ('MAIL_REPLY_INBOX', 'phanhoi@hbac.io.vn') ON CONFLICT(key) DO UPDATE SET value = excluded.value");
  const raw = [
    'From: Công ty Đối Tác <doitac@e2e.test>',
    'To: phanhoi@hbac.io.vn',
    'Subject: Hợp tác tài trợ HBAAC',
    'Message-ID: <direct-1@e2e.test>',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    '',
    'Chúng tôi muốn tài trợ cuộc thi.',
    '',
  ].join('\r\n');
  const r = await fetch(`${BASE}/cdn-cgi/handler/email?from=doitac@e2e.test&to=phanhoi@hbac.io.vn`, { method: 'POST', body: raw });
  expect(r.ok).toBe(true);

  await page.goto('/mail?tab=replies');
  await page.getByRole('tab', { name: /Thư đến/ }).click();
  await expect(page).toHaveURL(/box=direct/);
  const list = page.getByTestId('reply-threads');
  await expect(list).toContainText('Công ty Đối Tác');
  await expect(list).toContainText('Hợp tác tài trợ HBAAC');
  await list.getByRole('button', { name: /Công ty Đối Tác/ }).click();
  const thread = page.getByTestId('reply-thread');
  await thread.getByLabel('Trả lời doitac@e2e.test').fill('Cảm ơn anh chị, CLB sẽ liên hệ lại.');
  await thread.getByRole('button', { name: 'Gửi trả lời' }).click();
  await expect(page.getByText('Đã gửi trả lời tới doitac@e2e.test')).toBeVisible();
  await thread.getByRole('button', { name: 'Lưu trữ' }).click();
  await expect(list).not.toContainText('Công ty Đối Tác');
  await page.getByRole('tab', { name: 'Lưu trữ' }).click();
  await list.getByRole('button', { name: /Công ty Đối Tác/ }).click();
  await thread.getByRole('button', { name: 'Chuyển về hòm thư' }).click();
  await expect(list).toContainText('Chưa có hội thoại nào được lưu trữ.');
  await page.getByRole('tab', { name: /Thư đến/ }).click();
  await expect(list).toContainText('Công ty Đối Tác');
  // The empty other box says so instead of showing nothing.
  await page.getByRole('tab', { name: /Trả lời đợt gửi/ }).click();
  await expect(page.getByTestId('reply-threads')).toContainText(/Chưa có ai trả lời đợt gửi nào|Phản hồi CG/);
});
