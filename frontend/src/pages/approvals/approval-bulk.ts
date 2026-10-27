import type { MyApprovalRow } from '@hbac/contract';

/**
 * What Chọn can do on Duyệt's first tab (Plan BW): approve or refuse new khoản, pay club reimbursements
 * back. A row whose work is confirming shares has no kind: those are done person by person in the
 * khoản's dialog (it has its own Chọn), so such a row is never ticked here.
 */
export type BulkKind = 'approve' | 'refund';

export const bulkKind = (r: Pick<MyApprovalRow, 'what'>): BulkKind | null => (r.what === 'approve' ? 'approve' : r.what === 'refund' ? 'refund' : null);

/** The short reason a row cannot be ticked while choosing. */
export const bulkWhy = (r: Pick<MyApprovalRow, 'what'>, lock: BulkKind | null): string =>
  bulkKind(r) === null ? 'Mở khoản để xác nhận từng phần' : lock === 'approve' ? 'Đang chọn khoản chờ duyệt, không chọn cùng' : 'Đang chọn khoản chờ hoàn tiền, không chọn cùng';
