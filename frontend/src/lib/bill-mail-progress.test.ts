import type { BillMailRound } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { mailErrorText, nextStep, outcomeNote, progressNote, roundOf, sentAtText } from './bill-mail-progress';

const round = (over: Partial<BillMailRound> = {}): BillMailRound => ({
  kind: 'notice', total: 15, sent: 0, failed: 0, skipped: 0, pending: 15, failures: [], skips: [], ...over,
});

describe('a bill mail being sent (Plan BM)', () => {
  it('says how far it has got', () => {
    expect(progressNote(18, 'notice', round({ sent: 5, skipped: 1, pending: 9 }))).toEqual({
      message: 'Đang gửi mail thông báo Khoản #18: 6/15\nCó thể làm việc khác, hệ thống vẫn gửi tiếp.',
      progress: 6 / 15,
    });
    expect(progressNote(18, 'remind', undefined).progress).toBe(0);
  });

  it('goes on while rows are left and moving, and stops otherwise', () => {
    const before = round({ sent: 8, pending: 7 });
    expect(nextStep(round({ sent: 15, pending: 0 }), before, 0)).toBe('done');
    expect(nextStep(round({ sent: 10, pending: 5, paused: 'hạn mức' }), before, 0)).toBe('held');
    expect(nextStep(round({ sent: 12, pending: 3 }), before, 0)).toBe('again');
    // Another run holds the rows: one idle round is waited out, the second stops.
    expect(nextStep(round({ sent: 8, pending: 7 }), before, 0)).toBe('again');
    expect(nextStep(round({ sent: 8, pending: 7 }), before, 1)).toBe('elsewhere');
  });

  it('tells how it went', () => {
    expect(outcomeNote(18, 'notice', round({ sent: 15, pending: 0 }), 'done')).toEqual({ type: 'success', message: 'Đã gửi mail thông báo Khoản #18 đến 15/15 người' });
    expect(outcomeNote(18, 'notice', round({ sent: 13, skipped: 2, pending: 0 }), 'done').message).toMatch(/13\/15 người\n2 người đã trả/);
    const failed = outcomeNote(18, 'remind', round({ kind: 'remind', sent: 13, failed: 2, pending: 0, failures: [{ memberId: '3', memberName: 'Bình', error: '550', willRetry: true }] }), 'done');
    expect(failed.type).toBe('error');
    expect(failed.message).toMatch(/2 người chưa nhận được\nHệ thống sẽ tự thử lại/);
    expect(outcomeNote(18, 'notice', round({ sent: 3, pending: 12 }), 'held').message).toMatch(/hạn mức/);
    expect(outcomeNote(18, 'notice', round({ total: 0, pending: 0 }), 'done').type).toBe('info');
  });

  it('never shows a middle dot or a long dash', () => {
    const all = [
      progressNote(1, 'notice', round()).message,
      ...(['done', 'held', 'elsewhere'] as const).map((s) => outcomeNote(1, 'notice', round({ failed: 1, failures: [{ memberId: '1', memberName: 'A', error: 'x', willRetry: false }] }), s).message),
    ];
    for (const m of all) expect(m).not.toMatch(/[·—]/);
  });

  it('picks the round of one kind', () => {
    expect(roundOf([round(), round({ kind: 'remind' })], 'remind')?.kind).toBe('remind');
    expect(roundOf(undefined, 'notice')).toBeUndefined();
  });
});

describe('a mail error, said plainly', () => {
  it('names the usual causes', () => {
    expect(mailErrorText('550 5.1.1 The email account that you tried to reach does not exist')).toMatch(/không nhận được thư/);
    expect(mailErrorText('Connection timed out')).toMatch(/Không kết nối/);
    expect(mailErrorText('535 Authentication failed')).toMatch(/đăng nhập/);
    expect(mailErrorText('Daily user sending quota exceeded')).toMatch(/hạn mức/);
    expect(mailErrorText('weird')).toBe('Máy chủ mail từ chối (weird).');
    expect(mailErrorText('')).toMatch(/không gửi được/);
  });
});

it('dates a mail as the app writes times', () => {
  expect(sentAtText('2026-10-24T19:12:05+07:00')).toBe('19:12, 24/10/2026');
});
