import { vnDate } from '@hbac/contract';

/**
 * When a member said they had transferred, as Duyệt reads it (canvas): "09:12 hôm nay",
 * "hôm qua 21:05", "15/10, 10:02"; a phone's shorter "09:12", "hôm qua", "15/10". The time is
 * the stored Vietnam wall clock (`vnIso`), read from the text. Empty for a claim with no time.
 */
export function claimedWhen(iso: string | null | undefined, nowMs: number, short = false): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso ?? '');
  if (!m) return '';
  const day = `${m[1]}-${m[2]}-${m[3]}`;
  const hm = `${m[4]}:${m[5]}`;
  if (day === vnDate(nowMs)) return short ? hm : `${hm} hôm nay`;
  if (day === vnDate(nowMs - 86_400_000)) return short ? 'hôm qua' : `hôm qua ${hm}`;
  return short ? `${m[3]}/${m[2]}` : `${m[3]}/${m[2]}, ${hm}`;
}
