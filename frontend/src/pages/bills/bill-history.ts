import type { BillTimelineEntry } from '@hbac/contract';

/**
 * The khoản's history as it is read (Plan CP 1, after GitHub, Linear and Stripe): newest first, under a heading per
 * day, each line a dot and a verb in the colour of what was done, the people in bold. Consecutive lines of the same
 * kind, by the same person, on the same day merge into one ("6 người báo đã thanh toán"), so a busy day reads at a
 * glance. Pure, so the merging is tested without rendering.
 */
export type HistoryTone = 'good' | 'warn' | 'bad' | 'plain';

export interface HistoryLine {
  key: string;
  kind: BillTimelineEntry['kind'];
  tone: HistoryTone;
  /** Bold, before the verb: who did it (or who reported, for a payment reported). */
  who: string[];
  verb: string;
  /** Bold, after the verb: whose share it was. */
  whom: string[];
  /** Their member ids, index for index (null when unknown), so each name opens the profile (Plan CX). */
  whoIds: Array<string | null>;
  whomIds: Array<string | null>;
  note?: string;
  /** "02:21", or null for a step known only by its day. */
  time: string | null;
}

export interface HistoryDay {
  label: string;
  lines: HistoryLine[];
}

const TONE: Record<BillTimelineEntry['kind'], HistoryTone> = {
  created: 'plain', edited: 'plain',
  approved: 'good', confirmed: 'good', recorded: 'good', reimbursed: 'good',
  claimed: 'warn',
  rejected: 'bad', refused: 'bad', revoked: 'bad', cancelled: 'bad',
};

/** The verb, and what is said when nobody is named (an old khoản, a step filled in from the state). */
const VERB: Record<BillTimelineEntry['kind'], [string, string]> = {
  created: ['tạo khoản', 'Khoản được tạo'],
  approved: ['duyệt khoản', 'Khoản được duyệt'],
  rejected: ['từ chối khoản', 'Khoản bị từ chối'],
  claimed: ['báo đã thanh toán', 'Có người báo đã thanh toán'],
  confirmed: ['xác nhận đã nhận tiền của', 'Đã xác nhận tiền của'],
  refused: ['chưa nhận được tiền của', 'Chưa nhận được tiền của'],
  recorded: ['ghi đã nhận tiền của', 'Đã ghi nhận tiền của'],
  revoked: ['thu hồi xác nhận của', 'Thu hồi xác nhận của'],
  edited: ['sửa khoản', 'Khoản được sửa'],
  reimbursed: ['hoàn tiền từ quỹ', 'Đã hoàn tiền từ quỹ'],
  cancelled: ['huỷ khoản', 'Khoản bị huỷ'],
};

const parts = (at: string) => /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(at);

function dayLabel(day: string, today: string): string {
  if (day === today) return 'Hôm nay';
  const t = new Date(`${today}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() - 1);
  if (day === t.toISOString().slice(0, 10)) return 'Hôm qua';
  const [y, m, d] = day.split('-');
  return y === today.slice(0, 4) ? `${d}/${m}` : `${d}/${m}/${y}`;
}

function lineOf(e: BillTimelineEntry, i: number): HistoryLine {
  const [verb, alone] = VERB[e.kind];
  const m = parts(e.at);
  const time = !m || e.day || !m[4] ? null : `${m[4]}:${m[5]}`;
  const subject = e.subjectName ? [e.subjectName] : [];
  const subjectIds = e.subjectName ? [e.subjectId ?? null] : [];
  const base = { key: `${e.kind}-${i}`, kind: e.kind, tone: TONE[e.kind], time, ...(e.note ? { note: e.note } : {}) };
  if (e.kind === 'claimed') return { ...base, who: subject, whoIds: subjectIds, verb: subject.length ? verb : alone, whom: [], whomIds: [] };
  if (!e.byName) return { ...base, who: [], whoIds: [], verb: alone, whom: subject, whomIds: subjectIds };
  return { ...base, who: [e.byName], whoIds: [e.byId ?? null], verb, whom: subject, whomIds: subjectIds };
}

/** May `b` join `a`: same kind, same doer, no reason on either (a reason is said once, by its own line). */
const joins = (a: HistoryLine, b: HistoryLine) =>
  a.kind === b.kind && !a.note && !b.note && (a.kind === 'claimed' ? a.whom.length === 0 : a.who.join() === b.who.join()) && (a.kind === 'claimed' || a.whom.length > 0);

/** `today` is the Vietnam calendar day, YYYY-MM-DD. */
export function historyDays(entries: readonly BillTimelineEntry[], today: string): HistoryDay[] {
  const sorted = entries.map((e, i) => ({ e, i })).sort((a, b) => b.e.at.slice(0, 16).localeCompare(a.e.at.slice(0, 16)) || b.i - a.i);
  const days: HistoryDay[] = [];
  for (const { e, i } of sorted) {
    const label = dayLabel(e.at.slice(0, 10), today);
    let day = days[days.length - 1];
    if (!day || day.label !== label) days.push((day = { label, lines: [] }));
    const line = lineOf(e, i);
    const last = day.lines[day.lines.length - 1];
    if (last && joins(last, line)) {
      // The newest stays first and keeps its time; the people gather in the order they acted, newest first.
      if (line.kind === 'claimed') {
        last.who = [...last.who, ...line.who];
        last.whoIds = [...last.whoIds, ...line.whoIds];
      } else {
        last.whom = [...last.whom, ...line.whom];
        last.whomIds = [...last.whomIds, ...line.whomIds];
      }
      continue;
    }
    day.lines.push(line);
  }
  return days;
}
