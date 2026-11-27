import { expect, test } from '@playwright/test';
import { call, makeCampaign, signIn, sql, until } from '../support/harness';

// Plan CG 3 to 5: a backup sending account in Cài đặt → Email, each account's day on the mail screen, and a
// campaign's sender, signature and closing line, seen in its preview.

test.beforeEach(async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
});

test.afterAll(() => {
  // The backup account is this test's: the others send from the main one alone.
  sql("UPDATE system_config SET value = '' WHERE key LIKE '%\\_2' ESCAPE '\\'");
});

test('a backup account is saved on its own tab, with its own daily budget, and shows on the mail screen', async ({ page }) => {
  await page.goto('/portal?settings=email');
  await page.getByRole('tab', { name: 'Tài khoản dự phòng' }).click();
  await expect(page.getByText('Chưa có tài khoản dự phòng')).toBeVisible();
  await page.getByLabel('Gmail gửi').fill('du-phong@e2e.test');
  await page.getByLabel('Tên người gửi').fill('HBAC dự phòng');
  await page.getByLabel('Hạn mức mỗi ngày').fill('300');
  await page.getByRole('button', { name: /Lưu/ }).first().click();
  await expect(page.getByText('Đã lưu cấu hình email')).toBeVisible();

  const two = (await call<{ configured: boolean; fromAddress: string; dailyBudget: number }>('GET', '/settings/mail', undefined, [2])).data;
  expect(two).toMatchObject({ configured: true, fromAddress: 'du-phong@e2e.test', dailyBudget: 300 });
  const one = (await call<{ fromAddress: string }>('GET', '/settings/mail', undefined, [1])).data;
  expect(one.fromAddress).not.toBe('du-phong@e2e.test');

  await page.goto('/mail');
  const bars = page.getByTestId('account-budgets');
  await expect(bars).toContainText('Tài khoản chính');
  await expect(bars).toContainText('Tài khoản dự phòng');
  await expect(bars).toContainText('/300');
});

test('a campaign names its sender, signs off and turns the closing line off; the preview shows it', async ({ page }) => {
  const id = await makeCampaign('Người gửi CG', 'Họ tên,Email\nAn,nguoigui@e2e.test', { subject: 'Chào', body: '<!doctype html><html><body><p>Nội dung</p></body></html>' });
  await page.goto(`/mail/${id}?step=3`);
  const card = page.getByTestId('sender-card');
  await card.getByLabel('Tên hiển thị').fill('Ban Đối ngoại');
  await card.getByLabel('Trả lời tới (không bắt buộc)').fill('doingoai@e2e.test');
  await card.getByLabel('Chữ ký').fill('Ban Đối ngoại HBAC\n0901 234 567');
  await card.getByLabel('Dòng cuối cho biết vì sao người nhận nhận mail').uncheck();

  await until('lưu người gửi', async () => {
    const s = (await call<{ sender: { fromName: string; replyTo: string; signature: string; reasonEnabled: boolean } }>('GET', `/mail/campaigns/${id}`)).data.sender;
    return s.fromName === 'Ban Đối ngoại' && s.replyTo === 'doingoai@e2e.test' && s.signature.includes('0901') && s.reasonEnabled === false;
  });

  await page.getByTestId('campaign-next').click();
  await expect(page.getByTestId('campaign-step-title')).toHaveText('Xem lại');
  await expect(page.getByTestId('campaign-preview')).toContainText('Ban Đối ngoại <');
  await expect(page.getByTestId('campaign-preview')).toContainText('Trả lời tới: doingoai@e2e.test');
  await expect(page.getByTestId('campaign-checks')).toContainText('Đã tắt dòng cho biết vì sao');
  const mail = page.frameLocator('iframe[title="Xem trước mail"]');
  await expect(mail.getByText('0901 234 567')).toBeVisible();
  await expect(mail.getByText(/Bạn nhận mail này/)).toHaveCount(0);
});

// Plan CN 7: the club moves between its accounts from "Gửi từ"; one named but not set up says so where it is chosen.
test('Gửi từ lists each account with what it has left, and a backup not set up says so and how to fix it', async ({ page }) => {
  sql("UPDATE system_config SET value = '' WHERE key LIKE '%\\_2' ESCAPE '\\'");
  const id = await makeCampaign('Gửi từ CN', 'Họ tên,Email\nAn,guitu@e2e.test', { subject: 'Chào', body: '<p>Nội dung</p>' });
  const saved = await call('PATCH', `/mail/campaigns/${id}`, { data: { name: 'Gửi từ CN', subject: 'Chào', body: '<p>Nội dung</p>', format: 'html', sender: { account: 2, fromName: '', replyTo: '', signature: '', reasonEnabled: true, reasonLine: '' } } });
  expect(saved.ok, saved.error).toBe(true);

  await page.goto(`/mail/${id}?step=3`);
  const pick = page.getByTestId('sender-account');
  await expect(pick.locator('option:checked')).toHaveText('Tài khoản dự phòng: chưa cài');
  await expect(pick.locator('option', { hasText: /^Tài khoản chính: .+ \(còn \d+ lượt\)$/ })).toHaveCount(1);
  await expect(page.getByTestId('sender-account-problem')).toHaveText('Tài khoản dự phòng chưa được cài. Cài ở Cài đặt → Email, hoặc chọn Tự động.');

  await pick.selectOption('');
  await expect(page.getByTestId('sender-account-problem')).toHaveCount(0);
  await until('lưu Tự động', async () => (await call<{ sender: { account: number | null } }>('GET', `/mail/campaigns/${id}`)).data.sender.account === null);
});

