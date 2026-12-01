import { expect, test } from '@playwright/test';
import { person, signIn, signInAs, sql, until } from '../support/harness';

// Plan DN: the club's automatic jobs and mailed kinds are a section of Cài đặt, a row and a switch each, as Claude's
// Thông báo: a switch is saved as pressed, an hour or a number of days through the save bar.

const config = (key: string) => sql<{ value: string }>(`SELECT value FROM system_config WHERE key = '${key}'`)[0]?.value;
let before: Array<{ key: string; value: string }> = [];
const KEYS = ['ADMIN_REPORT_ENABLED', 'ADMIN_REPORT_TIME', 'TASK_REMINDER_TIME'];

test.beforeAll(() => {
  before = sql<{ key: string; value: string }>(`SELECT key, value FROM system_config WHERE key IN (${KEYS.map((k) => `'${k}'`).join(',')})`);
});
test.afterAll(() => {
  sql(`DELETE FROM system_config WHERE key IN (${KEYS.map((k) => `'${k}'`).join(',')})`);
  for (const r of before) sql(`INSERT INTO system_config (key, value) VALUES ('${r.key}', '${r.value.replace(/'/g, "''")}')`);
});

test('a switch saves at once, an hour waits for Lưu thay đổi', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/portal?settings=automation');
  await expect(page.getByRole('heading', { name: 'Thông báo tự động' }).first()).toBeVisible();

  const digest = page.getByTestId('job-digest');
  const on = digest.getByRole('switch', { name: 'Báo thanh toán chờ duyệt' });
  const was = (await on.getAttribute('aria-checked')) === 'true';
  await on.click();
  await expect(page.getByText(was ? 'Đã tắt báo thanh toán chờ duyệt' : 'Đã bật báo thanh toán chờ duyệt')).toBeVisible();
  await until('the switch is saved', async () => config('ADMIN_REPORT_ENABLED') === String(!was));
  await expect(page.getByText('Có thay đổi chưa lưu')).toHaveCount(0);

  // On, its hour shows under it; a new hour waits for the save bar.
  if (was) await on.click();
  await expect(on).toHaveAttribute('aria-checked', 'true');
  await digest.getByLabel('Giờ gửi').selectOption('7');
  await expect(page.getByText('Có thay đổi chưa lưu')).toBeVisible();
  expect(config('ADMIN_REPORT_TIME')).not.toBe('7');
  await page.getByTestId('jobs-save').click();
  await expect(page.getByText('Đã lưu giờ chạy')).toBeVisible();
  await until('the hour is saved', async () => config('ADMIN_REPORT_TIME') === '7');

  // Off, it folds and says so.
  await on.click();
  await expect(digest).toContainText('Đang tắt');
  await expect(digest.getByLabel('Giờ gửi')).toHaveCount(0);
});

for (const [name, width, height] of [['computer', 1280, 800], ['phone', 390, 844]] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`the section fits a ${name}, ${scheme}`, async ({ page }, info) => {
      await page.emulateMedia({ colorScheme: scheme });
      await signIn(page);
      await page.setViewportSize({ width, height });
      await page.goto('/portal?settings=automation');
      await expect(page.getByTestId('job-reminder')).toBeVisible();
      await expect(page.getByTestId('mail-kinds')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
      await page.screenshot({ path: info.outputPath(`automation-${name}-${scheme}.png`) });
    });
  }
}

test('a member without settings.manage has no such section', async ({ page }) => {
  const me = await person('khong-cau-hinh-dn@e2e.test', 'Người Không Cấu Hình');
  await signInAs(page, me);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/portal?settings=automation');
  await expect(page.getByRole('heading', { name: 'Hồ sơ' }).first()).toBeVisible();
  await expect(page.getByTestId('job-reminder')).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Thông báo tự động/ })).toHaveCount(0);
});

test('the old address of Thông báo, Tự động opens the section, and Thông báo has no such tab', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/notifications?tab=auto');
  await expect(page).toHaveURL(/settings=automation/);
  await expect(page.getByTestId('job-reminder')).toBeVisible();
  await page.goto('/notifications');
  await expect(page.getByTestId('notifications-page')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tự động', exact: true })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Tự động', exact: true })).toHaveCount(0);
});
