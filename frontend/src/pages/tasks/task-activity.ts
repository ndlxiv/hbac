import type { TaskActivity } from '@hbac/contract';

/**
 * The task timeline, made easier to read (Plan AT 3). Pure, so it is tested
 * without rendering.
 */

export interface TimelineLine {
  a: TaskActivity;
  /**
   * The same person's comment right after their own: drawn under their name,
   * without it again. Someone else's comment, or any event, in between brings the
   * name back (decided 01/10/2026, as in a chat).
   */
  continued: boolean;
}

export function groupActivity(list: readonly TaskActivity[]): TimelineLine[] {
  return list.map((a, i) => {
    const prev = list[i - 1];
    return { a, continued: a.kind === 'comment' && prev?.kind === 'comment' && prev.by.memberId === a.by.memberId };
  });
}

/** A comment of mine on its way: shown at once, until the server's own line for it arrives. */
export interface PendingComment {
  key: number;
  body: string;
  failed: boolean;
  /** The newest timeline id when it was sent: its confirmed line comes after this. */
  after: number;
}

/**
 * The pending comments still to draw: one whose confirmed line is already in
 * the timeline (mine, same text, newer than when it was sent) is left out, in
 * the same render that draws that line, so the swap never shows two copies or
 * a gap. Each confirmed line stands for one pending comment only.
 */
export function unconfirmed(activity: readonly TaskActivity[], pending: readonly PendingComment[], me: string): PendingComment[] {
  const used = new Set<number>();
  return pending.filter((p) => {
    if (p.failed) return true;
    const hit = activity.find((a) => !used.has(a.id) && a.kind === 'comment' && a.by.memberId === me && a.body === p.body && a.id > p.after);
    if (!hit) return true;
    used.add(hit.id);
    return false;
  });
}

const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' });
const CLOCK = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false });

/** 'YYYY-MM-DD' of an instant, in Vietnam. */
const vnDay = (d: Date) => DAY.format(d);

/**
 * When something happened, as people say it: "11:41" today, "Hôm qua 11:41",
 * "30/09, 11:41" this year, "30/09/2025, 11:41" before. Vietnam time, whatever
 * the device's zone.
 */
export function activityTime(iso: string, now: Date = new Date()): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  const clock = CLOCK.format(at);
  const day = vnDay(at);
  if (day === vnDay(now)) return clock;
  if (day === vnDay(new Date(now.getTime() - 24 * 3600 * 1000))) return `Hôm qua ${clock}`;
  const [y, m, d] = day.split('-');
  return y === vnDay(now).slice(0, 4) ? `${d}/${m}, ${clock}` : `${d}/${m}/${y}, ${clock}`;
}

/** A comment being typed survives closing the task, per member and task, for the tab's life. */
export const draftKey = (memberId: string, taskId: number) => `hbac-task-draft:${memberId}:${taskId}`;

export function readDraft(storage: Pick<Storage, 'getItem'> | null, key: string): string {
  try {
    return storage?.getItem(key) ?? '';
  } catch {
    return '';
  }
}

export function writeDraft(storage: Pick<Storage, 'setItem' | 'removeItem'> | null, key: string, text: string): void {
  try {
    if (text.trim()) storage?.setItem(key, text);
    else storage?.removeItem(key);
  } catch {
    // Private mode or full storage: the draft simply is not kept.
  }
}
