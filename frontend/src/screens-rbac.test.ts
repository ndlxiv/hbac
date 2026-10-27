import { PERMISSION_NAMES, type Permission } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { NAV_ITEMS, navFor, paths } from './routes/paths';

// Plan BT, "chuẩn RBAC": a screen decides what to show by permission, never by the name of a role, and the
// menu of a former member keeps the screen where they follow what they created.
const sources = import.meta.glob(['./pages/approvals/Approvals.tsx', './pages/bills/BillsPage.tsx', './pages/bills/bill-landing.ts', './pages/bills/bill-stage.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('the screens of Plan BT decide by permission, not by role', () => {
  it('read the files they should', () => {
    expect(Object.keys(sources).sort()).toEqual([
      './pages/approvals/Approvals.tsx', './pages/bills/BillsPage.tsx', './pages/bills/bill-landing.ts', './pages/bills/bill-stage.ts',
    ]);
  });

  it('never look at a role\'s name or the system role', () => {
    for (const [file, src] of Object.entries(sources)) {
      const body = code(src);
      expect(body, file).not.toMatch(/isSystem/);
      expect(body, file).not.toMatch(/roles\.(some|find|includes|map)/);
      expect(body, file).not.toMatch(/Quản trị viên|Thủ quỹ|Ban Chủ nhiệm/);
    }
  });

  it('show the club\'s other khoản only to the holder of bills.viewAll', () => {
    const body = code(sources['./pages/bills/BillsPage.tsx']!);
    expect(body).toMatch(/can\('bills\.viewAll'\)/);
    // The Toàn CLB view is drawn, and read, only when the permission is held.
    expect(body).toMatch(/\{viewAll && \(\s*<Tabs/);
    expect(body).toMatch(/const scope: 'mine' \| 'club' = viewAll &&/);
  });

  it('leave what Duyệt shows to the server: it asks no permission itself', () => {
    // Which khoản a person is asked about is decided from the record and their access in getMyApprovals.
    expect(code(sources['./pages/approvals/Approvals.tsx']!)).not.toMatch(/(?<![\w.])can\(/);
  });
});

describe('the menu', () => {
  const can = (held: Permission[]) => (p: Permission) => held.includes(p);
  const keys = (held: Permission[], alumni = false) => navFor(can(held), alumni).map((i) => i.key);

  it('has one Thu/Chi, the list, and no second entry for the form', () => {
    expect(NAV_ITEMS.filter((i) => i.label === 'Thu/Chi')).toHaveLength(1);
    expect(NAV_ITEMS.find((i) => i.label === 'Thu/Chi')?.path).toBe(paths.bills);
    expect(NAV_ITEMS.some((i) => i.path === paths.create)).toBe(false);
  });

  it('keeps Thu/Chi and Duyệt for a former member, who follows what they created', () => {
    expect(keys([], true)).toContain('bills');
    expect(keys([], true)).toContain('approvals');
    expect(keys([], true)).not.toContain('tasks');
  });

  it('shows Thu/Chi to every member, with no permission', () => {
    expect(keys([])).toContain('bills');
  });

  it('adds nothing to the menu for the new permission: it only widens a section of Duyệt', () => {
    expect(keys(['bills.viewAll'])).toEqual(keys([]));
    expect(PERMISSION_NAMES).toContain('bills.viewAll');
  });
});
