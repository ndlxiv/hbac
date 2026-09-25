/**
 * "5 phút trước"-style age of a timestamp, for notification lists.
 *
 * Past a week it switches to a date: "3 tuần trước" is harder to place than
 * "04/09".
 */
export function timeAgo(iso: string, now: number = Date.now()): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return '';
  const s = Math.max(0, Math.floor((now - then) / 1000));
  if (s < 60) return 'Vừa xong';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} phút trước`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} giờ trước`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d} ngày trước`;
  const date = new Date(then);
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return date.getFullYear() === new Date(now).getFullYear() ? `${dd}/${mm}` : `${dd}/${mm}/${date.getFullYear()}`;
}
