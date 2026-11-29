import { expect, test } from '@playwright/test';
import { call, callAs, makeCampaign, person, signInAs, sql } from '../support/harness';

// Plan DG C (29/11/2026): a role adds a permission for holders in a given Ban; a lead lends one article or one campaign
// to a member of their own Ban, used once, taken back before use if need be.

const teamId = (name: string) => sql<{ id: number }>(`SELECT id FROM teams WHERE name = '${name}'`)[0]!.id;
const post = (tag: string) => ({ data: { title: `Bài lượt cấp ${tag}`, slug: `bai-luot-cap-${tag}-${Date.now()}`, excerpt: 'Thử', body: 'Nội dung', category: 'news' } });

test('a lead lends one article within their Ban; it is written and published once, then gone', async ({ page }) => {
  const tt = teamId('Truyền thông');
  const other = teamId('Chuyên môn');
  const role = await call<{ id: number }>('POST', '/roles', { data: { name: `Trưởng ban thử ${Date.now()}`, description: '', permissions: [], teamPermissions: [{ teamId: tt, permission: 'grants.post' }] } });
  expect(role.ok, role.error).toBe(true);
  const lead = await person('lead-tt-dg@e2e.test', 'Trưởng Ban TT DG');
  const writer = await person('writer-tt-dg@e2e.test', 'Người Viết TT DG');
  const outsider = await person('outsider-dg@e2e.test', 'Người Ngoài Ban DG');
  expect((await call('POST', '/teams/members', { memberIds: [lead.id, writer.id], teamId: tt })).ok).toBe(true);
  expect((await call('POST', '/teams/members', { memberIds: [outsider.id], teamId: other })).ok).toBe(true);
  const roles = sql<{ role_id: number }>(`SELECT role_id FROM member_roles WHERE member_id = ${lead.id}`).map((r) => r.role_id);
  expect((await call('PATCH', `/members/${lead.id}/roles`, { roleIds: [...roles, role.data.id] })).ok).toBe(true);

  // Within the lead's Ban only, and only what the Ban adds to the role.
  expect((await callAs(lead, 'POST', '/grants', { memberId: outsider.id, kind: 'post' })).http).toBe(403);
  expect((await callAs(lead, 'POST', '/grants', { memberId: writer.id, kind: 'campaign' })).http).toBe(403);
  const given = await callAs<{ id: number; state: string }>(lead, 'POST', '/grants', { memberId: writer.id, kind: 'post' });
  expect(given.ok, given.error).toBe(true);
  expect(given.data.state).toBe('open');

  // One article: written, a second refused, published, then not editable any more.
  const made = await callAs<{ id: number }>(writer, 'POST', '/posts', post('a'));
  expect(made.ok, made.error).toBe(true);
  expect((await callAs(writer, 'POST', '/posts', post('b'))).http).toBe(403);
  expect((await callAs(writer, 'POST', `/posts/${made.data.id}/status`, { published: true })).ok).toBe(true);
  expect((await callAs(writer, 'PATCH', `/posts/${made.data.id}`, { data: post('c').data })).ok).toBe(false);
  const mine = await callAs<{ mine: Array<{ state: string }> }>(writer, 'GET', '/grants');
  expect(mine.data.mine[0]!.state).toBe('used');

  // The lead's screen lists their Ban, not the outsider.
  await signInAs(page, lead);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/portal?settings=grants');
  await expect(page.getByTestId('grants-panel')).toContainText('Người Viết TT DG');
  await expect(page.getByTestId('grants-panel')).not.toContainText('Người Ngoài Ban DG');
});

test('one campaign lent goes without approval, once; a grant taken back before use is gone', async () => {
  const sender = await person('sender-lent-dg@e2e.test', 'Người Gửi Tạm DG');
  // The administrator holds members.manage: lends to anyone.
  const given = await call<{ id: number }>('POST', '/grants', { memberId: sender.id, kind: 'campaign' });
  expect(given.ok, given.error).toBe(true);
  const first = await makeCampaign('Đợt gửi tạm DG', 'Họ tên,Email\nAn,gui-tam-dg@e2e.test');
  const second = await makeCampaign('Đợt gửi tạm hai DG', 'Họ tên,Email\nAn,gui-tam-hai-dg@e2e.test');
  sql(`UPDATE mail_campaigns SET created_by = ${sender.id} WHERE id IN (${first}, ${second})`);
  expect((await callAs(sender, 'POST', `/mail/campaigns/${first}/send`)).ok).toBe(true);
  expect(sql<{ status: string }>(`SELECT status FROM mail_campaigns WHERE id = ${first}`)[0]!.status).not.toBe('draft');
  expect((await callAs(sender, 'POST', `/mail/campaigns/${second}/send`)).http).toBe(403);

  const writer = await person('revoked-dg@e2e.test', 'Người Bị Thu Hồi DG');
  const lent = await call<{ id: number }>('POST', '/grants', { memberId: writer.id, kind: 'post' });
  expect(lent.ok, lent.error).toBe(true);
  expect((await call('DELETE', `/grants/${lent.data.id}`)).ok).toBe(true);
  expect((await callAs(writer, 'POST', '/posts', post('d'))).http).toBe(403);
});
