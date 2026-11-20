import { formatMoney } from '@hbac/contract';
/**
 * Create-bill validation.
 *
 * Declared once and shared by the form and the submit path, replacing the
 * chain of `if (!x) return toast.error(...)` checks. The server validates the
 * same rules independently — this is for feedback, not for trust.
 *
 * A plain function (Plan AE 1.4): zod was about three quarters of the Tạo bill
 * chunk, which every member's browser fetches ahead of time, for five fields.
 */
export interface CreateBillForm {
  kind: 'split' | 'reimburse';
  description: string;
  totalAmount: string;
  date: string;
  paidByMemberId: string;
  selectedMembers: string[];
  splitType: 1 | 2;
  sendEmail: boolean;
  customAmounts: Record<string, string>;
}

/** The first thing still missing or wrong, in the order of the page; null when the bill can be created. */
export function billFormProblem(v: CreateBillForm): string | null {
  const total = Number(v.totalAmount);
  if (!(total > 0)) return 'Nhập số tiền';
  if (!v.description.trim()) return 'Nhập nội dung chi';
  if (!v.paidByMemberId) return 'Chọn người ứng tiền';
  if (!v.date) return 'Chọn ngày';
  // Required for a shared bill only; a reimbursement is owed by the club fund.
  if (v.kind !== 'split') return null;
  if (v.selectedMembers.length === 0) return 'Chọn người chia';
  if (v.splitType !== 2) return null;
  const sum = v.selectedMembers.reduce((acc, id) => acc + (Number(v.customAmounts[id]) || 0), 0);
  // The server rejects a mismatch outright, so warning here and submitting
  // anyway — which the old form did — could only ever produce a failed
  // request. Block it in the form instead.
  if (sum !== total) return `Tổng chia (${formatMoney(sum)}) khác tổng khoản (${formatMoney(total)})`;
  return null;
}
