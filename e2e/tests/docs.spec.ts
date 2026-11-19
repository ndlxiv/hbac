import { expect, test } from '@playwright/test';
import { signIn } from '../support/harness';

// Writing a document (Plan CB): the preview beside what is written, nothing lost by leaving, saving always in reach.

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test('a document is written with its preview beside it, and read with its outline', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/docs/new');
  await page.locator('#doc-title').fill('Quy trình thử e2e');
  await page.locator('#doc-body').fill('## Bước một\n\nGửi đơn.\n\n## Bước hai\n\n| Việc | Ai |\n| --- | --- |\n| Lấy chìa | Trưởng ban |');
  // Live, without pressing anything.
  await expect(page.getByTestId('doc-preview').getByRole('heading', { name: 'Bước hai' })).toBeVisible();
  await expect(page.getByTestId('doc-editor-bar')).toContainText('Có thay đổi chưa lưu');
  await page.getByTestId('doc-editor-bar').getByRole('button', { name: 'Tạo tài liệu' }).click();

  await expect(page.getByTestId('doc-page')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Bước hai' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Mục lục' }).first()).toContainText('Bước một');
});

test('leaving with changes not saved asks first; saving does not', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/docs/new');
  await page.locator('#doc-title').fill('Tài liệu sẽ sửa');
  await page.locator('#doc-body').fill('## Một\n\nNội dung.');
  await page.getByRole('button', { name: 'Tạo tài liệu' }).click();
  await expect(page.getByTestId('doc-page')).toBeVisible();

  await page.getByRole('link', { name: 'Sửa' }).click();
  await expect(page.getByTestId('doc-editor-bar')).toContainText('Chưa thay đổi gì');
  await expect(page.getByTestId('doc-editor-bar').getByRole('button', { name: 'Lưu' })).toBeDisabled();
  await page.locator('#doc-body').fill('## Một\n\nNội dung đã sửa.');
  await expect(page.getByTestId('doc-editor-bar')).toContainText('Có thay đổi chưa lưu');

  // Another screen from the menu: asked, and staying keeps what was typed.
  await page.getByRole('link', { name: 'Thông báo' }).first().click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('chưa được lưu');
  await ask.getByRole('button', { name: 'Huỷ' }).click();
  await expect(page.locator('#doc-body')).toHaveValue('## Một\n\nNội dung đã sửa.');

  await page.getByTestId('doc-editor-bar').getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByTestId('doc-page')).toContainText('Nội dung đã sửa.');
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
});

test('deleting is in the ⋯ menu, never beside saving', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/docs/new');
  await page.locator('#doc-title').fill('Tài liệu sẽ xoá');
  await page.getByRole('button', { name: 'Tạo tài liệu' }).click();
  await page.getByRole('link', { name: 'Sửa' }).click();
  await expect(page.getByTestId('doc-editor-bar').getByRole('button', { name: /Xoá/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Thao tác với tài liệu' }).click();
  await page.getByRole('menuitem', { name: 'Xoá tài liệu' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Xoá' }).click();
  await expect(page).toHaveURL(/\/docs$/);
  await expect(page.getByText('Tài liệu sẽ xoá')).toHaveCount(0);
});

test('a phone writes and looks one at a time', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/docs/new');
  await page.locator('#doc-body').fill('## Trên điện thoại');
  await expect(page.getByTestId('doc-preview')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Xem trước' }).click();
  await expect(page.getByTestId('doc-preview').getByRole('heading', { name: 'Trên điện thoại' })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBe(0);
});

test("the document editor has the article editor's tools: bold, headings, Ctrl+B, and Ctrl+Z undoes them", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/docs/new');
  const body = page.locator('#doc-body');
  await body.click();
  await page.getByRole('toolbar', { name: 'Định dạng' }).getByRole('button', { name: 'Tiêu đề mục' }).click();
  await page.keyboard.type('Bước một');
  await expect(body).toHaveValue('## Bước một');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Control+b');
  await expect(body).toHaveValue('## Bước một\n**chữ đậm**');
  await expect(page.getByTestId('doc-preview').locator('strong')).toHaveText('chữ đậm');
  await page.keyboard.press('Control+z');
  await expect(body).toHaveValue('## Bước một\n');
});
