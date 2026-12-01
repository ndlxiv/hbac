import { describe, expect, it } from 'vitest';

// Simple single-dimension lists keep FilterButton + AppliedFilter on phones and FilterPills from sm (Plan BY).
const pillScreens = import.meta.glob(
  ['../../pages/approvals/Approvals.tsx', '../../pages/docs/DocsPage.tsx'],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

// Multi-filter screens use the shared 3-tier FilterPopover + ActiveFilters kit (Plan DM).
const popoverScreens = import.meta.glob(
  [
    '../../pages/bills/BillsPage.tsx',
    '../../pages/settings/MemberFilters.tsx',
    '../../pages/tasks/TasksPage.tsx',
    '../../pages/posts/PostsAdmin.tsx',
    '../../pages/mail/MailPage.tsx',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

describe('filters on a phone', () => {
  it('finds every pill-based and popover-based filter screen', () => {
    expect(Object.keys(pillScreens)).toHaveLength(2);
    expect(Object.keys(popoverScreens)).toHaveLength(5);
  });

  it.each(Object.entries(pillScreens))('%s offers the button, the chip, and pills only from sm', (_file, source) => {
    expect(source).toContain('<FilterButton');
    expect(source).toContain('<AppliedFilter');
    expect(source).toContain('<FilterPills className="hidden sm:flex"');
    expect(source.match(/<FilterPills(?! className="hidden sm:flex")/g)).toBeNull();
  });

  it.each(Object.entries(popoverScreens))('%s uses FilterPopover', (_file, source) => {
    expect(source).toContain('<FilterPopover');
  });
});
