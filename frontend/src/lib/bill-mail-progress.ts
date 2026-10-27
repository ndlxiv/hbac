import type { BillMailKind, BillMailRound } from '@hbac/contract';

/**
 * What a screen says while it sends a bill's mail in rounds, and when it stops (Plan BM). Pure, so
 * tested: the server owns the queue; the screen only shows how far it has got.
 */

const LABEL: Record<BillMailKind, string> = { notice: 'thông báo', remind: 'nhắc thanh toán' };

export const mailLabel = (kind: BillMailKind) => LABEL[kind];

/** Rows that have had their turn: sent, failed or skipped. */
const handled = (r: BillMailRound) => r.sent + r.failed + r.skipped;

export function progressNote(billId: number, kind: BillMailKind, r: BillMailRound | undefined): { message: string; progress: number } {
  if (!r || r.total === 0) return { message: `Đang gửi mail ${LABEL[kind]} Khoản #${billId}\nCó thể làm việc khác, hệ thống vẫn gửi tiếp.`, progress: 0 };
  return {
    message: `Đang gửi mail ${LABEL[kind]} Khoản #${billId}: ${handled(r)}/${r.total}\nCó thể làm việc khác, hệ thống vẫn gửi tiếp.`,
    progress: handled(r) / r.total,
  };
}

/**
 * Another round, or stop: stop when nothing is left to send, when the account's limit holds the
 * queue, or when two rounds in a row moved nothing (another run holds the rows; the system finishes).
 */
export function nextStep(r: BillMailRound | undefined, before: BillMailRound | undefined, idleRounds: number): 'again' | 'done' | 'held' | 'elsewhere' {
  if (!r || r.pending === 0) return 'done';
  if (r.paused) return 'held';
  const moved = !before || handled(r) > handled(before);
  if (!moved && idleRounds >= 1) return 'elsewhere';
  return 'again';
}

/** How it went, in the same note: success, or what is left and what happens to it. */
export function outcomeNote(
  billId: number,
  kind: BillMailKind,
  r: BillMailRound | undefined,
  step: 'done' | 'held' | 'elsewhere',
): { type: 'success' | 'error' | 'info'; message: string } {
  const label = LABEL[kind];
  if (!r || r.total === 0) return { type: 'info', message: `Khoản #${billId} không có ai cần gửi mail ${label}.` };
  if (step === 'held') {
    return { type: 'info', message: `Khoản #${billId}: đã gửi ${r.sent}/${r.total} mail ${label}\nĐã chạm hạn mức gửi của tài khoản, phần còn lại hệ thống tự gửi sau.` };
  }
  if (step === 'elsewhere') {
    return { type: 'info', message: `Mail ${label} Khoản #${billId} đang được hệ thống gửi nốt\nKết quả hiện trên khoản.` };
  }
  if (r.failed > 0) {
    const retry = r.failures.some((f) => f.willRetry);
    return {
      type: 'error',
      message: `Khoản #${billId}: đã gửi ${r.sent}/${r.total} mail ${label}, ${r.failed} người chưa nhận được\n${retry ? 'Hệ thống sẽ tự thử lại. Mở khoản để xem lý do.' : 'Mở khoản để xem lý do và gửi lại.'}`,
    };
  }
  const skipped = r.skipped > 0 ? `\n${r.skipped} người đã trả hoặc không cần gửi nữa.` : '';
  return { type: 'success', message: `Đã gửi mail ${label} Khoản #${billId} đến ${r.sent}/${r.total} người${skipped}` };
}

/** The round of one kind out of a bill's mail. */
export const roundOf = (rounds: BillMailRound[] | undefined, kind: BillMailKind) => rounds?.find((r) => r.kind === kind);

/** A mail server's answer, said plainly; the server's own words follow in brackets when they add something. */
export function mailErrorText(raw: string): string {
  const e = raw.trim();
  if (!e) return 'Máy chủ mail không gửi được.';
  if (/MAIL_REDIRECT_TO|staging/i.test(e)) return 'Bản thử chưa đặt địa chỉ nhận mail.';
  if (/quota|limit|too many|rate/i.test(e)) return 'Đã chạm hạn mức gửi của tài khoản.';
  if (/\b55[0-3]\b|5\.1\.[0-9]|no such user|does not exist|unknown user|user unknown|mailbox unavailable|invalid (recipient|address)/i.test(e)) {
    return 'Địa chỉ email không nhận được thư (có thể sai hoặc không còn dùng).';
  }
  if (/timed? ?out|timeout|ECONN|socket|network|connect/i.test(e)) return 'Không kết nối được máy chủ mail, hệ thống sẽ thử lại.';
  if (/auth|login|password|credential|535/i.test(e)) return 'Tài khoản gửi mail bị từ chối đăng nhập (Cài đặt, Email).';
  return `Máy chủ mail từ chối (${e.slice(0, 120)}).`;
}

/** An instant the API sends ('2026-10-24T19:12:05+07:00') as "19:12, 24/10/2026", read from the string itself. */
export function sentAtText(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/.exec(iso);
  return m ? `${m[4]}, ${m[3]}/${m[2]}/${m[1]}` : iso;
}
