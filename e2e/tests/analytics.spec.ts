import { expect, test } from '@playwright/test';
import { BASE, call, person, signIn, sql } from '../support/harness';

// Plan U: the Ban leading an event, the periods, a key and the tables read with it.

test.beforeEach(async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
});

test('an event records its leading Ban and its end', async ({ page }) => {
  const team = await call<{ id: number }>('POST', '/teams', { data: { name: 'Ban U E2E', description: '' } });
  expect(team.ok).toBe(true);
  await page.goto('/events');
  await page.getByRole('button', { name: /Tạo sự kiện/ }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Tạo sự kiện' });
  await dialog.getByLabel('Tên sự kiện').fill('Họp Plan U');
  await dialog.getByLabel('Kết thúc (không bắt buộc)').fill('2030-01-01T21:00');
  await dialog.getByLabel('Bắt đầu (giờ VN)').fill('2030-01-01T19:00');
  await dialog.getByLabel('Ban chủ trì').selectOption({ label: 'Ban U E2E' });
  await dialog.getByRole('button', { name: 'Tạo', exact: true }).click();
  await expect(dialog).toBeHidden();
  const row = sql<{ team_id: number; ends_at: string }>("SELECT team_id, ends_at FROM events WHERE title = 'Họp Plan U'")[0]!;
  expect(row.team_id).toBe(team.data.id);
  expect(row.ends_at).toBe('2030-01-01T21:00');
});

test('Cài đặt, Dữ liệu phân tích: a period, a key shown once, the tables read with it', async ({ page, request }) => {
  await page.goto('/portal?settings=analytics');
  const panel = page.getByTestId('settings-analytics');

  await panel.getByRole('button', { name: 'Thêm kỳ' }).click();
  await panel.getByLabel('Tên kỳ').fill('Học kỳ E2E');
  await panel.getByLabel('Từ ngày').fill('2026-09-01');
  await panel.getByLabel('Đến ngày').fill('2026-12-31');
  await panel.getByTestId('period-form').getByRole('button', { name: 'Thêm kỳ' }).click();
  await expect(panel.getByTestId('period-row').filter({ hasText: 'Học kỳ E2E' })).toContainText('01/09/2026 đến 31/12/2026');

  await panel.getByLabel('Tạo khoá').fill('Power BI E2E');
  await panel.getByRole('button', { name: 'Tạo khoá' }).click();
  const shown = panel.getByTestId('export-key-secret');
  await expect(shown).toContainText('chỉ hiện một lần');
  const secret = (await shown.locator('code').textContent())!.trim();
  expect(secret).toMatch(/^hbx_[0-9a-f]{64}$/);
  await shown.getByRole('button', { name: 'Đã chép, ẩn khoá' }).click();
  await expect(shown).toBeHidden();

  await panel.getByRole('button', { name: 'Dựng lại ngay' }).click();
  await expect(panel.getByTestId('export-built')).toContainText('Dựng lúc');

  const ok = await request.get(`${BASE}/api/export/dim_period.csv?key=${secret}`);
  expect(ok.status()).toBe(200);
  expect(await ok.text()).toContain('Học kỳ E2E');
  expect((await request.get(`${BASE}/api/export/dim_period.csv`)).status()).toBe(401);

  // Revoked, it reads nothing.
  const row = panel.getByTestId('export-key-row').filter({ hasText: 'Power BI E2E' });
  await row.getByRole('button', { name: /Thao tác với khoá/ }).click();
  await page.getByRole('menuitem', { name: 'Thu hồi khoá' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Thu hồi' }).click();
  await expect(row).toContainText('Đã thu hồi');
  expect((await request.get(`${BASE}/api/export/dim_period.csv?key=${secret}`)).status()).toBe(401);
});

for (const width of [390, 1280]) {
  test(`fund date range changes the figures and survives reload at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const participant = await person(`stats-range-${width}@e2e.test`, 'Thành viên lọc thống kê');
    const made = await call<{ billId: number }>('POST', '/bills', {
      data: { kind: 'split', description: `Thống kê theo ngày e2e ${width}`, totalAmount: 246_800, date: '2037-05-12', paidByMemberId: '1', selectedMembers: ['1', participant.id], splitType: 1, sendEmail: false, customAmounts: {} },
    });
    expect(made.ok, made.error).toBe(true);
    const id = made.data.billId;
    try {
      sql(`UPDATE splits SET amount = 123400, paid_status = 'PAID', paid_date = '2037-05-12'
        WHERE bill_id = ${id} AND member_id = ${Number(participant.id)}`);
      await page.goto('/dashboard?tab=fund&range=2037-05-01..2037-05-01');
      const collected = page.getByText('Đã thu trong kỳ', { exact: true }).locator('..');
      await expect(collected).toContainText('0 đ');
      await page.getByRole('button', { name: 'Tuỳ chọn' }).click();
      await page.getByLabel('Từ ngày').fill('2037-05-12');
      await page.getByLabel('Đến ngày').fill('2037-05-12');
      await page.getByRole('button', { name: 'Áp dụng' }).click();
      await expect(page).toHaveURL(/range=2037-05-12\.\.2037-05-12/);
      await expect(collected).toContainText('123.400');
      await page.getByLabel('Nhóm theo').selectOption('day');
      await expect(page).toHaveURL(/group=day/);
      await page.reload();
      await expect(page.getByLabel('Nhóm theo')).toHaveValue('day');
      await expect(collected).toContainText('123.400');

      await page.getByRole('tab', { name: 'Thành viên' }).click();
      await expect(page.getByRole('heading', { name: 'Tỉ lệ có mặt theo ngày' })).toBeVisible();
      await page.getByLabel('Nhóm theo').selectOption('week');
      await expect(page.getByRole('heading', { name: 'Tỉ lệ có mặt theo tuần' })).toBeVisible();
    } finally {
      sql(`UPDATE splits SET paid_date = NULL, paid_status = 'UNPAID' WHERE bill_id = ${id} AND member_id = ${Number(participant.id)}`);
    }
  });
}
