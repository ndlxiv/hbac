import { z } from 'zod';

/**
 * Create-bill validation.
 *
 * Declared once and shared by the form and the submit path, replacing the
 * chain of `if (!x) return toast.error(...)` checks. The server validates the
 * same rules independently — this is for feedback, not for trust.
 */
export const createBillSchema = z
  .object({
    // In the order of the page: the first issue is what the bar says is missing.
    totalAmount: z.coerce.number().positive('Nhập số tiền'),
    description: z.string().trim().min(1, 'Nhập nội dung chi'),
    paidByMemberId: z.string().min(1, 'Chọn người ứng tiền'),
    date: z.string().min(1, 'Chọn ngày'),
    selectedMembers: z.array(z.string()).min(1, 'Chọn người chia'),
    splitType: z.union([z.literal(1), z.literal(2)]),
    sendEmail: z.boolean(),
    customAmounts: z.record(z.string(), z.string()),
  })
  .superRefine((v, ctx) => {
    if (v.splitType !== 2) return;
    const sum = v.selectedMembers.reduce((acc, id) => acc + (Number(v.customAmounts[id]) || 0), 0);
    // The server rejects a mismatch outright, so warning here and submitting
    // anyway — which the old form did — could only ever produce a failed
    // request. Block it in the form instead.
    if (sum !== v.totalAmount) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customAmounts'],
        message: `Tổng chia (${sum.toLocaleString('vi-VN')}đ) khác tổng bill (${v.totalAmount.toLocaleString('vi-VN')}đ)`,
      });
    }
  });

export type CreateBillForm = z.infer<typeof createBillSchema>;
