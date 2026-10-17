import { timeAgo } from '../../lib/time-ago';

/**
 * How long ago a document changed, as drawn (Plan BF): "2 ngày trước", "1 tuần trước", "1 tháng
 * trước". Documents change seldom, so weeks and months read better than a date.
 */
export function updatedAgo(iso: string, now: number = Date.now()): string {
  const days = Math.floor((now - new Date(iso).getTime()) / 86_400_000);
  if (!Number.isFinite(days) || days < 7) return timeAgo(iso, now).toLowerCase();
  if (days < 30) return `${Math.floor(days / 7)} tuần trước`;
  if (days < 365) return `${Math.floor(days / 30)} tháng trước`;
  return `${Math.floor(days / 365)} năm trước`;
}
