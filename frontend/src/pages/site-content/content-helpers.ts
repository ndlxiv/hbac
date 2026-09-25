import { registrationState, vnDayMonth, vnTime, type RecruitmentContent } from '@hbac/contract';

/** Returns a copy with item `i` moved one place up (-1) or down (+1); out-of-range is a no-op. */
export function moveItem<T>(items: readonly T[], i: number, dir: -1 | 1): T[] {
  const j = i + dir;
  if (i < 0 || i >= items.length || j < 0 || j >= items.length) return [...items];
  const out = [...items];
  [out[i], out[j]] = [out[j]!, out[i]!];
  return out;
}

export function replaceItem<T>(items: readonly T[], i: number, patch: Partial<T>): T[] {
  return items.map((it, k) => (k === i ? { ...it, ...patch } : it));
}

export function removeItem<T>(items: readonly T[], i: number): T[] {
  return items.filter((_, k) => k !== i);
}

/** "còn 3 ngày" / "còn 5 giờ" / "còn dưới 1 giờ", rounded to the nearest unit. */
export function remaining(ms: number): string {
  if (ms >= 86_400_000) return `còn ${Math.round(ms / 86_400_000)} ngày`;
  if (ms >= 3_600_000) return `còn ${Math.round(ms / 3_600_000)} giờ`;
  return 'còn dưới 1 giờ';
}

/**
 * One line telling the editor what visitors see right now, e.g.
 * "Đang nhận đơn · còn 3 ngày". The point is to catch "I turned it on but the
 * dates are last year's" before a visitor does.
 */
export function recruitmentStatus(r: Pick<RecruitmentContent, 'enabled' | 'opensAt' | 'closesAt'>, now: number): {
  tone: 'off' | 'waiting' | 'open' | 'closed';
  text: string;
} {
  if (!r.enabled) return { tone: 'off', text: 'Đang tắt — mục Tuyển thành viên không hiện trên trang chủ' };
  const state = registrationState(r.opensAt, r.closesAt, now);
  if (state === 'before') {
    return { tone: 'waiting', text: `Đang bật · chưa mở đơn, mở từ ${vnDayMonth(r.opensAt)} (${remaining(vnTime(r.opensAt) - now)})` };
  }
  if (state === 'open') {
    const left = remaining(vnTime(r.closesAt) - now);
    return { tone: 'open', text: `Đang nhận đơn · ${left}, hạn ${vnDayMonth(r.closesAt)} lúc ${r.closesAt.slice(11)}` };
  }
  return { tone: 'closed', text: `Đang bật · đã đóng đơn từ ${vnDayMonth(r.closesAt)}. Hết mùa thì nên tắt.` };
}
