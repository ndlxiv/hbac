import { expect, test } from '@playwright/test';
import { call, callAs, makeCampaign, person, signIn, signInAs, sql } from '../support/harness';

// Plan CL 5: a campaign written by someone without mail.approve waits for an approver before it goes.

test('a writer asks for approval, an approver refuses with why, then approves and it goes', async ({ page, browser }) => {
  const role = await call<{ id: number }>('POST', '/roles', { data: { name: 'Soạn mail CL', description: '', permissions: ['mail.campaigns'] } });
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

// Plan CL 5: an approver without mail.campaigns reviews only what waits for approval.
test('an approver who cannot write sees only the campaigns waiting, and approves one', async ({ page }) => {
  const approveRole = await call<{ id: number }>('POST', '/roles', { data: { name: 'Chỉ duyệt mail CL', description: '', permissions: ['mail.approve'] } });
  expect(approveRole.ok, approveRole.error).toBe(true);
  const reviewer = await person('reviewer-cl@e2e.test', 'Người Chỉ Duyệt');
  expect((await call('PATCH', `/members/${reviewer.id}/roles`, { roleIds: [approveRole.data.id] })).ok).toBe(true);
  const nobody = await person('nobody-cl@e2e.test', 'Người Không Quyền Mail');

  const waiting = await makeCampaign('Đợt chờ người chỉ duyệt', 'Họ tên,Email\nAn,cho-duyet@e2e.test');
  const draft = await makeCampaign('Đợt nháp riêng', 'Họ tên,Email\nAn,nhap@e2e.test');
  sql(`UPDATE mail_campaigns SET approval_state = 'requested' WHERE id = ${waiting}`);
  const ref = (id: number) => sql<{ public_id: string }>(`SELECT public_id FROM mail_campaigns WHERE id = ${id}`)[0]!.public_id;

  const list = await callAs<Array<{ id: number }>>(reviewer, 'GET', '/mail/campaigns');
  expect(list.ok, list.error).toBe(true);
  expect(list.data.map((c) => c.id)).toEqual([waiting]);
  expect((await callAs(reviewer, 'GET', `/mail/campaigns/${draft}`)).http).toBe(404);
  expect((await callAs(nobody, 'GET', '/mail/campaigns')).http).toBe(403);

  await signInAs(page, reviewer);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/mail');
  // From lg the parts of Gửi mail are the hub's column (Plan CR), below it tabs.
  await expect(page.getByRole('navigation', { name: 'Mục' }).getByRole('button', { name: /Đợt gửi chờ duyệt/ })).toBeVisible();
  await expect(page.getByText('Đợt chờ người chỉ duyệt')).toBeVisible();
  await expect(page.getByText('Đợt nháp riêng')).toHaveCount(0);
  await page.goto(`/mail/${ref(waiting)}`);
  await page.getByTestId('campaign-approve').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Duyệt và gửi' }).click();
  await expect(page.getByText('Đã duyệt. Mail đang được gửi đi.')).toBeVisible();
});
