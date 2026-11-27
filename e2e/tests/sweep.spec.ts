import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { call, campaign, makeCampaign, people, signIn, sql, until, type Answer } from '../support/harness';

// Every screen and the main dialogs, at a phone's and a computer's width, light and dark:
// nothing wider than the screen, no WCAG finding, no script refused by the CSP.

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

let sent = 0;
let draft = 0;
let docSlug = '';

/** A seed that failed quietly once left two screens unchecked, so each step must have worked. */
async function seed<T>(what: string, answer: Promise<Answer<T>>): Promise<T> {
  const a = await answer;
  if (!a.ok) throw new Error(`Không tạo được ${what}: ${a.error}`);
  return a.data;
}

test.beforeAll(async () => {
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  // Only once: a failed test starts a new worker, which runs this again on the same database. Asked by its own rows,
  // not "any bill": other specs (members' delete) make bills of their own first.
  if (sql("SELECT 1 FROM bills WHERE description = 'Mua nước họp ban'").length === 0) {
    if (sql("SELECT 1 FROM members WHERE email LIKE '%@sweep.test'").length === 0) {
      await seed('thành viên', call('POST', '/members/import', { rows: ['Nguyễn Minh Anh', 'Trần Quốc Bảo', 'Lê Thu Cúc', 'Phạm Hải Đăng'].map((fullName, i) => ({ fullName, email: `m${i}@sweep.test` })) }));
    }
    const ids = sql<{ id: number }>('SELECT id FROM members ORDER BY id').map((m) => String(m.id));
    // A shared one and a fund payment, so Thu/Chi and Cá nhân have their lists and the form opens.
    await seed('khoản chung', call('POST', '/bills', { data: { kind: 'split', description: 'Mua nước họp ban', totalAmount: 480000, date: today, paidByMemberId: '1', selectedMembers: ids.slice(0, 3), splitType: 1, sendEmail: false, customAmounts: {} } }));
    await seed('khoản từ quỹ', call('POST', '/bills', { data: { kind: 'reimburse', description: 'Hoàn tiền mua quà', totalAmount: 650000, date: today, paidByMemberId: '1', selectedMembers: [], splitType: 1, sendEmail: false, customAmounts: {} } }));
    await seed('sự kiện', call('POST', '/events', { data: { title: 'Họp toàn CLB', kind: 'meeting', location: 'D3-301', startsAt: `${today}T19:00`, lateMinutes: 10, audience: { kind: 'all' } } }));
    const project = await seed('dự án', call<{ id: number }>('POST', '/projects', { data: { name: 'HBAAC 2027', description: 'Chuẩn bị', kind: 'event', startsOn: null, endsOn: null, members: ids.slice(0, 2).map((memberId, i) => ({ memberId, role: i === 0 ? 'manager' : 'member' })) } }));
    await seed('công việc', call('POST', `/projects/${project.id}/tasks`, { data: { title: 'Chốt key visual', description: 'Mô tả', assigneeIds: ids.slice(0, 1), dueDate: today, priority: 'high', links: [] } }));
    await seed('thông báo', call('POST', '/announcements', { data: { title: 'Lịch họp', body: 'Họp lúc 19:00.', audience: { kind: 'all' }, requireAck: false, sendEmail: false } }));
    await seed('tài liệu', call('POST', '/docs', { data: { title: 'Quy trình mượn phòng', category: 'process', summary: 'Các bước', body: '## Bước 1\nGửi đơn.', links: [], pinned: true, editorRoleIds: [], readerRoleIds: [] } }));
    await seed('bài viết', call('POST', '/posts', { data: { title: 'Tin mở đầu', slug: 'tin-mo-dau', excerpt: 'Tin', body: 'Nội dung.', category: 'news' } }));
  }

  docSlug = sql<{ slug: string }>("SELECT slug FROM docs WHERE title = 'Quy trình mượn phòng'")[0]!.slug;
  sent = await makeCampaign('Đợt đã gửi', people('sweep', 3));
  await call('POST', `/mail/campaigns/${sent}/send`, {});
  await until('gửi xong', async () => (await campaign(sent)).status === 'done');
  draft = await makeCampaign('Đợt nháp', people('sweepdraft', 3));
});

const SCREENS = (): Array<[string, string]> => [
  ['Cá nhân', '/portal'], ['Thông báo', '/notifications'], ['Công việc', '/tasks'], ['Sự kiện', '/events'], ['Thu/Chi', '/bills'], ['Tạo khoản', '/create-bill'],
  ['Duyệt', '/approvals'], ['Thống kê', '/dashboard?range=7d&group=day'], ['Quỹ', '/dashboard?tab=fund&range=7d&group=week'], ['Tài liệu', '/docs'], ['Đọc tài liệu', `/docs/${docSlug}#buoc-1`], ['Bài viết', '/posts'], ['Viết bài', '/posts/new'],
  ['Gửi mail', '/mail'], ['Mẫu mail', '/mail?tab=templates'], ['Form tự động', '/mail?tab=forms'], ['Đợt nháp, mẫu', `/mail/${draft}?step=1`], ['Đợt nháp, người nhận', `/mail/${draft}?step=2`], ['Đợt nháp, nội dung', `/mail/${draft}?step=3`], ['Đợt nháp, xem lại', `/mail/${draft}?step=4`], ['Đợt nháp, gửi', `/mail/${draft}?step=5`], ['Đợt đã gửi', `/mail/${sent}`],
  ['Gen', '/generations'], ['Thành viên', '/settings?tab=members'], ['Email', '/settings?tab=email'], ['Nhật ký', '/logs'],
];

const PUBLIC: Array<[string, string]> = [['Trang chủ', '/'], ['Tin tức', '/news'], ['HBAAC', '/hbaac'], ['Tham gia', '/join'], ['Đăng nhập', '/login']];

/** What a screen must hold to: named, so a failure says which screen and which rule. */
async function audit(page: Page, name: string): Promise<string[]> {
  const out: string[] = [];
  // Measured once things are still: a dialog fading in (modal-in) has its words half transparent for a moment, and
  // axe read that as poor contrast on a fast machine (Plan CN 7). Infinite animations (a spinner) are not waited for.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity), undefined, { timeout: 5_000 }).catch(() => undefined);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 0) out.push(`${name}: rộng hơn màn hình ${overflow}px`);
  const { violations } = await new AxeBuilder({ page }).setLegacyMode(true).withTags(WCAG).analyze();
  for (const v of violations) out.push(`${name}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target.join(' ')}`);
  return out;
}

function watchCsp(page: Page, problems: string[], where: () => string): void {
  page.on('console', (m) => {
    if (m.type() === 'error' && /Content Security Policy/i.test(m.text())) problems.push(`${where()}: CSP ${m.text().slice(0, 120)}`);
  });
  page.on('pageerror', (e) => problems.push(`${where()}: ${String(e).slice(0, 160)}`));
}

for (const [label, width, height] of [['phone', 390, 844], ['computer', 1280, 800]] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`member screens, ${label}, ${theme}`, async ({ page }) => {
      test.setTimeout(240_000);
      await signIn(page);
      await page.addInitScript((t) => { if (window === window.top) localStorage.setItem('hbac-theme', t); }, theme);
      await page.setViewportSize({ width, height });
      const problems: string[] = [];
      let at = '';
      watchCsp(page, problems, () => at);
      for (const [name, path] of SCREENS()) {
        at = name;
        await page.goto(path);
        await page.waitForTimeout(1200);
        await expect(page.locator('html').first()).toHaveClass(theme === 'dark' ? /dark/ : /^(?!.*\bdark\b).*$/);
        problems.push(...(await audit(page, name)));
      }
      expect(problems).toEqual([]);
    });

    test(`main dialogs, ${label}, ${theme}`, async ({ page }) => {
      test.setTimeout(180_000);
      await signIn(page);
      await page.addInitScript((t) => { if (window === window.top) localStorage.setItem('hbac-theme', t); }, theme);
      await page.setViewportSize({ width, height });
      const problems: string[] = [];

      await page.goto('/mail?new=1');
      await expect(page.getByRole('dialog', { name: 'Tạo đợt gửi' })).toBeVisible();
      await page.waitForTimeout(1200);
      problems.push(...(await audit(page, 'Tạo đợt gửi')));

      await page.goto('/mail?tab=forms');
      // The page's own button; the dialog's submit has the same name once it is open.
      await page.getByRole('button', { name: 'Thêm form' }).first().click();
      await expect(page.getByRole('dialog', { name: 'Thêm form' })).toBeVisible();
      await page.waitForTimeout(1200);
      problems.push(...(await audit(page, 'Thêm form')));

      await page.goto(`/mail/${draft}?step=5`);
      await page.locator('[data-testid="campaign-send"]').waitFor();
      await page.getByTestId('campaign-schedule').click();
      await expect(page.getByTestId('schedule-dialog')).toBeVisible();
      problems.push(...(await audit(page, 'Hẹn giờ gửi')));
      await page.getByTestId('schedule-dialog').getByRole('button', { name: 'Huỷ' }).click();

      if (await page.getByTestId('campaign-send').isVisible()) {
        await page.getByTestId('campaign-send').click();
        await expect(page.getByRole('alertdialog')).toBeVisible();
        problems.push(...(await audit(page, 'Xác nhận gửi')));
      }

      // A khoản's dialog, from the list.
      await page.goto('/bills');
      await page.getByText('Mua nước họp ban').first().click();
      await expect(page.getByRole('dialog').first()).toBeVisible();
      await page.waitForTimeout(800);
      problems.push(...(await audit(page, 'Chi tiết khoản')));

      // A member's actions and the edit dialog, on the native <dialog> (Plan CC).
      await page.goto('/settings?tab=members');
      await page.getByRole('button', { name: /^Thao tác với / }).first().click();
      await expect(page.getByTestId('member-actions')).toBeVisible();
      problems.push(...(await audit(page, 'Thao tác thành viên')));
      await page.getByRole('button', { name: 'Sửa tên và email' }).click();
      await expect(page.getByTestId('member-edit')).toBeVisible();
      problems.push(...(await audit(page, 'Sửa thành viên')));
      await page.keyboard.press('Escape');

      await page.goto('/portal?settings=profile');
      await expect(page.getByRole('dialog').first()).toBeVisible();
      await page.waitForTimeout(1200);
      problems.push(...(await audit(page, 'Cài đặt tài khoản')));

      expect(problems).toEqual([]);
    });
  }

  test(`public pages, ${label}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height });
    const problems: string[] = [];
    for (const [name, path] of PUBLIC) {
      await page.goto(path);
      await page.waitForLoadState('load');
      await page.waitForTimeout(800);
      problems.push(...(await audit(page, name)));
    }
    expect(problems).toEqual([]);
  });
}
