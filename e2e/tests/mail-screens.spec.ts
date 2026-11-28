import { expect, test } from '@playwright/test';
import { call, campaign, makeCampaign, setConfig, signIn, tick, until } from '../support/harness';

// The mail screens, as someone uses them.

test.beforeEach(async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
});

test('from a new campaign to everyone mailed, one step at a time', async ({ page }) => {
  await page.goto('/mail');
  await page.getByRole('button', { name: 'Tạo đợt gửi', exact: true }).first().click();
  await page.locator('#campaign-name').fill('Thử giao diện');
  await page.getByRole('radio', { name: /Khung CLB/ }).click();
  await page.getByRole('button', { name: 'Tạo và soạn' }).click();
  await expect(page.getByTestId('campaign-page')).toBeVisible();

  // The dialog was the Mẫu step: Người nhận is on screen, and nothing else of the campaign (Plan CE C).
  await expect(page).toHaveURL(/step=2/);
  await expect(page.getByTestId('campaign-step-title')).toHaveText('Người nhận');
  await expect(page.locator('#campaign-subject')).toHaveCount(0);
  await expect(page.getByTestId('campaign-preview')).toHaveCount(0);
  await expect(page.getByTestId('campaign-next')).toBeDisabled();
  await expect(page.getByTestId('campaign-step-problem')).toHaveText('Nạp danh sách người nhận để đi tiếp');

  // A list with rows that cannot be used: what was left out stays on screen once it is loaded.
  await page.getByLabel('Danh sách người nhận').fill('Họ tên\tEmail\tĐội\nAn\tuian@e2e.test\tA\nBình\tkhong-hop-le\tB\nChi\tuian@e2e.test\tC\nCúc\tuicuc@e2e.test\tD');
  await page.getByRole('button', { name: 'Nạp danh sách' }).click();
  await expect(page.getByText('Đã nạp 2, bỏ qua 2')).toBeVisible();
  await expect(page.getByTestId('recipient-count')).toContainText('2 người nhận');
  await expect(page.getByTestId('skipped-rows')).toContainText('Bỏ qua 2 dòng');
  await expect(page.getByTestId('skipped-rows')).toContainText('khong-hop-le');
  await expect(page.getByTestId('list-report').getByRole('combobox')).toHaveValue('Email');

  await page.getByTestId('campaign-next').click();
  await expect(page).toHaveURL(/step=3/);
  await expect(page.getByTestId('campaign-step-title')).toBeFocused();
  // The mail once, edited where it stands: no second copy beside it.
  await expect(page.getByTestId('campaign-preview')).toHaveCount(0);
  await page.locator('#campaign-subject').fill('Chào {{Họ tên}}');
  await expect(page.getByTestId('save-state')).toHaveText('Đã lưu');

  // A word edited on the mail itself: the variable and nothing of the editor stay in what is saved.
  const publicId = new URL(page.url()).pathname.split('/').pop()!;
  expect(publicId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  const id = (await call<{ id: number }>('GET', `/mail/campaigns/${publicId}`)).data.id;
  const frame = page.frameLocator('iframe[title^="Mail, bấm"]');
  await frame.locator('p', { hasText: 'Nội dung mail viết ở đây' }).click();
  await page.keyboard.press('End');
  await page.keyboard.type(' Thêm chữ.');
  await until('lưu chỗ vừa sửa', async () => (await call<{ body: string }>('GET', `/mail/campaigns/${id}`)).data.body.includes('Thêm chữ.'));
  const saved = (await call<{ body: string }>('GET', `/mail/campaigns/${id}`)).data.body;
  expect(saved).toContain('{{Họ tên}}');
  expect(saved).not.toMatch(/contenteditable|data-hbac/);

  // Back goes back a step, and forward again.
  await page.goBack();
  await expect(page.getByTestId('campaign-step-title')).toHaveText('Người nhận');
  await page.goForward();
  await expect(page.getByTestId('campaign-step-title')).toHaveText('Nội dung');

  await page.getByTestId('campaign-next').click();
  await expect(page.getByTestId('campaign-step-title')).toHaveText('Xem lại');
  await expect(page.getByTestId('campaign-preview')).toContainText('Chào An');
  await page.getByTestId('campaign-test').click();
  await expect(page.getByText('Đã gửi thử tới admin@e2e.test')).toBeVisible();
  await expect(page.getByTestId('campaign-checks')).toContainText('Đã gửi thử bản này');

  await page.getByTestId('campaign-next').click();
  await expect(page.getByTestId('campaign-step-title')).toHaveText('Gửi');
  await expect(page.getByTestId('campaign-send-summary')).toContainText('2 người');

  // The question quotes the mail as its first reader gets it, and how long it takes.
  await page.getByTestId('campaign-send').click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('Tiêu đề: Chào An');
  await expect(ask).toContainText('Từ: HBAC <club@e2e.test>');
  await expect(ask).toContainText('Tới: 2 người');
  await expect(ask).toContainText('Mail đi ngay sau khi bấm.');
  await expect(ask).not.toContainText('phần còn lại');
  await ask.getByRole('button', { name: 'Gửi', exact: true }).click();
  await expect(page.getByTestId('campaign-progress')).toBeVisible();

  // Gone: nothing left to write, what it said is in the preview.
  await expect(page.locator('#campaign-subject')).toHaveCount(0);
  await expect(page.getByTestId('campaign-preview')).toContainText('Chào An');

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
  // A campaign wanting a look stands as a card above the list (Plan CR), one that does not as a row: either way.
  const row = page.locator('[data-testid="campaign-row"], [data-testid="campaign-card"]').filter({ hasText: 'Lỗi hết' });
  await expect(row).toContainText('Gửi lỗi');
  await expect(row).not.toContainText('Đã gửi xong');
  await expect(row.getByRole('button', { name: /Gửi lại 2 lỗi/ })).toBeVisible();

  await page.getByRole('button', { name: /Có lỗi/ }).first().click();
  await expect(row).toBeVisible();
  await expect(page.locator('[data-testid="campaign-row"], [data-testid="campaign-card"]').filter({ hasText: 'Thử giao diện' })).toHaveCount(0);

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
    await page.goto(`/mail/${id}?step=5`);
    await expect(page.getByTestId('campaign-mail-problem')).toBeVisible();
    await expect(page.getByTestId('campaign-send')).toBeDisabled();
  } finally {
    setConfig('MAIL_PROVIDER', 'log');
  }
  await call('DELETE', `/mail/campaigns/${id}`);
});

test('setting a campaign for later, and changing one\'s mind', async ({ page }) => {
  const id = await makeCampaign('Hẹn trên màn hình', 'Họ tên,Email\nA,schedui@e2e.test');
  await page.goto(`/mail/${id}?step=5`);

  // A time already past is refused where it was chosen.
  await page.getByTestId('campaign-schedule').click();
  const dialog = page.getByTestId('schedule-dialog');
  await dialog.locator('#schedule-day').fill('2020-01-01');
  await dialog.getByRole('button', { name: 'Hẹn giờ gửi' }).click();
  await expect(dialog.getByRole('alert')).toContainText('sau bây giờ');

  const day = new Date(Date.now() + 7 * 3_600_000 + 86_400_000).toISOString().slice(0, 10);
  await dialog.locator('#schedule-day').fill(day);
  await dialog.locator('#schedule-time').fill('08:30');
  await dialog.getByRole('button', { name: 'Hẹn giờ gửi' }).click();
  await expect(page.getByTestId('campaign-bar-status')).toContainText('Hẹn gửi lúc 08:30');
  await expect(page.getByTestId('campaign-badge')).toHaveText('Hẹn giờ');
  await expect(page.locator('#campaign-subject')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Thay danh sách' })).toHaveCount(0);

  await page.goto('/mail');
  const row = page.locator('[data-testid="campaign-row"], [data-testid="campaign-card"]').filter({ hasText: 'Hẹn trên màn hình' });
  await expect(row).toContainText('Hẹn giờ');
  await expect(row).toContainText('Hẹn gửi lúc 08:30');
  await row.getByRole('link').first().click();

  await page.getByTestId('campaign-unschedule').click();
  // A draft again, opened where one checks it, and written again a step back.
  await expect(page.getByTestId('campaign-step-title')).toHaveText('Xem lại');
  await page.getByTestId('campaign-back').click();
  await expect(page.locator('#campaign-subject')).toBeEnabled();
  await call('DELETE', `/mail/campaigns/${id}`);
});

test('changing the mail for those who have not had it, from a paused campaign', async ({ page }) => {
  const id = await makeCampaign('Sửa từ màn hình', Array.from({ length: 30 }, (_, i) => `n${i}@restui.test`).join('\n'));
  await call('POST', `/mail/campaigns/${id}/send`, {});
  await call('POST', `/mail/campaigns/${id}/pause`, {});
  await new Promise((r) => setTimeout(r, 1200));
  await page.goto(`/mail/${id}`);
  await expect(page).toHaveURL(/\/mail\/[0-9a-f-]{36}$/);
  const originalUrl = page.url();
  await page.getByRole('button', { name: /Thêm thao tác|Thao tác|⋯/ }).first().click();
  await page.getByRole('menuitem', { name: 'Sửa nội dung cho người chưa nhận' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Chuyển sang đợt mới' }).click();
  await expect(page).not.toHaveURL(originalUrl);
  await page.goto(page.url().replace(/\?.*$/, '') + '?step=3');
  await expect(page.locator('#campaign-subject')).toBeEnabled();
  expect((await campaign(id)).status).toBe('done');
});

test('a list with empty cells and a likely typo says so before anything goes', async ({ page }) => {
  const made = await call<{ id: number }>('POST', '/mail/campaigns', { data: { name: 'Nhắc ô trống', subject: 'Chào {{Họ tên}}', body: '<p>x</p>', format: 'html' } });
  await page.goto(`/mail/${made.data.id}`);
  await page.getByLabel('Danh sách người nhận').fill('Họ tên\tEmail\nAn\ta@gmail.con\n\tb@e2e.test');
  await page.getByRole('button', { name: 'Nạp danh sách' }).click();
  await expect(page.getByTestId('typo-rows')).toContainText('a@gmail.com');
  await page.getByTestId('campaign-next').click();
  await page.getByTestId('campaign-next').click();
  await expect(page.getByTestId('campaign-checks')).toContainText('1 người trống cột {{Họ tên}}');
  await page.getByTestId('campaign-next').click();
  await expect(page.getByTestId('campaign-send')).toBeEnabled();
  await call('DELETE', `/mail/campaigns/${made.data.id}`);
});

test('the Mẫu step names the campaign and starts it again from another template, after asking (Plan CE C)', async ({ page }) => {
  const made = await call<{ id: number }>('POST', '/mail/campaigns', { data: { name: 'Đổi mẫu', subject: 'Cũ', body: '<p>Đã viết</p>', format: 'html' } });
  await page.goto(`/mail/${made.data.id}?step=1`);
  await expect(page.getByTestId('campaign-step-title')).toHaveText('Mẫu và tên đợt gửi');
  await page.getByLabel('Tên đợt gửi').fill('Đổi mẫu, tên mới');
  await expect(page.getByTestId('save-state')).toHaveText('Đã lưu');

  const card = page.getByRole('radiogroup', { name: 'Mẫu mail' }).getByRole('radio').first();
  const templateName = (await card.locator('span.truncate').first().innerText()).trim();
  await card.click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Đổi mẫu' }).click();
  await expect(page.getByText(`Đã chuyển sang mẫu "${templateName}"`)).toBeVisible();
  const now = (await call<{ subject: string; templateName: string | null; name: string }>('GET', `/mail/campaigns/${made.data.id}`)).data;
  expect(now.subject).not.toBe('Cũ');
  expect(now.templateName).toBe(templateName);
  expect(now.name).toBe('Đổi mẫu, tên mới');
  await call('DELETE', `/mail/campaigns/${made.data.id}`);
});
