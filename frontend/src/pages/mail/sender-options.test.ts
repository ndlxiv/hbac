import type { MailAccountBudget } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { senderOptions, senderProblem } from './sender-options';

const acc = (account: 1 | 2, over: Partial<MailAccountBudget> = {}): MailAccountBudget => ({
  account, sender: '', address: account === 1 ? 'clb@gmail.com' : 'sukien@gmail.com', sent24h: 0, budget: 500, left: 500, freeAt: null, paused: false, ...over,
});

describe('Gửi từ (Plan CN 7)', () => {
  it('two accounts: Tự động with the total, then each with its address and what it has left', () => {
    expect(senderOptions([acc(1, { left: 188 }), acc(2, { left: 500 })], null).map((o) => o.label)).toEqual([
      'Tự động: tài khoản chính trước, hết lượt thì sang dự phòng (còn 688 lượt)',
      'Tài khoản chính: clb@gmail.com (còn 188 lượt)',
      'Tài khoản dự phòng: sukien@gmail.com (còn 500 lượt)',
    ]);
  });

  it('an account out of room or resting says so in its line', () => {
    const [, one, two] = senderOptions([acc(1, { left: 0, freeAt: null }), acc(2, { paused: true, left: 0 })], null);
    expect(one!.label).toBe('Tài khoản chính: clb@gmail.com (hết lượt)');
    expect(two!.label).toBe('Tài khoản dự phòng: sukien@gmail.com (tạm nghỉ một giờ)');
  });

  it('a backup the campaign names but nobody set up stays shown, not choosable, and says how to fix it', () => {
    const opts = senderOptions([acc(1)], 2);
    expect(opts.map((o) => [o.value, o.label, o.disabled])).toEqual([
      ['', 'Tài khoản gửi của CLB (còn 500 lượt)', false],
      ['1', 'Tài khoản chính: clb@gmail.com (còn 500 lượt)', false],
      ['2', 'Tài khoản số 2: chưa cài', true],
    ]);
    expect(senderProblem([acc(1)], 2)).toBe('Tài khoản số 2 chưa được cài. Cài ở Cài đặt → Email, hoặc chọn Tự động.');
  });

  it('a chosen account that can send, or Tự động with an account, has no problem', () => {
    expect(senderProblem([acc(1), acc(2)], 2)).toBeNull();
    expect(senderProblem([acc(1)], null)).toBeNull();
    expect(senderProblem([], null)).toBe('Chưa cài tài khoản gửi nào. Cài ở Cài đặt → Email.');
    expect(senderProblem([acc(1), acc(2, { left: 0 })], 2)).toBe('Tài khoản dự phòng hết lượt. Chọn Tự động để gửi từ tài khoản khác.');
  });
});

describe('more than two accounts (Plan CL 1)', () => {
  it('each account is offered by its own number, so picking the third saves the third', () => {
    const three = [acc(1), acc(2), { ...acc(2), account: 3, address: 'ba@gmail.com' }];
    expect(senderOptions(three, 3).map((o) => [o.value, o.label])).toEqual([
      ['', 'Tự động: tài khoản chính trước, hết lượt thì sang dự phòng (còn 1500 lượt)'],
      ['1', 'Tài khoản chính: clb@gmail.com (còn 500 lượt)'],
      ['2', 'Tài khoản dự phòng 1: sukien@gmail.com (còn 500 lượt)'],
      ['3', 'Tài khoản dự phòng 2: ba@gmail.com (còn 500 lượt)'],
    ]);
  });
});

