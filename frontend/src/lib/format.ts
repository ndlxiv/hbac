import { formatMoney } from '@hbac/contract';
/** Vietnamese đồng, e.g. 1250000 -> "1.250.000đ". */
/** Money as everywhere else writes it (Plan BE): "100.000 đ". */
export const formatCurrency = (n: number): string => formatMoney(n);

/** Copies text, reporting success so the caller can toast appropriately. */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(String(text));
    return true;
  } catch {
    return false;
  }
}

/** A Vietnam wall-clock string 'YYYY-MM-DDTHH:mm' as "19:00, 01/10/2026", read from the string itself. */
export function wallTime(s: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})$/.exec(s);
  return m ? `${m[4]}, ${m[3]}/${m[2]}/${m[1]}` : s;
}

/** An ISO instant as Vietnam "HH:mm dd/MM". */
export function vnClock(iso: string): string {
  return new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
}

/** A calendar day 'YYYY-MM-DD' (or a stored 'YYYY-MM-DD HH:MM:SS') as "17/10/2026", read from the string itself. */
export function dayVN(s: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s ?? ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(s ?? '');
}
