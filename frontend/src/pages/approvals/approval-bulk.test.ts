import { describe, expect, it } from 'vitest';
import { bulkKind, bulkWhy } from './approval-bulk';

// Chọn on Duyệt's first tab (Plan BW, 28/10/2026): only the work that is one decision on a whole khoản.
const sources = import.meta.glob(['./Approvals.tsx', '../settings/MembersPanel.tsx', '../settings/MemberBulkBar.tsx', '../../components/ui/SelectionHeader.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const src = (name: string): string => Object.entries(sources).find(([k]) => k.endsWith(name))![1];

describe('what Chọn can do on Duyệt', () => {
  it('chooses new khoản to approve and club reimbursements to pay back', () => {
    expect(bulkKind({ what: 'approve' })).toBe('approve');
    expect(bulkKind({ what: 'refund' })).toBe('refund');
  });

  it('leaves out the confirming of shares, which is done person by person in the khoản', () => {
    expect(bulkKind({ what: 'confirm' })).toBeNull();
    expect(bulkKind({ what: 'approved' })).toBeNull();
  });

  it('says why a row cannot be chosen now', () => {
    expect(bulkWhy({ what: 'confirm' }, 'approve')).toBe('Mở khoản để xác nhận từng phần');
    expect(bulkWhy({ what: 'refund' }, 'approve')).toContain('chờ duyệt');
    expect(bulkWhy({ what: 'approve' }, 'refund')).toContain('chờ hoàn tiền');
  });
});

describe('the screens that choose several rows', () => {
  it('use the bar in the list head, never the old floating bar or a hand-made tick column', () => {
    for (const f of ['Approvals.tsx', 'MembersPanel.tsx', 'MemberBulkBar.tsx']) {
      expect(src(f), f).not.toContain('SelectionBar');
    }
    expect(src('Approvals.tsx')).toContain('<SelectionHeader');
    expect(src('MemberBulkBar.tsx')).toContain('<SelectionHeader');
  });

  it('lets the list stick the bar: the card clips instead of hiding its overflow', () => {
    expect(src('Approvals.tsx')).toContain('overflow-clip');
    expect(src('Approvals.tsx')).not.toMatch(/ui\.card\} !p-0 overflow-hidden/);
  });

  it('asks nothing of a role on the screen: the server decides the rows', () => {
    expect(src('Approvals.tsx')).not.toMatch(/hasPermission|permissions\./);
  });
});
