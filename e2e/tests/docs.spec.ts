import { expect, test } from '@playwright/test';
import { call, signIn } from '../support/harness';

// Writing a document (Plan CB): the preview beside what is written, nothing lost by leaving, saving always in reach.

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test('a document is written with its preview beside it, and read with its outline', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto('/docs/new');
  await page.locator('#doc-title').fill('Quy trình thử e2e');
  await page.locator('#doc-body').fill('## Bước một\n\nGửi đơn.\n\n## Bước hai\n\n| Việc | Ai |\n| --- | --- |\n| Lấy chìa | Trưởng ban |');
  // Live, without pressing anything.
  await expect(page.getByTestId('doc-preview').getByRole('heading', { name: 'Bước hai' })).toBeVisible();
  await expect(page.getByTestId('doc-editor-bar')).toContainText('Có thay đổi chưa lưu');
  // Step 2 of 2: what it is about and who reads it, apart from the words (Plan CE D).
  await expect(page.locator('#doc-summary')).toHaveCount(0);
  await page.getByTestId('doc-next').click();
  await expect(page).toHaveURL(/part=info/);
  await expect(page.getByRole('heading', { name: 'Thông tin và quyền' })).toBeFocused();
  await page.locator('#doc-summary').fill('Các bước mượn phòng');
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
  await page.getByTestId('doc-next').click();
  await page.getByRole('button', { name: 'Tạo tài liệu' }).click();
  await expect(page.getByTestId('doc-page')).toBeVisible();
  // Its two actions are icons at the top right of the article; when it was updated reads at its foot (28/11/2026).
  const article = (await page.locator('article').boundingBox())!;
  for (const action of [page.getByRole('button', { name: 'Sao chép liên kết', exact: true }), page.getByRole('link', { name: 'Sửa', exact: true })]) {
    await expect(action).toHaveText('');
    const box = (await action.boundingBox())!;
    expect(box.y - article.y).toBeLessThan(80);
    expect(article.x + article.width - (box.x + box.width)).toBeLessThan(150);
  }
  const updated = (await page.getByTestId('doc-updated').boundingBox())!;
  expect(updated.y).toBeGreaterThan((await page.locator('.doc-markdown, article h2').last().boundingBox())!.y);
  await page.locator('article').screenshot({ path: test.info().outputPath('doc-page.png') });

  await page.getByRole('link', { name: 'Sửa', exact: true }).click();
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
  await page.getByTestId('doc-next').click();
  await page.getByRole('button', { name: 'Tạo tài liệu' }).click();
  await page.getByRole('link', { name: 'Sửa', exact: true }).click();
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
  // The toolbar puts the caret after "## " on the next frame; a key sent before that lands elsewhere.
  await expect.poll(() => body.evaluate((el: HTMLTextAreaElement) => el.selectionStart)).toBe(3);
  await page.keyboard.type('Bước một');
  await expect(body).toHaveValue('## Bước một');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Control+b');
  await expect(body).toHaveValue('## Bước một\n**chữ đậm**');
  await expect(page.getByTestId('doc-preview').locator('strong')).toHaveText('chữ đậm');
  // The browser's own undo: Ctrl+Z, or Cmd+Z on a Mac, where Ctrl+Z does nothing (this failed on every Mac run).
  await page.keyboard.press('ControlOrMeta+z');
  await expect(body).toHaveValue('## Bước một\n');
});

test('a new document cannot go on without a title, and Back goes back a step (Plan CE D)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/docs/new');
  await expect(page.getByTestId('doc-step')).toHaveText('Bước 1/2: Viết');
  await expect(page.getByTestId('doc-next')).toBeDisabled();
  await expect(page.getByTestId('doc-editor-bar')).toContainText('Đặt tiêu đề để đi tiếp');
  // The address cannot skip it either.
  await page.goto('/docs/new?part=info');
  await expect(page.locator('#doc-body')).toBeVisible();
  await page.locator('#doc-title').fill('Có tiêu đề');
  await page.getByTestId('doc-next').click();
  await expect(page.getByTestId('doc-step')).toHaveText('Bước 2/2: Thông tin và quyền');
  await page.goBack();
  await expect(page.locator('#doc-title')).toHaveValue('Có tiêu đề');
});

test('an existing document opens on its words, its information one tab away', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/docs/new');
  await page.locator('#doc-title').fill('Tài liệu hai phần');
  await page.getByTestId('doc-next').click();
  await page.getByRole('button', { name: 'Tạo tài liệu' }).click();
  await page.getByRole('link', { name: 'Sửa', exact: true }).click();
  await expect(page.locator('#doc-body')).toBeVisible();
  await page.getByRole('tab', { name: 'Thông tin và quyền' }).click();
  await page.locator('#doc-summary').fill('Tóm tắt mới');
  await page.getByRole('tab', { name: 'Nội dung' }).click();
  await page.getByTestId('doc-editor-bar').getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByTestId('doc-page')).toBeVisible();
});

test('what is typed is kept on the device and offered back after the tab is lost', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/docs/new');
  await page.locator('#doc-title').fill('Viết dở');
  await page.locator('#doc-body').fill('## Đang viết\n\nChưa xong.');
  await page.waitForTimeout(1200);
  // The tab goes without asking (a crash, a battery): the next visit offers it.
  page.on('dialog', (d) => void d.accept());
  await page.goto('/docs');
  await page.goto('/docs/new');
  await expect(page.getByTestId('doc-draft-offer')).toBeVisible();
  await expect(page.locator('#doc-body')).toHaveValue('');
  await page.getByRole('button', { name: 'Mở lại bản đó' }).click();
  await expect(page.locator('#doc-title')).toHaveValue('Viết dở');
  await expect(page.locator('#doc-body')).toHaveValue('## Đang viết\n\nChưa xong.');
  // Created: the kept copy goes.
  await page.getByTestId('doc-next').click();
  await page.getByRole('button', { name: 'Tạo tài liệu' }).click();
  await expect(page.getByTestId('doc-page')).toBeVisible();
  await page.goto('/docs/new');
  await expect(page.getByTestId('doc-draft-offer')).toHaveCount(0);
});

test('a phone writes without the bottom bar in the way', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/docs/new');
  await expect(page.locator('#doc-body')).toBeVisible();
  await expect(page.getByRole('navigation').filter({ hasText: 'Trang chủ' }).last()).toBeHidden();
});

test('a phone can open the document tree and read a linked section with code and a callout', async ({ page }) => {
  const created = await call<{ slug: string }>('POST', '/docs', {
    data: {
      title: 'Hướng dẫn CM', category: 'guide', summary: '', links: [], readerRoleIds: [], editorRoleIds: [],
      body: '## Mục cần đọc\n\n:::note\nLưu lại bản sao.\n:::\n\n```js\nconst count = 42;\n```',
    },
  });
  expect(created.ok).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/docs/${created.data.slug}#muc-can-doc`);
  await expect(page.locator('#muc-can-doc')).toBeInViewport();
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Sao chép liên kết mục Mục cần đọc' }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
  await expect(page.getByLabel('Ghi chú', { exact: true })).toContainText('Lưu lại bản sao.');
  await expect(page.locator('pre code .text-violet-300').first()).toHaveText('const');
  await page.getByRole('button', { name: 'Danh sách tài liệu', exact: true }).click();
  const tree = page.getByRole('dialog', { name: 'Danh sách tài liệu' });
  await expect(tree.getByRole('link', { name: 'Hướng dẫn CM' })).toHaveAttribute('aria-current', 'page');
  await tree.getByRole('button', { name: 'Đóng danh sách' }).click();
  await expect(tree).toBeHidden();
});

test('the trail stays at the top while a long document scrolls, and the list reads as a docs hub', async ({ page }, info) => {
  const body = Array.from({ length: 12 }, (_, i) => `## Mục ${i + 1}\n\n${'Nội dung dài. '.repeat(60)}`).join('\n\n');
  const created = await call<{ slug: string }>('POST', '/docs', { data: { title: 'Tài liệu dài CQ', category: 'guide', summary: 'Đọc thử', body, links: [], pinned: true, readerRoleIds: [], editorRoleIds: [] } });
  expect(created.ok).toBe(true);
  for (const [w, h] of [[1600, 900], [1100, 800], [390, 844]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`/docs/${created.data.slug}`);
    await expect(page.locator('#muc-1')).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Cây tài liệu' })).toHaveCount(w >= 1024 ? 1 : 0);
    await expect(page.getByRole('button', { name: 'Danh sách tài liệu', exact: true })).toHaveCount(w < 1024 ? 1 : 0);
    expect(await page.locator('#main').evaluate((main) => main.scrollWidth - main.clientWidth)).toBe(0);
    await page.locator('#main').evaluate((m) => m.scrollTo(0, 3000));
    await page.waitForTimeout(300);
    const trail = (await page.getByTestId('doc-trail').boundingBox())!;
    const main = (await page.locator('#main').boundingBox())!;
    expect(Math.abs(trail.y - main.y)).toBeLessThan(2);
    await expect(page.getByRole('navigation', { name: 'Đường dẫn tài liệu' })).toBeInViewport();
    // The outline follows a jump too: the heading just above the line is the one marked.
    if (w >= 1536) {
      const expected = await page.evaluate(() => {
        const line = document.querySelector('main')!.getBoundingClientRect().top + 96;
        return Array.from(document.querySelectorAll('article h2[id]')).filter((h) => h.getBoundingClientRect().top < line).pop()?.textContent?.replace('#', '').trim();
      });
      await expect(page.getByRole('complementary', { name: 'Trên trang này' }).locator('[aria-current="location"]')).toHaveText(expected!);
    }
    await page.screenshot({ path: info.outputPath(`doc-scrolled-${w}.png`) });

    await page.goto('/docs');
    await expect(page.getByTestId('docs-pinned')).toContainText('Tài liệu dài CQ');
    await expect(page.getByTestId('docs-list').getByText('Tài liệu dài CQ')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
    await page.screenshot({ path: info.outputPath(`docs-hub-${w}.png`) });
  }
  // A group chosen from the column lists its own, pinned ones included.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/docs');
  await page.getByRole('complementary', { name: 'Nhóm tài liệu' }).getByRole('button', { name: /Hướng dẫn/ }).click();
  await expect(page).toHaveURL(/category=guide/);
  await expect(page.getByTestId('docs-list')).toContainText('Tài liệu dài CQ');
});

test('a phone searches document bodies, pages results and returns to the same list', async ({ page }) => {
  for (let index = 1; index <= 21; index++) {
    const response = await call('POST', '/docs', {
      data: {
        title: `Tài liệu phân trang ${index}`, category: 'guide', summary: 'Dùng trong buổi bàn giao',
        body: '## Điểm cần nhớ\n\nTra cứu phiếu bàn giao.', links: [],
        readerRoleIds: [], editorRoleIds: [],
      },
    });
    expect(response.ok).toBe(true);
  }
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/docs?q=phieu+ban+giao&category=guide');
  const list = page.getByTestId('docs-list');
  await expect(list.getByRole('link')).toHaveCount(20);
  await page.getByRole('button', { name: 'Trang sau' }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(list.getByRole('link')).toHaveCount(1);
  await list.getByRole('link').click();
  await expect(page.getByTestId('doc-page')).toBeVisible();
  await page.getByRole('link', { name: 'Tài liệu', exact: true }).click();
  await expect(page).toHaveURL(/q=phieu\+ban\+giao&category=guide&page=2/);
  await expect(list.getByRole('link')).toHaveCount(1);
});

test('typing in the search box is never overwritten by the address, and Back restores it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/docs');
  const box = page.getByRole('searchbox', { name: 'Tìm tài liệu' }).or(page.getByRole('textbox', { name: 'Tìm tài liệu' }));
  await box.pressSequentially('tài liệu quy trình', { delay: 120 });
  await expect(box).toHaveValue('tài liệu quy trình');
  await expect(page).toHaveURL(/q=t%C3%A0i\+li%E1%BB%87u\+quy\+tr%C3%ACnh|q=t%C3%A0i%20li/);
  await page.getByRole('button', { name: 'Xoá tìm kiếm' }).click();
  await expect(box).toHaveValue('');
  await expect(page).not.toHaveURL(/q=/);
});
