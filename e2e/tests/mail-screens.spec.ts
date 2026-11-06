import { expect, test } from '@playwright/test';
import { call, campaign, makeCampaign, setConfig, signIn, tick, until } from '../support/harness';

// The mail screens, as someone uses them.

test.beforeEach(async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
});

test('from a new campaign to everyone mailed', async ({ page }) => {
  await page.goto('/mail');
  await page.getByRole('button', { name: 'Tạo đợt gửi', exact: true }).first().click();
  await page.locator('#campaign-name').fill('Thử giao diện');
  await page.getByRole('radio', { name: /Khung CLB/ }).click();
  await page.getByRole('button', { name: 'Tạo và soạn' }).click();
  await expect(page.getByTestId('campaign-page')).toBeVisible();

  // A list with rows that cannot be used: what was left out stays on screen once it is loaded.
  await page.getByLabel('Danh sách người nhận').fill('Họ tên\tEmail\tĐội\nAn\tuian@e2e.test\tA\nBình\tkhong-hop-le\tB\nChi\tuian@e2e.test\tC\nCúc\tuicuc@e2e.test\tD');
  await page.getByRole('button', { name: 'Nạp danh sách' }).click();
  await expect(page.getByText('Đã nạp 2, bỏ qua 2')).toBeVisible();
  await expect(page.getByTestId('recipient-count')).toContainText('2 người nhận');
  await expect(page.getByTestId('skipped-rows')).toContainText('Bỏ qua 2 dòng');
  await expect(page.getByTestId('skipped-rows')).toContainText('khong-hop-le');
  await expect(page.getByTestId('list-report').getByRole('combobox')).toHaveValue('Email');

  await page.locator('#campaign-subject').fill('Chào {{Họ tên}}');
  await expect(page.getByTestId('save-state')).toHaveText('Đã lưu');

  // A word edited on the mail itself: the variable and nothing of the editor stay in what is saved.
  const id = Number(new URL(page.url()).pathname.split('/').pop());
  const frame = page.frameLocator('iframe[title^="Mail, bấm"]');
  await frame.locator('p', { hasText: 'Nội dung mail viết ở đây' }).click();
  await page.keyboard.press('End');
  await page.keyboard.type(' Thêm chữ.');
  await until('lưu chỗ vừa sửa', async () => (await call<{ body: string }>('GET', `/mail/campaigns/${id}`)).data.body.includes('Thêm chữ.'));
  const saved = (await call<{ body: string }>('GET', `/mail/campaigns/${id}`)).data.body;
  expect(saved).toContain('{{Họ tên}}');
  expect(saved).not.toMatch(/contenteditable|data-hbac/);

  await page.getByRole('button', { name: 'Gửi thử cho tôi' }).click();
  await expect(page.getByText('Đã gửi thử tới admin@e2e.test')).toBeVisible();

  await page.getByTestId('campaign-send').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Gửi', exact: true }).click();
  await expect(page.getByTestId('campaign-progress')).toBeVisible();

  // The table is open once it sends: it is where progress is read.
  await expect(page.getByTestId('recipient-table')).toBeVisible();
  await until('gửi xong', async () => (await campaign(id)).status === 'done');
  await expect(page.getByTestId('campaign-bar-status')).toContainText('Đã gửi 2/2');
  await expect(page.getByTestId('recipient-row').or(page.getByTestId('recipient-table').getByRole('listitem')).first()).toContainText('Đã gửi');
});

test('a campaign that failed for everyone says so, and offers to send again', async ({ page }) => {
  const id = await makeCampaign('Lỗi hết', 'Họ tên,Email\nA,fail+allui0@e2e.test\nB,fail+allui1@e2e.test');
  await call('POST', `/mail/campaigns/${id}/send`, {});
  await until('xong', async () => (await campaign(id)).status === 'done');

  await page.goto('/mail');
  const row = page.getByTestId('campaign-row').filter({ hasText: 'Lỗi hết' });
  await expect(row).toContainText('Gửi lỗi');
  await expect(row).not.toContainText('Đã gửi xong');
  await expect(row.getByRole('button', { name: /Gửi lại 2 lỗi/ })).toBeVisible();

  await page.getByRole('button', { name: /Có lỗi/ }).first().click();
  await expect(row).toBeVisible();
  await expect(page.getByTestId('campaign-row').filter({ hasText: 'Thử giao diện' })).toHaveCount(0);

  await row.getByRole('link').first().click();
  await expect(page.getByTestId('campaign-bar-status')).toContainText('Chưa gửi được mail nào, 2 lỗi');
  await expect(page.getByTestId('campaign-bar').getByRole('button', { name: 'Gửi lại 2 lỗi' })).toBeVisible();
});

test('sending again on a paused campaign says what to press next', async ({ page }) => {
  const list = `Họ tên,Email\n${[0, 1, 2, 3, 4].map((i) => `F${i},fail+pausedui${i}@e2e.test`).join('\n')}\nA,pausedui@e2e.test`;
  const id = await makeCampaign('Tạm dừng có lỗi', list);
  await call('POST', `/mail/campaigns/${id}/send`, {});
  await until('tự tạm dừng', async () => (await campaign(id)).status === 'paused');
  await page.goto(`/mail/${id}`);
  await page.getByTestId('campaign-bar').getByRole('button', { name: 'Gửi lại 5 lỗi' }).click();
  await expect(page.getByText('Đã đưa 5 người vào hàng chờ. Bấm Gửi tiếp để gửi.')).toBeVisible();
  await expect(page.getByTestId('campaign-bar').getByRole('button', { name: 'Gửi tiếp' })).toBeVisible();
  await tick();
  expect((await campaign(id)).status).toBe('paused');
  await call('DELETE', `/mail/campaigns/${id}`);
});

test('with no sending account the screens say so before anyone presses Gửi', async ({ page }) => {
  const id = await makeCampaign('Chưa cấu hình trên màn hình', 'Họ tên,Email\nA,nomailui@e2e.test');
  try {
    setConfig('MAIL_PROVIDER', 'smtp');
    await page.goto('/mail');
    await expect(page.getByTestId('mail-problem')).toContainText('Chưa gửi được mail');
    await expect(page.getByTestId('mail-problem').getByRole('link', { name: 'Mở Cài đặt, Email' })).toBeVisible();
    await page.goto(`/mail/${id}`);
    await expect(page.getByTestId('campaign-mail-problem')).toBeVisible();
    await expect(page.getByTestId('campaign-send')).toBeDisabled();
  } finally {
    setConfig('MAIL_PROVIDER', 'log');
  }
  await call('DELETE', `/mail/campaigns/${id}`);
});
