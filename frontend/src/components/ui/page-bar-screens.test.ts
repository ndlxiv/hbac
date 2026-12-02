import { describe, expect, it } from 'vitest';

// Lists that stay short by nature read as one list (Plan BX, decided 05/11/2026); pages are for lists
// that grow for good (Tài liệu moved to pages of 20 on 02/12/2026, docs/decisions.md). A screen added here must not bring the bar back without someone deciding it.
const sources = import.meta.glob(
  [
    '../../pages/approvals/Approvals.tsx',
    '../../pages/events/EventDetailPage.tsx',
    '../../pages/notifications/AnnouncementsPanel.tsx',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

describe('screens without pages (Plan BX)', () => {
  it('finds all three', () => {
    expect(Object.keys(sources)).toHaveLength(3);
  });

  it.each(Object.entries(sources))('%s has neither the hook nor the bar', (_file, source) => {
    expect(source).not.toContain('usePaged');
    expect(source).not.toContain('PageBar');
  });

  it('Duyệt says so when the server holds back rows', () => {
    const approvals = Object.entries(sources).find(([f]) => f.endsWith('Approvals.tsx'))![1];
    expect(approvals).toContain('approvals-more');
    expect(approvals).toContain('approvalsQueryFor(params)');
  });
});
