import { describe, expect, it } from 'vitest';
import { billFormProblem, type CreateBillForm } from './schema';

const ok: CreateBillForm = {
  kind: 'split', description: 'Ăn trưa', totalAmount: '300000', date: '2026-09-29', paidByMemberId: '5',
  selectedMembers: ['1', '2', '3'], splitType: 1, sendEmail: false, customAmounts: {},
};

describe('billFormProblem (the messages the zod schema gave)', () => {
  it('passes a complete bill', () => {
    expect(billFormProblem(ok)).toBeNull();
    expect(billFormProblem({ ...ok, kind: 'reimburse', selectedMembers: [] })).toBeNull();
  });
  it('names the first thing missing, in the order of the page', () => {
    expect(billFormProblem({ ...ok, totalAmount: '', description: '' })).toBe('Nhập số tiền');
    expect(billFormProblem({ ...ok, totalAmount: '0' })).toBe('Nhập số tiền');
    expect(billFormProblem({ ...ok, totalAmount: 'abc' })).toBe('Nhập số tiền');
    expect(billFormProblem({ ...ok, description: '   ', paidByMemberId: '' })).toBe('Nhập nội dung chi');
    expect(billFormProblem({ ...ok, paidByMemberId: '' })).toBe('Chọn người ứng tiền');
    expect(billFormProblem({ ...ok, date: '' })).toBe('Chọn ngày');
    expect(billFormProblem({ ...ok, selectedMembers: [] })).toBe('Chọn người chia');
  });
  it('blocks custom shares that do not add up to the total', () => {
    const custom = { ...ok, splitType: 2 as const, customAmounts: { '1': '100000', '2': '100000', '3': '50000' } };
    expect(billFormProblem(custom)).toBe('Tổng chia (250.000 đ) khác tổng khoản (300.000 đ)');
    expect(billFormProblem({ ...custom, customAmounts: { ...custom.customAmounts, '3': '100000' } })).toBeNull();
  });
});
