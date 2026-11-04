/**
 * Opening a bank's own app with a transfer ready (Plan BZ, VietQR's deeplink service): on a phone the QR
 * is on the very screen that would have to scan it. Pure, so tested.
 *
 * The list is VietQR's (api.vietqr.io/v2/{android,ios}-app-deeplinks, read 05/11/2026), the most used
 * first. `autofill` means the app takes the account, amount and content from the link; any other only
 * opens, and the member pastes what the dialog offers to copy. New apps gain autofill over time: read
 * the list again now and then.
 */
export interface BankApp {
  id: string;
  name: string;
  autofill: boolean;
}

export const BANK_APPS: BankApp[] = [
  { id: 'mb', name: 'MB Bank', autofill: true },
  { id: 'icb', name: 'VietinBank iPay', autofill: true },
  { id: 'bidv', name: 'BIDV SmartBanking', autofill: true },
  { id: 'ocb', name: 'OCB OMNI', autofill: true },
  { id: 'acb', name: 'ACB ONE', autofill: true },
  { id: 'vcb', name: 'VCB Digibank', autofill: false },
  { id: 'tcb', name: 'Techcombank Mobile', autofill: false },
  { id: 'vpb', name: 'VPBank NEO', autofill: false },
  { id: 'vba', name: 'Agribank Plus', autofill: false },
  { id: 'cake', name: 'CAKE', autofill: false },
  { id: 'tpb', name: 'TPBank Mobile', autofill: false },
  { id: 'lpb', name: 'LPBank', autofill: false },
  { id: 'timo', name: 'Timo', autofill: false },
  { id: 'vib', name: 'MyVIB', autofill: false },
  { id: 'hdb', name: 'HDBank', autofill: false },
  { id: 'shb', name: 'SHB SAHA', autofill: false },
  { id: 'seab', name: 'SeAMobile', autofill: false },
  { id: 'shbvn', name: 'Shinhan SOL Việt Nam', autofill: false },
  { id: 'scb', name: 'SCB Mobile Banking', autofill: false },
  { id: 'abb', name: 'ABBank', autofill: false },
  { id: 'eib', name: 'Eximbank EDigi', autofill: false },
  { id: 'pvcb', name: 'PVConnect', autofill: false },
  { id: 'nab', name: 'Nam A Bank', autofill: false },
  { id: 'coopbank', name: 'Co-opBank', autofill: false },
  { id: 'wvn', name: 'Woori WON Vietnam', autofill: false },
  { id: 'klb', name: 'KienlongBank Plus', autofill: false },
  { id: 'bvb', name: 'BAOVIET Smart', autofill: false },
  { id: 'vab', name: 'Vietbank Digital Plus', autofill: false },
  { id: 'ncb', name: 'NCB iziMobile', autofill: false },
  { id: 'oceanbank', name: 'Ocean Bank', autofill: false },
  { id: 'pbvn', name: 'PB engage VN', autofill: false },
  { id: 'sgicb', name: 'SAIGONBANK Smart Banking', autofill: false },
  { id: 'cimb', name: 'Octo by CIMB', autofill: false },
];

/** Our bank codes (Cài đặt, Ngân hàng) where VietQR's own name differs; the others are the same in lower case. */
const VIETQR_CODE: Record<string, string> = { VTB: 'icb', AGB: 'vba' };

export const vietQrCode = (bankCode: string) => VIETQR_CODE[bankCode] ?? bankCode.toLowerCase();

/** The app of a bank in our list, if VietQR has one. */
export const appOfBank = (bankCode: string | null | undefined): BankApp | undefined =>
  bankCode ? BANK_APPS.find((a) => a.id === vietQrCode(bankCode)) : undefined;

export interface Transfer {
  bankCode: string;
  bankNumber: string;
  bankOwner: string;
  amount: number;
  content: string;
}

/** The link that opens `app` with this transfer; `back` is where VietQR sends the member afterwards. */
export function bankAppLink(app: string, t: Transfer, back: string): string {
  const q = new URLSearchParams({
    app,
    ba: `${t.bankNumber}@${vietQrCode(t.bankCode)}`,
    am: String(Math.max(0, Math.round(t.amount))),
    tn: t.content,
    url: back,
  });
  if (t.bankOwner) q.set('bn', t.bankOwner);
  return `https://dl.vietqr.io/pay?${q.toString()}`;
}

/** The app to offer first: the one used last, else the member's own bank's. None: they choose. */
export function preferredApp(lastUsed: string | null, ownBankCode: string | null | undefined): BankApp | undefined {
  return BANK_APPS.find((a) => a.id === lastUsed) ?? appOfBank(ownBankCode);
}

/** The list with the app offered first on top, then VietQR's order. */
export function appsInOrder(first: BankApp | undefined): BankApp[] {
  return first ? [first, ...BANK_APPS.filter((a) => a.id !== first.id)] : BANK_APPS;
}

/** The QR as a picture a canvas may read: the service answers `.png` with a redirect to `.svg`, and only the latter allows it. */
export const qrImageForCanvas = (qrUrl: string) => qrUrl.replace(/\.png(\?|$)/, '.svg$1');
