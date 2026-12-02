import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { call, signIn } from '../support/harness';

// Trang chủ's week: seven days, moved by whole weeks, each day pressed to list what is in it; the week and the day
// are in the address, and the links of old mails (`?cal=…&day=…`) still land on the day.

const MONTH = '2031-03';
let taskTitle = '';

test.beforeAll(async () => {
  const ev = await call('POST', '/events', { data: { title: 'Họp lịch E2E', kind: 'meeting', location: '', startsAt: `${MONTH}-10T19:00`, lateMinutes: 15, audience: { kind: 'all' } } });
  expect(ev.ok, ev.error).toBe(true);
  taskTitle = `Việc lịch ${Date.now()}`;
  const p = await call<{ id: number }>('POST', '/projects', { data: { name: `Dự án lịch ${Date.now()}`, description: '', kind: 'event', startsOn: null, endsOn: null, members: [{ memberId: '1', role: 'manager' }] } });
  expect(p.ok, p.error).toBe(true);
  const t = await call('POST', `/projects/${p.data.id}/tasks`, { data: { title: taskTitle, description: '', assigneeIds: ['1'], dueDate: `${MONTH}-10`, priority: 'normal', links: [] } });
  expect(t.ok, t.error).toBe(true);
});

for (const [label, width, height] of [['phone', 390, 844], ['computer', 1280, 800]] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`the week, ${label}, ${theme}`, async ({ page }) => {
      await page.addInitScript((t) => { if (window === window.top) localStorage.setItem('hbac-theme', t); }, theme);
      await page.setViewportSize({ width, height });
      await signIn(page);
      await page.goto(`/portal?day=${MONTH}-10`);
      const strip = page.getByTestId('week-strip');
      await expect(strip).toBeVisible();
      const day = strip.locator(`button[data-day="${MONTH}-10"]`);
      await expect(day).toHaveAttribute('aria-label', /1 sự kiện, 1 việc/);
      await expect(day).not.toContainText('Không có lịch');
      await expect(day).toHaveAttribute('aria-pressed', 'true');
      const list = page.getByTestId('calendar-day');
      await expect(list).toContainText('Họp lịch E2E');
      await expect(list.getByRole('link', { name: new RegExp(taskTitle) })).toBeVisible();
      // The week moves by whole weeks, in the address, and Hôm nay comes back.
      await strip.getByRole('button', { name: 'Tuần sau' }).click();
      await expect(page).toHaveURL(/week=2031-03-17/);
      await expect(list).toHaveCount(0);
      await strip.getByRole('button', { name: 'Tuần trước' }).click();
      await expect(page).toHaveURL(/week=2031-03-10/);
      await strip.locator(`button[data-day="${MONTH}-10"]`).click();
      await expect(list).toContainText('Họp lịch E2E');
      await strip.getByRole('button', { name: 'Hôm nay' }).click();
      await expect(page).not.toHaveURL(/week=|day=/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const axe = await new AxeBuilder({ page }).include('[data-testid="week-strip"]').analyze();
      expect(axe.violations.map((v) => v.id)).toEqual([]);
    });
  }
}

test('a link from an old mail to a day and an event lands on that day', async ({ page }) => {
  await signIn(page);
  await page.goto(`/portal?cal=${MONTH}&day=${MONTH}-10&event=1`);
  await expect(page.getByTestId('calendar-day')).toContainText('Họp lịch E2E');
});
