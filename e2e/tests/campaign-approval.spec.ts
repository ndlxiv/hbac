import { expect, test } from '@playwright/test';
import { call, callAs, makeCampaign, person, signIn, signInAs, sql } from '../support/harness';

// Plan CL 5, Plan DG B: a campaign written by someone with mail.draft waits for a holder of mail.campaigns before it goes.

test('a writer asks for approval, an approver refuses with why, then approves and it goes', async ({ page, browser }) => {
  const role = await call<{ id: number }>('POST', '/roles', { data: { name: 'Soạn mail CL', description: '', permissions: ['mail.draft'] } });
  expect(role.ok, role.error).toBe(true);
  const writer = await person('writer-cl@e2e.test', 'Người Soạn Mail');
  expect((await call('PATCH', `/members/${writer.id}/roles`, { roleIds: [role.data.id] })).ok).toBe(true);
  const id = await makeCampaign('Đợt cần duyệt CL', 'Họ tên,Email\nAn,duyet-a@e2e.test\nBình,duyet-b@e2e.test');
  sql(`UPDATE mail_campaigns SET created_by = ${writer.id} WHERE id = ${id}`);
  const publicId = sql<{ public_id: string }>(`SELECT public_id FROM mail_campaigns WHERE id = ${id}`)[0]!.public_id;

  // The writer: no Gửi, only Gửi duyệt; once asked it is locked and says it waits.
  await signInAs(page, writer);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/mail/${publicId}?step=5`);
  await expect(page.getByTestId('campaign-send')).toHaveCount(0);
  await page.getByTestId('campaign-request-approval').click();
  await expect(page.getByText('Đã gửi duyệt. Người duyệt được báo ngay.')).toBeVisible();
  await expect(page.getByTestId('campaign-approval')).toContainText('Đang chờ người duyệt');

  // The approver: the note says who asked; a refusal needs a reason, which the writer then reads.
  const admin = await browser.newPage();
  await signIn(admin);
  await admin.setViewportSize({ width: 1440, height: 900 });
  await admin.goto(`/mail/${publicId}`);
  await expect(admin.getByTestId('campaign-approval')).toContainText('Người Soạn Mail gửi duyệt');
  await admin.getByTestId('campaign-reject').click();
  await admin.getByRole('alertdialog').getByLabel('Lý do từ chối').fill('Thiếu link đăng ký.');
  await admin.getByRole('alertdialog').getByRole('button', { name: 'Từ chối' }).click();
  await expect(admin.getByText('Đã từ chối và báo người soạn.')).toBeVisible();

  await page.reload();
  await expect(page.getByTestId('campaign-approval')).toContainText('từ chối: Thiếu link đăng ký.');
  await page.goto(`/mail/${publicId}?step=5`);
  await page.getByTestId('campaign-request-approval').click();
  await expect(page.getByTestId('campaign-approval')).toContainText('Đang chờ người duyệt');

  await admin.reload();
  await admin.getByTestId('campaign-approve').click();
  await admin.getByRole('alertdialog').getByRole('button', { name: 'Duyệt và gửi' }).click();
  await expect(admin.getByText('Đã duyệt. Mail đang được gửi đi.')).toBeVisible();
  await expect.poll(() => sql<{ status: string }>(`SELECT status FROM mail_campaigns WHERE id = ${id}`)[0]!.status).not.toBe('draft');
  await admin.close();
});

// Plan DG B: every member reads the sent campaigns (never their recipients, never another's draft) unless mail.campaigns
// hides one; a member with only Thành viên writes their own and sends it for approval; every member reads the articles.
test('a member reads the sent campaigns, not their recipients nor another draft; a hidden one goes', async ({ page }) => {
  const member = await person('thanh-vien-dg@e2e.test', 'Người Thành Viên DG');
  const sent = await makeCampaign('Đợt đã gửi DG', 'Họ tên,Email\nAn,da-gui-dg@e2e.test');
  sql(`UPDATE mail_campaigns SET status = 'done' WHERE id = ${sent}`);
  const draft = await makeCampaign('Đợt nháp của quản trị DG', 'Họ tên,Email\nAn,nhap-dg@e2e.test');

  const list = await callAs<Array<{ id: number }>>(member, 'GET', '/mail/campaigns');
  expect(list.ok, list.error).toBe(true);
  expect(list.data.map((c) => c.id)).toContain(sent);
  expect(list.data.map((c) => c.id)).not.toContain(draft);
  expect((await callAs(member, 'GET', `/mail/campaigns/${draft}`)).http).toBe(404);
  expect((await callAs(member, 'GET', `/mail/campaigns/${sent}/recipients`)).http).toBe(404);
  // A copy of someone else's campaign takes its words, never its list.
  const copy = await callAs<{ id: number }>(member, 'POST', `/mail/campaigns/${sent}/duplicate`);
  expect(copy.ok, copy.error).toBe(true);
  expect(sql<{ n: number }>(`SELECT COUNT(*) AS n FROM mail_recipients WHERE campaign_id = ${copy.data.id}`)[0]!.n).toBe(0);
  // Their own draft cannot go out without approval.
  expect((await callAs(member, 'POST', `/mail/campaigns/${copy.data.id}/send`)).http).toBe(403);

  await signInAs(page, member);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/mail');
  await expect(page.getByText('Đợt đã gửi DG', { exact: true })).toBeVisible();
  await expect(page.getByText('Đợt nháp của quản trị DG')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tạo đợt gửi' })).toBeVisible();

  // Hidden by mail.campaigns: gone from the member's list and page.
  expect((await call('PATCH', `/mail/campaigns/${sent}/hidden`, { hidden: true })).ok).toBe(true);
  await page.reload();
  await expect(page.getByText('Đợt đã gửi DG', { exact: true })).toHaveCount(0);
  expect((await callAs(member, 'GET', `/mail/campaigns/${sent}`)).http).toBe(404);

  // The articles' list, read only.
  await page.goto('/posts');
  await expect(page.getByRole('button', { name: 'Viết bài mới' })).toHaveCount(0);
  expect((await callAs(member, 'GET', '/posts')).ok).toBe(true);
});
