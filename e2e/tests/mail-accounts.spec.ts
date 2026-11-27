import { expect, test } from '@playwright/test';
import { call, makeCampaign, signIn, sql, until } from '../support/harness';

// Plan CG 3 to 5: a backup sending account in Cài đặt → Email, each account's day on the mail screen, and a
// campaign's sender, signature and closing line, seen in its preview.

test.beforeEach(async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
});

test.afterAll(() => {
  // These accounts belong to this suite.
  sql("DELETE FROM mail_accounts WHERE id > 1");
  sql("UPDATE system_config SET value = '' WHERE key LIKE '%\\_2' ESCAPE '\\'");
});

test('a backup account is saved on its own tab, with its own daily budget, and shows on the mail screen', async ({ page }) => {
  await page.goto('/portal?settings=email');
  // Plan CL 1: accounts are added from a tab of their own.
  await page.getByRole('tab', { name: '+ Thêm tài khoản' }).click();
  await expect(page.getByText('Thêm một tài khoản gửi')).toBeVisible();
  await page.getByLabel('Gmail gửi').fill('du-phong@e2e.test');
  await page.getByLabel('Tên người gửi').fill('HBAC dự phòng');
  await page.getByLabel('Hạn mức mỗi ngày').fill('300');
  // The account's own form; Thư hệ thống above it has a Lưu of its own (Plan CL 2).
  await page.getByRole('button', { name: /Lưu/ }).last().click();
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
  sql("DELETE FROM mail_accounts WHERE id = 2");
  sql("UPDATE system_config SET value = '' WHERE key LIKE '%\\_2' ESCAPE '\\'");
  const id = await makeCampaign('Gửi từ CN', 'Họ tên,Email\nAn,guitu@e2e.test', { subject: 'Chào', body: '<p>Nội dung</p>' });
  const saved = await call('PATCH', `/mail/campaigns/${id}`, { data: { name: 'Gửi từ CN', subject: 'Chào', body: '<p>Nội dung</p>', format: 'html', sender: { account: 2, fromName: '', replyTo: '', signature: '', reasonEnabled: true, reasonLine: '' } } });
  expect(saved.ok, saved.error).toBe(true);

  await page.goto(`/mail/${id}?step=3`);
  const pick = page.getByTestId('sender-account');
  await expect(pick.locator('option:checked')).toHaveText('Tài khoản số 2: chưa cài');
  await expect(pick.locator('option', { hasText: /^Tài khoản chính: .+ \(còn \d+ lượt\)$/ })).toHaveCount(1);
  await expect(page.getByTestId('sender-account-problem')).toHaveText('Tài khoản số 2 chưa được cài. Cài ở Cài đặt → Email, hoặc chọn Tự động.');

  await pick.selectOption('');
  await expect(page.getByTestId('sender-account-problem')).toHaveCount(0);
  await until('lưu Tự động', async () => (await call<{ sender: { account: number | null } }>('GET', `/mail/campaigns/${id}`)).data.sender.account === null);
});

// Plan CL 1: a third account, and the order the club sends in.
test('a third account is added, made the main one, and taken away again', async ({ page }) => {
  const save = (n: number, address: string) =>
    call('PATCH', '/settings/mail', { settings: { account: n, provider: 'smtp', fromAddress: address, fromName: `HBAC ${n}`, smtpHost: 'smtp.gmail.com', smtpPort: 465, smtpUser: address, dailyBudget: 200 } });
  expect((await save(2, 'hai@e2e.test')).ok).toBe(true);
  expect((await save(3, 'ba@e2e.test')).ok).toBe(true);
  await page.goto('/portal?settings=email');
  const tabs = page.getByRole('tablist', { name: 'Tài khoản gửi' });
  const names = async () => tabs.getByRole('tab').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? (e as HTMLElement).innerText.trim()));
  await expect.poll(names).toEqual(['Tài khoản chính', 'Tài khoản dự phòng 1', 'Tài khoản dự phòng 2', '+ Thêm tài khoản']);
  await tabs.getByRole('tab', { name: 'Tài khoản dự phòng 2' }).dragTo(tabs.getByRole('tab', { name: 'Tài khoản dự phòng 1' }));
  await expect.poll(() => sql<{ value: string }>("SELECT value FROM system_config WHERE key = 'MAIL_ACCOUNTS'")[0]?.value).toBe('1,3,2');
  await tabs.getByRole('tab', { name: 'Tài khoản dự phòng 1' }).click();
  await expect(page.getByText('Đã đổi thứ tự gửi')).toBeVisible();
  await page.getByRole('button', { name: 'Dùng làm tài khoản chính' }).click();
  await expect(page.getByText('ba@e2e.test giờ là tài khoản chính')).toBeVisible();
  expect(sql<{ value: string }>("SELECT value FROM system_config WHERE key = 'MAIL_ACCOUNTS'")[0]!.value).toBe('3,1,2');
  await page.getByRole('button', { name: 'Bỏ tài khoản này' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Bỏ' }).click();
  await expect(page.getByText('Đã bỏ tài khoản chính')).toBeVisible();
  await expect.poll(names).toEqual(['Tài khoản chính', 'Tài khoản dự phòng', '+ Thêm tài khoản']);
  sql("DELETE FROM system_config WHERE key = 'MAIL_ACCOUNTS'");
});


// Plan CL 2: the system's own mail has a sender of its own, chosen in Cài đặt → Email.
test('Thư hệ thống: an account and a name are chosen and saved', async ({ page }) => {
  await page.goto('/portal?settings=email');
  await page.getByTestId('system-account').selectOption({ index: 1 });
  await page.getByLabel('Tên hiển thị', { exact: true }).first().fill('HBAC Hub');
  await page.getByRole('button', { name: 'Lưu thay đổi' }).first().click();
  await expect(page.getByText('Đã lưu người gửi thư hệ thống')).toBeVisible();
  expect(sql<{ key: string; value: string }>("SELECT key, value FROM system_config WHERE key IN ('MAIL_SYSTEM_ACCOUNT', 'MAIL_SYSTEM_FROM_NAME') ORDER BY key")).toEqual([
    { key: 'MAIL_SYSTEM_ACCOUNT', value: '1' },
    { key: 'MAIL_SYSTEM_FROM_NAME', value: 'HBAC Hub' },
  ]);
  sql("DELETE FROM system_config WHERE key IN ('MAIL_SYSTEM_ACCOUNT', 'MAIL_SYSTEM_FROM_NAME')");
});

test('a queue sends through account three when the first two have no daily budget left', async () => {
  const setup = (account: number) => call('PATCH', '/settings/mail', {
    settings: {
      account, provider: 'smtp', fromAddress: `budget-${account}@e2e.test`, fromName: 'HBAC',
      smtpHost: 'smtp.gmail.com', smtpPort: 465, smtpUser: `budget-${account}@e2e.test`, dailyBudget: 200,
    },
  });
  for (const account of [2, 3]) expect((await setup(account)).ok).toBe(true);
  const accounts = (await call<{ accounts: Array<{ account: number; budget: number }> }>('GET', '/mail/budget')).data.accounts;
  const first = accounts.find((account) => account.account === 1)!;
  const recent = '2999-01-01 00:00:00';
  try {
    sql(`INSERT INTO mail_account_hours (hour, account, n) VALUES ('${recent}', 1, ${first.budget}), ('${recent}', 2, 200)`);
    const id = await makeCampaign('Hạn mức chuyển tài khoản', 'Email\ntai-khoan-ba@e2e.test');
    const sent = await call('POST', `/mail/campaigns/${id}/send`, {});
    expect(sent.ok, sent.error).toBe(true);
    await until('đã gửi từ tài khoản ba', async () =>
      sql(`SELECT 1 FROM mail_recipients WHERE campaign_id = ${id} AND status = 'sent' AND account = 3`).length === 1);
    expect(sql<{ account: number }>(`SELECT account FROM mail_recipients WHERE campaign_id = ${id}`)).toEqual([{ account: 3 }]);
  } finally {
    sql(`DELETE FROM mail_account_hours WHERE hour = '${recent}'`);
    await call('DELETE', '/settings/mail/accounts/3');
  }
});

test('an account can be switched off without removing its settings or spending its budget', async ({ page }) => {
  const address = 'tam-tat@e2e.test';
  const saved = await call('PATCH', '/settings/mail', {
    settings: { account: 2, provider: 'smtp', fromAddress: address, fromName: 'HBAC phụ',
      smtpHost: 'smtp.gmail.com', smtpPort: 465, smtpUser: address, dailyBudget: 200 },
  });
  expect(saved.ok, saved.error).toBe(true);
  const read = async () => (await call<{ enabled: boolean; fromAddress: string; dailyBudget: number }>('GET', '/settings/mail', undefined, [2])).data;
  const budget = async () => (await call<{ budget: number }>('GET', '/mail/budget')).data.budget;
  const before = await budget();
  await page.goto('/portal?settings=email');
  await page.getByRole('tab', { name: 'Tài khoản dự phòng', exact: true }).click();
  const enabled = page.getByRole('checkbox', { name: 'Cho phép gửi' });
  await enabled.uncheck();
  await page.getByRole('button', { name: 'Lưu thay đổi' }).last().click();
  await expect(page.getByText('Tài khoản đang tắt', { exact: true })).toBeVisible();
  expect(await read()).toMatchObject({ enabled: false, fromAddress: address, dailyBudget: 200 });
  expect(await budget()).toBe(before - 200);
  await expect(page.getByRole('button', { name: 'Gửi thử cho tôi' })).toBeDisabled();
  await page.reload();
  await page.getByRole('tab', { name: 'Tài khoản dự phòng', exact: true }).click();
  await expect(enabled).not.toBeChecked();
  await enabled.check();
  await page.getByRole('button', { name: 'Lưu thay đổi' }).last().click();
  await expect.poll(async () => (await read()).enabled).toBe(true);
  expect(await budget()).toBe(before);
});

test('account IDs beyond the legacy six can send and accrue hourly usage', async () => {
  const id = 7;
  const address = 'tai-khoan-bay@e2e.test';
  try {
    const saved = await call('PATCH', '/settings/mail', {
      settings: { account: id, provider: 'smtp', fromAddress: address, fromName: 'HBAC phụ',
        smtpHost: 'smtp.gmail.com', smtpPort: 465, smtpUser: address, dailyBudget: 200 },
    });
    expect(saved.ok, saved.error).toBe(true);
    const budget = async () => (await call<{ accounts: Array<{ account: number; sent24h: number; left: number }> }>('GET', '/mail/budget')).data.accounts.find((account) => account.account === id);
    expect(await budget()).toMatchObject({ sent24h: 0, left: 200 });
    const sent = await call<{ ok: boolean; error?: string }>('POST', '/settings/mail/test', { account: id });
    expect(sent.ok, sent.error).toBe(true);
    expect(sent.data.ok, sent.data.error).toBe(true);
    expect(await budget()).toMatchObject({ sent24h: 1, left: 199 });
  } finally {
    await call('DELETE', '/settings/mail/accounts/7');
    sql('DELETE FROM mail_account_hours WHERE account = 7');
  }
});
