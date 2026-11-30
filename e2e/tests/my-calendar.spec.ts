import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { call, signIn } from '../support/harness';

// Plan DI E: Cá nhân's month calendar. A dot for an event and one for a task due, counts in each day's label,
// a pressed day lists what is in it, the month is in the address.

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
    test(`the month calendar, ${label}, ${theme}`, async ({ page }) => {
      await page.addInitScript((t) => { if (window === window.top) localStorage.setItem('hbac-theme', t); }, theme);
      await page.setViewportSize({ width, height });
      await signIn(page);
      await page.goto(`/portal?cal=${MONTH}`);
      const cal = page.getByTestId('mini-calendar');
      await expect(cal).toBeVisible();
      const day = cal.getByRole('button', { name: 'Ngày 10 tháng 3: 1 sự kiện, 1 hạn việc' });
      await expect(day).toBeVisible();
      await day.click();
      const list = page.getByTestId('calendar-day');
      await expect(list).toContainText('Họp lịch E2E');
      await expect(list.getByRole('link', { name: new RegExp(taskTitle) })).toBeVisible();
      // The month is in the address, and the arrows move it.
      await cal.getByRole('button', { name: 'Tháng sau' }).click();
      await expect(page).toHaveURL(/cal=2031-04/);
      await expect(cal.getByRole('button', { name: 'Ngày 10 tháng 4, không có gì' })).toBeVisible();
      await cal.getByRole('button', { name: 'Tháng trước' }).click();
      await expect(page).toHaveURL(/cal=2031-03/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const axe = await new AxeBuilder({ page }).include('[data-testid="mini-calendar"]').analyze();
      expect(axe.violations.map((v) => v.id)).toEqual([]);
    });
  }
}
