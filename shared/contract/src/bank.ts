/**
 * Whether a member's bank details are enough to be paid through a VietQR code:
 * a bank, an account number (digits, or the letters of an alias account, 4 to
 * 30 once spaces, dots and dashes are dropped: the rule sanitizeMemberBank
 * saves with) and the owner's name.
 *
 * Creating a bill needs it, for its creator and its payer, because every
 * transfer on the bill goes into the payer's account (decided 28/09/2026).
 * Shared so the server refuses exactly what the screen locks.
 */
export function bankComplete(m: { bankCode?: string | null; bankNumber?: string | null; bankOwner?: string | null } | null | undefined): boolean {
  if (!m) return false;
  const number = String(m.bankNumber ?? '').replace(/[\s.-]/g, '').toUpperCase();
  return String(m.bankCode ?? '').trim() !== '' && /^[A-Z0-9]{4,30}$/.test(number) && String(m.bankOwner ?? '').trim() !== '';
}
