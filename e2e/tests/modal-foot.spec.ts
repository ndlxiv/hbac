import { expect, test, type Locator } from '@playwright/test';
import { signIn } from '../support/harness';

// A dialog's Huỷ and Lưu stand clear of its bottom edge (28/11/2026: `pb-safe` took the foot's padding away on a
// computer, so the buttons touched the rounded corner), and a form of two or three fields is not a whole screen.

/** The gap between the foot's last button and the dialog's bottom edge, in px. */
async function footGap(dialog: Locator): Promise<number> {
  return dialog.evaluate((d) => {
    // The foot's buttons: a button in the scrolling body (a long form's own) may sit below the fold on purpose.
    const inBody = (b: Element) => {
      for (let e = b.parentElement; e && e !== d; e = e.parentElement) if (/(auto|scroll)/.test(getComputedStyle(e).overflowY)) return true;
      return false;
    };
    const buttons = Array.from(d.querySelectorAll('button')).filter((b) => (b as HTMLElement).offsetParent && !inBody(b));
    const last = buttons.reduce((a, b) => (b.getBoundingClientRect().bottom > a.getBoundingClientRect().bottom ? b : a));
    return d.getBoundingClientRect().bottom - last.getBoundingClientRect().bottom;
  });
}

for (const [label, width, height] of [['computer', 1280, 800], ['phone', 390, 844]] as const) {
  test(`dialog feet keep their padding and short forms stay short, ${label}`, async ({ page }, info) => {
    await signIn(page);
    await page.setViewportSize({ width, height });

    const open = async (section: string, button: string, name: string | RegExp) => {
      await page.goto(`/portal?settings=${section}`);
      await page.getByRole('button', { name: button }).first().click();
      const dialog = page.getByRole('dialog', { name });
      await expect(dialog).toBeVisible();
      await page.waitForTimeout(250); // the opening animation
      return dialog;
    };

    for (const [section, button, name, short] of [
      ['roles', 'Tạo vai trò', 'Tạo vai trò', false],
      ['banks', 'Thêm ngân hàng', 'Thêm ngân hàng', true],
      ['teams', 'Tạo ban', 'Tạo ban', true],
    ] as const) {
      const dialog = await open(section, button, name);
      await dialog.screenshot({ path: info.outputPath(`${section}.png`) });
      expect(await footGap(dialog), section).toBeGreaterThanOrEqual(12);
      // Centred on a computer (a dialog inside a space-y-* list took its margin-top and sat near the top, 28/11/2026);
      // on a phone a short form is a sheet standing on the screen's foot.
      const at = (await dialog.boundingBox())!;
      if (width >= 640) expect(Math.abs(at.y + at.height / 2 - height / 2), `${section} centred`).toBeLessThanOrEqual(2);
      else if (short) expect(Math.abs(at.y + at.height - height), `${section} at the foot`).toBeLessThanOrEqual(2);
      if (short) {
        const box = (await dialog.boundingBox())!;
        expect(box.height, section).toBeLessThan(height * 0.7);
        if (width >= 640) expect(box.width, section).toBeLessThanOrEqual(448);
      }
      await page.keyboard.press('Escape');
    }

    // Cài đặt → Email: "Cho phép gửi" keeps its tick at the right of its row, beside its name.
    await page.goto('/portal?settings=email');
    const tick = page.locator('#mail-enabled');
    await expect(tick).toBeVisible();
    const row = tick.locator('xpath=ancestor::div[contains(@class,"grid")][1]');
    // Measured once the section has finished loading: the row grows while its account settings arrive, and a single
    // reading taken mid-way was off by 2 to 13 px (a test that failed now and then since Plan CW).
    const offCentre = async () => {
      const [t, r] = [(await tick.boundingBox())!, (await row.boundingBox())!];
      return Math.abs(t.y + t.height / 2 - (r.y + r.height / 2));
    };
    await expect.poll(offCentre, { timeout: 5_000 }).toBeLessThanOrEqual(2);
    const [t, r] = [(await tick.boundingBox())!, (await row.boundingBox())!];
    expect(r.x + r.width - (t.x + t.width)).toBeLessThan(40);
    await row.screenshot({ path: info.outputPath('email-row.png') });
  });
}
