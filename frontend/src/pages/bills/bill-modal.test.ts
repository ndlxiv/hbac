import { billActions, shareActions } from '@hbac/contract';
import { describe, expect, it } from 'vitest';

// The khoản's dialog and the bar of choosing several people (Plan BW, 27/10/2026), held by reading the
// source, as the other screen guards do: what the design settled must not drift back.
const sources = import.meta.glob(
  ['./BillDetailModal.tsx', './BillWork.tsx', './BillSidePanel.tsx', '../../components/ui/SelectionHeader.tsx', '../../components/ui/SelectAvatar.tsx'],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;
const src = (name: string): string => {
  const hit = Object.entries(sources).find(([k]) => k.endsWith(name));
  if (!hit) throw new Error(`no source ${name}`);
  return hit[1];
};

describe('the khoản dialog', () => {
  const modal = src('BillDetailModal.tsx');

  it('keeps Sửa, Nhắc, Gửi lại and Huỷ in the ⋯ menu, not as buttons of the foot', () => {
    // The words come with the server's list (Plan CY 1); the dialog maps each code to its icon and what it does.
    const labels = billActions(
      { status: 'OPEN', canApprove: false, canReject: false, canMarkReimbursed: false, canEditFully: true, canEditBasics: true, canCancel: true, canRemind: true, canResend: true, canRetryMail: false, canAttach: false, splits: [{ paidStatus: 'UNPAID' }] },
      { canDelete: false },
    ).map((a) => a.label);
    expect(labels).toEqual(['Sửa khoản', 'Nhắc 1 người chưa trả', 'Gửi lại thông báo', 'Huỷ khoản']);
    for (const code of ['edit:', 'remind:', 'resend:', 'cancel:']) expect(modal).toContain(code);
    expect(modal).toContain('(bill?.actions ?? []).flatMap');
    // Not a button drawn in the dialog: they are items of `menuItems`.
    expect(modal).not.toMatch(/<button[^>]*>\s*<Pencil/);
    expect(modal).not.toMatch(/<button[^>]*>[^<]*<Bell/);
    expect(modal).not.toContain('data-testid="bill-mail"');
  });

  it("reads what may be done from the server's list, never from the flags (Plan CY 1)", () => {
    for (const f of ['BillDetailModal.tsx', 'BillWork.tsx', 'BillSidePanel.tsx']) {
      expect(src(f), f).not.toMatch(/\b(bill|s)\.can[A-Z]\w*/);
      expect(src(f), f).not.toMatch(/can\('bills\.delete'\)/);
    }
  });

  it('has a foot only to save an edit or to decide on the whole khoản', () => {
    expect(modal.match(/border-t border-slate-100/g) ?? []).toHaveLength(1); // the edit's foot; the other is BillWorkFooter's
    expect(modal).toContain('<BillWorkFooter');
    expect(src('BillWork.tsx')).not.toContain('export function BillWorkBox');
  });

  it('puts one light "Xác nhận" on a waiting row and the refusal in its ⋯ menu', () => {
    expect(shareActions({ canReview: true }).map((a) => a.label)).toEqual(['Xác nhận', 'Chưa nhận được']);
    expect(modal).toContain('{confirmable.label}');
    expect(modal).toMatch(/refuse: \{ icon: XCircle, danger: true/);
    expect(modal).not.toContain('ui.button.primarySm'); // no filled button on a row
  });

  it('draws the record in a side panel with the history open first', () => {
    const panel = src('BillSidePanel.tsx');
    expect(panel).toContain("useState<Tab>('history')");
    for (const name of ['Lịch sử', 'Minh chứng']) expect(panel).toContain(name);
    // The facts are under the title (Plan CP 3), not a tab of their own.
    expect(panel).not.toContain("'Thông tin'");
    expect(modal).toContain('data-testid="bill-facts"');
    expect(modal).toContain('<BillSidePanel');
  });

  it('chooses with the bar at the head of the list, never a floating or a bottom one', () => {
    expect(modal).toContain('<SelectionHeader');
    expect(modal).not.toContain('SelectionBar');
    const bar = src('SelectionHeader.tsx');
    expect(bar).not.toMatch(/\bfixed\b/);
    expect(bar).not.toMatch(/bottom-/);
    expect(bar).toContain('sticky top-0');
  });

  it('lets the tick take the picture\'s place, so the row does not shift', () => {
    expect(modal).toContain('<SelectAvatar');
    const avatar = src('SelectAvatar.tsx');
    expect(avatar.match(/h-10 w-10/g)).toHaveLength(2);
  });
});
