import { expect, test } from '@playwright/test';
import { signIn, sql, until } from '../support/harness';

// Gửi kèm email is one send (28/11/2026): one press, one bar, no rounds of 15 to sit through; the window says it can
// be closed, its only button is Đóng, and every member gets the mail whether it stays open or not.

test('an announcement with its email goes out in one send, and closing the window stops nothing', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/notifications?tab=sent');
  await expect(page.getByText('Gửi kèm email thông báo')).toBeVisible();
  await expect(page.getByText('Gửi theo lượt 15 mail')).toHaveCount(0);

  await page.locator('#ann-title').fill('Thông báo một lần gửi');
  await page.getByText('Gửi kèm email', { exact: true }).click();
  await page.getByRole('button', { name: /^Gửi thông báo cho/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Gửi kèm email' }).click();

  const dialog = page.getByTestId('email-progress');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Dừng lại' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Đóng' }).click();
  await expect(dialog).toBeHidden();

  // Closed at once: what was not sent yet still goes (the first run, then the minute job).
  const id = sql<{ id: number }>("SELECT id FROM announcements WHERE title = 'Thông báo một lần gửi'")[0]!.id;
  await until('mọi email đã đi', async () => sql<{ n: number }>(
    `SELECT COUNT(*) AS n FROM mail_outbox o JOIN notifications n ON n.id = o.ref_id WHERE o.kind = 'notification' AND n.announcement_id = ${id} AND o.status = 'pending'`,
  )[0]!.n === 0, 90_000);
});
