import { expect, test, type Locator, type Page } from '@playwright/test';
import { call, signIn, sql } from '../support/harness';

// Each dialog a size that fits what it shows (Plan CW, 28/11/2026), the same kind the same size. Only a long form and
// a two-column workspace take a phone's whole screen; a question, a short form and a list are as tall as they need.

test.beforeAll(async () => {
  if (sql("SELECT 1 FROM teams WHERE name = 'Ban cỡ dialog'").length === 0) await call('POST', '/teams', { data: { name: 'Ban cỡ dialog' } });
});

async function box(dialog: Locator) {
  await expect(dialog).toBeVisible();
  await dialog.page().waitForTimeout(300); // the opening animation
  return (await dialog.boundingBox())!;
}

async function openTeamMenu(page: Page, item: string) {
  await page.goto('/portal?settings=teams');
  await page.getByRole('button', { name: 'Thao tác với ban Ban cỡ dialog' }).click();
  await pick(page, item);
}

/** A ⋯ menu's choice: a menu item on a computer, a button in the bottom sheet on a phone (Plan BY). */
async function pick(page: Page, item: string) {
  await page.getByRole('menuitem', { name: item, exact: true }).or(page.getByRole('dialog').getByRole('button', { name: item, exact: true })).first().click();
}

for (const [label, width, height] of [['computer', 1440, 900], ['phone', 390, 844]] as const) {
  test(`dialogs take the size of what they show, ${label}`, async ({ page }) => {
    await signIn(page);
    await page.setViewportSize({ width, height });
    const phone = width < 640;
    const measured: Record<string, { w: number; h: number }> = {};

    // short: a form of a few fields (Thêm ngân hàng).
    await page.goto('/portal?settings=banks');
    await page.getByRole('button', { name: 'Thêm ngân hàng' }).first().click();
    let b = await box(page.getByRole('dialog', { name: 'Thêm ngân hàng' }));
    measured.short = { w: b.width, h: b.height };
    await page.keyboard.press('Escape');

    // list: Thêm người vào ban.
    await openTeamMenu(page, 'Thêm người vào ban');
    b = await box(page.getByRole('dialog', { name: 'Thêm người vào ban Ban cỡ dialog' }));
    measured.list = { w: b.width, h: b.height };
    await page.keyboard.press('Escape');

    // confirm: Lưu trữ ban asks first.
    await openTeamMenu(page, 'Lưu trữ');
    b = await box(page.getByRole('alertdialog'));
    measured.confirm = { w: b.width, h: b.height };
    await page.getByRole('alertdialog').getByRole('button', { name: 'Huỷ' }).click();

    // form: Tạo vai trò, a long list of permissions.
    await page.goto('/portal?settings=roles');
    await page.getByRole('button', { name: 'Tạo vai trò' }).first().click();
    b = await box(page.getByRole('dialog', { name: 'Tạo vai trò' }));
    measured.form = { w: b.width, h: b.height };
    await page.keyboard.press('Escape');

    // work: Thư viện ảnh.
    await page.goto('/posts');
    if (phone) {
      await page.getByRole('button', { name: 'Thao tác khác với bài viết' }).click();
      await pick(page, 'Thư viện ảnh');
    } else await page.getByRole('button', { name: 'Thư viện ảnh' }).click();
    b = await box(page.getByRole('dialog', { name: 'Thư viện ảnh' }));
    measured.work = { w: b.width, h: b.height };

    const info = JSON.stringify(measured);
    if (!phone) {
      expect(measured.confirm!.w, info).toBeLessThanOrEqual(448);
      expect(measured.short!.w, info).toBeLessThanOrEqual(448);
      expect(measured.list!.w, info).toBeLessThanOrEqual(512);
      expect(measured.list!.w, info).toBeGreaterThan(448);
      expect(measured.form!.w, info).toBeLessThanOrEqual(640);
      expect(measured.form!.w, info).toBeGreaterThan(512);
      expect(measured.work!.w, info).toBeGreaterThan(900);
    } else {
      // Never the whole screen for a question, a short form or a list; always for a long form and a workspace.
      for (const k of ['confirm', 'short', 'list'] as const) expect(measured[k]!.h, `${k} ${info}`).toBeLessThan(height * 0.92);
      for (const k of ['form', 'work'] as const) expect(measured[k]!.h, `${k} ${info}`).toBeGreaterThanOrEqual(height - 2);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
