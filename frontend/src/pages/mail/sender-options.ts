import { mailAccountName, type MailAccountBudget, type MailAccountNo } from '@hbac/contract';

/**
 * The choices of "Gửi từ" on a campaign or a template (Plan CN 7), so the club can move between its mail accounts
 * knowing what each can do now: its address, what it has left in 24 hours, or why it cannot send.
 */
export interface SenderOption {
  /** '' for Tự động. */
  value: string;
  label: string;
  disabled: boolean;
}

/** An account's name by its place in the club's order (the budget lists them in it), or by number when it is not set up. */
const nameOf = (accounts: readonly MailAccountBudget[], n: MailAccountNo): string => {
  const at = accounts.findIndex((a) => a.account === n);
  return at < 0 ? `Tài khoản số ${n}` : mailAccountName(at, accounts.length);
};

const when = (iso: string) =>
  new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

/** What an account can do now, in a few words. */
export function accountState(a: MailAccountBudget): string {
  if (a.enabled === false) return 'đang tắt';
  if (a.paused) return 'tạm nghỉ một giờ';
  if (a.left === 0) return a.freeAt ? `hết lượt, có lại từ ${when(a.freeAt)}` : 'hết lượt';
  return `còn ${a.left} lượt`;
}

export function senderOptions(accounts: readonly MailAccountBudget[], chosen: MailAccountNo | null): SenderOption[] {
  const left = accounts.reduce((n, a) => n + a.left, 0);
  const auto: SenderOption = {
    value: '',
    label: accounts.length > 1 ? `Tự động: tài khoản chính trước, hết lượt thì sang dự phòng (còn ${left} lượt)` : `Tài khoản gửi của CLB (còn ${left} lượt)`,
    disabled: false,
  };
  const set = accounts.map((a): SenderOption => ({ value: String(a.account), label: `${nameOf(accounts, a.account)}: ${a.address} (${accountState(a)})`, disabled: a.enabled === false }));
  // An account the campaign names that is not set up stays shown, so the choice on screen is the one that is saved.
  const missing = chosen && !accounts.some((a) => a.account === chosen) ? [{ value: String(chosen), label: `${nameOf(accounts, chosen)}: chưa cài`, disabled: true }] : [];
  return [auto, ...set, ...missing];
}

/** Why the chosen account cannot send now, said so the person knows what to do; null when it can. */
export function senderProblem(accounts: readonly MailAccountBudget[], chosen: MailAccountNo | null): string | null {
  if (!chosen && accounts.length > 0 && accounts.every((a) => a.enabled === false)) return 'Mọi tài khoản gửi đang tắt. Bật một tài khoản ở Cài đặt → Email.';
  if (!chosen) return accounts.length === 0 ? 'Chưa cài tài khoản gửi nào. Cài ở Cài đặt → Email.' : null;
  const a = accounts.find((x) => x.account === chosen);
  if (!a) return `${nameOf(accounts, chosen)} chưa được cài. Cài ở Cài đặt → Email, hoặc chọn Tự động.`;
  if (a.enabled === false) return `${nameOf(accounts, chosen)} đang tắt. Bật ở Cài đặt → Email hoặc chọn tài khoản khác.`;
  if (a.paused || a.left === 0) return `${nameOf(accounts, chosen)} ${accountState(a)}. Chọn Tự động để gửi từ tài khoản khác.`;
  return null;
}
