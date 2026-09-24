/** Strips Vietnamese diacritics — bank transfer memos must be plain ASCII. */
export function removeVietnamese(str: string): string {
  return String(str ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

/** Transfer memo the payer types, e.g. "HBAC 12 AN". */
export function transferContent(clubName: string, billId: number, memberName: string): string {
  const lastWord = removeVietnamese(memberName).trim().split(/\s+/).pop() ?? '';
  return `${removeVietnamese(clubName)} ${billId} ${lastWord}`.toUpperCase().slice(0, 40);
}

/**
 * VietQR image URL for a transfer into the payer's account.
 *
 * Returns '' when the payer has not filled in their bank details — the UI
 * renders the rest of the card and simply omits the QR, rather than showing a
 * broken image.
 */
export function vietQrUrl(
  bank: { bankCode: string; bankNumber: string; bankOwner: string },
  amount: number,
  content: string,
): string {
  if (!bank.bankCode || !bank.bankNumber) return '';
  const params = new URLSearchParams({
    amount: String(Math.max(0, Math.round(amount))),
    addInfo: content,
    accountName: removeVietnamese(bank.bankOwner || ''),
  });
  return `https://img.vietqr.io/image/${encodeURIComponent(bank.bankCode)}-${encodeURIComponent(bank.bankNumber)}-compact2.png?${params}`;
}
