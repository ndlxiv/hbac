import type { TaskActivity } from '@hbac/contract';

/**
 * The task timeline, made easier to read (Plan AT 3). Pure, so it is tested
 * without rendering.
 */

/** Comments from one person this close together read as one message. */
export const GROUP_GAP_MS = 5 * 60 * 1000;

export interface TimelineLine {
  a: TaskActivity;
  /** Same person's comment right after their last one: drawn without name and face again. */
  continued: boolean;
}

export function groupActivity(list: readonly TaskActivity[]): TimelineLine[] {
  return list.map((a, i) => {
    const prev = list[i - 1];
    const continued =
      a.kind === 'comment' &&
      prev?.kind === 'comment' &&
      prev.by.memberId === a.by.memberId &&
      Math.abs(Date.parse(a.at) - Date.parse(prev.at)) <= GROUP_GAP_MS;
    return { a, continued };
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
