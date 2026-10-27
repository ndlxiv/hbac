import type { MyCreatedBill } from '@hbac/contract';

/**
 * What Chọn can do on Thu/Chi, Của tôi (Plan BW): remind the people who have not paid, for several khoản
 * at once. Only a shared khoản that is open and still has someone owing has anyone to remind; the server
 * still decides per khoản (once a day for the payer, any time for an approver) and a refusal is listed.
 */
export const remindable = (b: Pick<MyCreatedBill, 'kind' | 'status' | 'unpaid'>): boolean => b.kind === 'split' && b.status === 'OPEN' && b.unpaid > 0;

/** The short reason a khoản cannot be ticked. */
export const remindWhy = (b: Pick<MyCreatedBill, 'kind' | 'status' | 'unpaid'>): string =>
  b.kind === 'reimburse' ? 'Khoản hoàn ứng, không có ai phải trả' : b.status !== 'OPEN' ? 'Chưa mở thu, chưa nhắc được' : 'Mọi người đã trả hoặc đã báo thanh toán';
