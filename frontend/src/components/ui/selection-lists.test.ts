import { HUB_LIST } from './HubNav';
import { describe, expect, it } from 'vitest';

// Every list that acts on several rows at once chooses the same way (Plan BN, drawn by Plan BW, 28/10/2026),
// held by reading the source: one bar in the list's head, a tick in the row, no hand-made version beside it.
const sources = import.meta.glob(
  [
    '../../pages/approvals/Approvals.tsx',
    '../../pages/settings/MemberBulkBar.tsx',
    '../../pages/settings/MembersPanel.tsx',
    '../../pages/notifications/NotificationsPage.tsx',
    '../../pages/notifications/NotificationItem.tsx',
    '../../pages/posts/PostsAdmin.tsx',
    '../../pages/bills/BillDetailModal.tsx',
    '../../pages/bills/BillsPage.tsx',
    '../../pages/mail/MailPage.tsx',
    '../../pages/mail/CampaignRecipients.tsx',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;
const src = (name: string): string => {
  const hit = Object.entries(sources).find(([k]) => k.endsWith(`/${name}`));
  if (!hit) throw new Error(`no source ${name}`);
  return hit[1];
};

// Checkboxes that are not a choice of rows: a filter, and the member picker of the edit form (a value for a form).
// Thông báo's "Chỉ chưa đọc" tick became the hub's Lọc (Plan CU), so it has none now.
const FORM_CHECKBOXES: Record<string, number> = { 'BillDetailModal.tsx': 1 };

const LISTS = ['Approvals.tsx', 'MemberBulkBar.tsx', 'NotificationsPage.tsx', 'PostsAdmin.tsx', 'BillDetailModal.tsx', 'BillsPage.tsx', 'MailPage.tsx', 'CampaignRecipients.tsx'];

describe('lists that choose several rows', () => {
  it('use the bar in the list head', () => {
    for (const f of LISTS) expect(src(f), f).toContain('<SelectionHeader');
  });

  it('never use the old floating bar, nor a hand-made tick or select-all', () => {
    for (const f of [...LISTS, 'MembersPanel.tsx', 'NotificationItem.tsx']) {
      const s = src(f);
      expect(s, f).not.toContain('SelectionBar');
      // A tick is `SelectBox` (or `SelectAvatar`), never a checkbox written in the screen.
      expect(s.match(/<input[^>]*type="checkbox"/g) ?? [], f).toHaveLength(FORM_CHECKBOXES[f] ?? 0);
    }
  });

  it('let the list stick the bar: the card clips, it does not hide its overflow', () => {
    for (const f of ['Approvals.tsx', 'BillsPage.tsx']) {
      expect(src(f), f).toContain('overflow-clip');
    }
    // The hubs' lists (Plans CQ 2, CR, CU) take their box from HUB_LIST, which clips.
    for (const f of ['PostsAdmin.tsx', 'MailPage.tsx', 'NotificationsPage.tsx']) expect(src(f), f).toContain('className={HUB_LIST}');
    expect(HUB_LIST).toContain('overflow-clip');
    expect(HUB_LIST).not.toContain('overflow-hidden');
  });

  it('do not hold a checkbox inside a button: while choosing a row is a plain element', () => {
    const row = src('NotificationItem.tsx');
    expect(row).toContain('<SelectBox');
    expect(row).toMatch(/select \? \(\s*\/\/ While choosing the tick is the one control/);
  });

  it('run a choice through the same actions as one row, with one question for the whole choice', () => {
    const posts = src('PostsAdmin.tsx');
    expect(posts).toContain('useBulkPosts');
  });
});
