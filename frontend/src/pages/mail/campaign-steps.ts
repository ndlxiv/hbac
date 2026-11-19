/**
 * A draft campaign, one step at a time (Plan CE C): each step its own screen, the step in the address so Back goes
 * back a step, and a step whose earlier ones are not done never shown. Before this, the three "steps" were anchors
 * on one 1,524 px page with 19 buttons, and the mail showed twice side by side. Pure, tested.
 */

export type StepKey = 'template' | 'recipients' | 'content' | 'review' | 'send';

export const CAMPAIGN_STEPS: ReadonlyArray<{ n: number; key: StepKey; label: string }> = [
  { n: 1, key: 'template', label: 'Mẫu' },
  { n: 2, key: 'recipients', label: 'Người nhận' },
  { n: 3, key: 'content', label: 'Nội dung' },
  { n: 4, key: 'review', label: 'Xem lại' },
  { n: 5, key: 'send', label: 'Gửi' },
];
export const LAST_STEP = CAMPAIGN_STEPS.length;

export interface StepInput {
  name: string;
  total: number;
  subject: string;
  body: string;
  /** Variables the mail uses that the list has no column for. */
  missing: readonly string[];
}

/** Why one cannot go on from step `n`, in words for the bar at the bottom; null when one can. */
export function stepProblem(n: number, s: StepInput): string | null {
  if (n === 1 && !s.name.trim()) return 'Đặt tên cho đợt gửi để đi tiếp';
  if (n === 2 && s.total === 0) return 'Nạp danh sách người nhận để đi tiếp';
  if (n === 3) {
    if (!s.subject.trim()) return 'Viết tiêu đề mail để đi tiếp';
    if (!s.body.trim()) return 'Viết nội dung mail để đi tiếp';
    if (s.missing.length) return `Danh sách không có cột ${s.missing.map((m) => `{{${m}}}`).join(', ')}: sửa biến hoặc nạp lại danh sách`;
  }
  return null;
}

/** Whether step `n` may be shown: every step before it is done. */
export function reachable(n: number, s: StepInput): boolean {
  if (n < 1 || n > LAST_STEP) return false;
  for (let i = 1; i < n; i += 1) if (stepProblem(i, s) !== null) return false;
  return true;
}

/**
 * The step to show: the one asked for when it may be shown; otherwise the first not done. A draft opened with no
 * step goes to the first not done, or to Xem lại once everything is written (what one comes back to check).
 */
export function currentStep(asked: number | null, s: StepInput): number {
  if (asked !== null && Number.isInteger(asked) && reachable(asked, s)) return asked;
  for (let i = 1; i <= 3; i += 1) if (stepProblem(i, s) !== null) return i;
  return 4;
}

/** The step from the address (`?step=3`), or null. */
export function stepFromParam(v: string | null): number | null {
  if (!v || !/^\d$/.test(v)) return null;
  const n = Number(v);
  return n >= 1 && n <= LAST_STEP ? n : null;
}
