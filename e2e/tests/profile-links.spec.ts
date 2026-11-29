import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { call, person, signInAs, sql, type Person } from '../support/harness';

// A name opens the person's profile and a picture opens large (Plan CX, 29/11/2026), for an ordinary member too.
// Nothing more is shown than before: another member's email stays hidden.

const today = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
let viewer: Person;
let admin: { id: number; public_id: string; full_name: string; email: string };

test.beforeAll(async () => {
  viewer = await person('xem-ho-so-cx@e2e.test', 'Người Xem Hồ Sơ');
  admin = sql<typeof admin>('SELECT id, public_id, full_name, email FROM members WHERE id = 1')[0]!;
});

async function landsOnAdmin(page: Page) {
  await expect(page).toHaveURL(new RegExp(`/members/${admin.public_id}`));
  await expect(page.getByRole('heading', { name: admin.full_name })).toBeVisible();
  await expect(page.getByText(admin.email)).toHaveCount(0);
}

test('a name in a task and on a khoản opens that person\'s profile, without their email', async ({ page }) => {
  const project = await call<{ id: number }>('POST', '/projects', { data: { name: 'Dự án hồ sơ CX', description: '', kind: 'event', startsOn: null, endsOn: null, members: [] } });
  expect(project.ok, project.error).toBe(true);
  const task = await call<{ task: { id: number } }>('POST', `/projects/${project.data.id}/tasks`, { data: { title: 'Việc hồ sơ CX', description: '', assigneeIds: ['1'], dueDate: null, priority: 'normal', links: [] } });
  expect(task.ok, task.error).toBe(true);
  const bill = await call<{ billId: number }>('POST', '/bills', { data: { kind: 'split', description: 'Nước hồ sơ CX', totalAmount: 100000, date: today(), paidByMemberId: '1', selectedMembers: ['1', viewer.id], splitType: 1, sendEmail: false, customAmounts: {} } });
  expect(bill.ok, bill.error).toBe(true);

  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAs(page, viewer);

  // A project the viewer is not in is read-only for them, and still names people.
  await page.goto(`/tasks?project=${project.data.id}&task=${task.data.task.id}`);
  await page.getByRole('dialog').getByTestId('member-link').filter({ hasText: admin.full_name }).first().click();
  await landsOnAdmin(page);

  await page.goto(`/bills?bill=${bill.data.billId}`);
  const facts = page.getByTestId('bill-facts');
  await facts.getByTestId('member-link').filter({ hasText: admin.full_name }).first().click();
  await landsOnAdmin(page);
  // Back returns to the khoản it left.
  await page.goBack();
  await expect(page.getByTestId('bill-facts')).toBeVisible();
  // Its history names people too.
  await expect(page.getByTestId('bill-timeline').getByTestId('member-link').first()).toBeVisible();
});

for (const [label, width, height] of [['computer', 1440, 900], ['phone', 390, 844]] as const) {
  test(`another member's picture opens large and Esc closes it, ${label}`, async ({ page }) => {
    const key = 'avatar/0123456789abcdef0123456789abcdef.webp';
    sql(`UPDATE members SET avatar_key = '${key}' WHERE id = 1`);
    try {
      await page.setViewportSize({ width, height });
      await signInAs(page, viewer);
      await page.goto(`/members/${admin.public_id}`);
      await page.getByTestId('profile-avatar-zoom').click();
      const zoom = page.getByTestId('avatar-zoom');
      await expect(zoom).toBeVisible();
      await expect(zoom).toContainText(admin.full_name);
      const b = (await zoom.boundingBox())!;
      expect(b.width).toBeLessThanOrEqual(width);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      const axe = await new AxeBuilder({ page }).include('[data-testid="avatar-zoom"]').analyze();
      expect(axe.violations.map((v) => v.id)).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(zoom).toBeHidden();
    } finally {
      sql('UPDATE members SET avatar_key = NULL WHERE id = 1');
    }
  });
}

test('a member with no picture has nothing to open; a former member\'s profile still opens', async ({ page }) => {
  const left = await person('da-roi-cx@e2e.test', 'Người Đã Rời CX');
  sql(`UPDATE members SET status = 'alumni', left_at = datetime('now', '+7 hours') WHERE id = ${left.id}`);
  const publicId = sql<{ public_id: string }>(`SELECT public_id FROM members WHERE id = ${left.id}`)[0]!.public_id;
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAs(page, viewer);
  await page.goto(`/members/${publicId}`);
  await expect(page.getByRole('heading', { name: 'Người Đã Rời CX' })).toBeVisible();
  await expect(page.getByTestId('profile-avatar-zoom')).toHaveCount(0);
});
