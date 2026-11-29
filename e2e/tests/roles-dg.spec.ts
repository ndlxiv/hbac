import { expect, test } from '@playwright/test';
import { call, callAs, person, sql } from '../support/harness';

// Roles without overlap (Plan DG A, 29/11/2026): a role of one job opens that job only. Migration 0066 renamed the club's
// roles; this holds what each one then lets someone do, through the server.

const roleId = async (name: string, permissions: string[]) => {
  const found = sql<{ id: number }>(`SELECT id FROM roles WHERE name = '${name}'`)[0];
  if (found) return found.id;
  const made = await call<{ id: number }>('POST', '/roles', { data: { name, description: '', permissions } });
  expect(made.ok, made.error).toBe(true);
  return made.data.id;
};

test('Đăng bài writes articles and sends no mail; Gửi mail sends mail and writes no article', async () => {
  const writer = await person('dang-bai-dg@e2e.test', 'Người Đăng Bài DG');
  const mailer = await person('gui-mail-dg@e2e.test', 'Người Gửi Mail DG');
  expect((await call('PATCH', `/members/${writer.id}/roles`, { roleIds: [await roleId('Đăng bài', ['posts.manage'])] })).ok).toBe(true);
  expect((await call('PATCH', `/members/${mailer.id}/roles`, { roleIds: [await roleId('Gửi mail', ['mail.campaigns'])] })).ok).toBe(true);

  const post = { title: 'Bài thử DG', slug: `bai-thu-dg-${Date.now()}`, excerpt: 'Thử', body: 'Nội dung', category: 'news' };
  expect((await callAs(writer, 'POST', '/posts', { data: post })).ok).toBe(true);
  expect((await callAs(writer, 'POST', '/mail/campaigns', { data: { name: 'Không được DG', subject: 'x', body: '<p>x</p>' } })).http).toBe(403);

  expect((await callAs(mailer, 'POST', '/mail/campaigns', { data: { name: 'Được DG', subject: 'x', body: '<p>x</p>' } })).ok).toBe(true);
  expect((await callAs(mailer, 'POST', '/posts', { data: post })).http).toBe(403);
});
