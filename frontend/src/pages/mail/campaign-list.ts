import { MAIL_FIRST_ROUND, foldText, vnDate, type CampaignStatus, type CampaignSummary, type MailFormat } from '@hbac/contract';

/**
 * A campaign's line under its name, as drawn (Plan BF): "Mẫu: Sự kiện · Gửi lúc 15:02 hôm nay",
 * "Mẫu: Đối tác · <why it paused>", "Mẫu: Tuyển thành viên · 14/10/2026, 3 lỗi", "Trống · Sửa lần
 * cuối 13/10". Times are the stored Vietnam wall clock, read from the text.
 */
export function campaignLine(c: Pick<CampaignSummary, 'status' | 'templateName' | 'lastSentAt' | 'updatedAt' | 'failed' | 'pausedReason' | 'scheduledAt'>, nowMs: number): string {
  const from = c.templateName ? `Mẫu: ${c.templateName}` : 'Khung CLB';
  const parts = (iso: string | null) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso ?? '');
    return m ? { day: `${m[1]}-${m[2]}-${m[3]}`, dm: `${m[3]}/${m[2]}`, dmy: `${m[3]}/${m[2]}/${m[1]}`, hm: `${m[4]}:${m[5]}` } : null;
  };
  const sent = parts(c.lastSentAt);
  let note: string;
  if (isScheduled(c)) note = `Hẹn gửi lúc ${scheduleLabel(c.scheduledAt)}`;
  else if (c.status === 'draft') note = `Sửa lần cuối ${parts(c.updatedAt)?.dm ?? ''}`.trim();
  else if (c.status === 'paused') note = c.pausedReason || 'Đã tạm dừng';
  else if (c.status === 'sending') note = sent ? `Gửi lúc ${sent.hm} ${sent.day === vnDate(nowMs) ? 'hôm nay' : sent.dm}` : 'Đang bắt đầu gửi';
  else note = `${sent?.dmy ?? (c.failed ? 'Chưa gửi được mail nào' : 'Đã gửi')}${c.failed ? `, ${c.failed} lỗi` : ''}`;
  return `${from}. ${note}`;
}

/** A draft waiting to go out by itself (Plan CA). */
export const isScheduled = (c: Pick<CampaignSummary, 'status' | 'scheduledAt'>): c is Pick<CampaignSummary, 'status'> & { scheduledAt: string } => c.status === 'draft' && Boolean(c.scheduledAt);

/** "14:05, 07/11": the stored Vietnam wall clock, read from the text. */
export function scheduleLabel(iso: string | null | undefined): string {
  const m = /^\d{4}-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso ?? '');
  return m ? `${m[3]}:${m[4]}, ${m[2]}/${m[1]}` : '';
}

/** Where the dialog starts: an hour from now, on the next 5 minutes, as the day and time fields want it. */
export function defaultSchedule(nowMs: number): { day: string; time: string } {
  const step = 5 * 60_000;
  const local = new Date(Math.ceil((nowMs + 3_600_000 + 7 * 3_600_000) / step) * step).toISOString();
  return { day: local.slice(0, 10), time: local.slice(11, 16) };
}

/**
 * How long a list takes, in words (Plan CI): with this screen open, rounds follow one another at Gmail's pace, about a
 * mail a second; closed, the job sends about twenty seconds of it every minute.
 */
export function sendEstimate(total: number): string {
  if (total <= MAIL_FIRST_ROUND) return 'Mail đi ngay sau khi bấm.';
  const open = Math.max(1, Math.ceil(total / 60));
  const closed = Math.max(1, Math.ceil(total / 20));
  return `Xong trong khoảng ${open} phút nếu để màn hình này mở, khoảng ${closed} phút nếu đóng.`;
}

/** People a campaign has still to send to, held or queued. */
export const leftToSend = (c: Pick<CampaignSummary, 'total' | 'sent' | 'failed'>): number => Math.max(0, c.total - c.sent - c.failed);

export type CampaignTone = 'draft' | 'approval' | 'scheduled' | 'sending' | 'paused' | 'done' | 'partial' | 'failed';

/**
 * A campaign's badge, read from its counts (Plan CA): one that failed for everyone used to say a
 * green "Đã gửi xong". The database has no such states: a campaign is done once nobody is left.
 */
export function campaignBadge(c: Pick<CampaignSummary, 'status' | 'sent' | 'failed' | 'scheduledAt' | 'approval'>): { label: string; tone: CampaignTone } {
  // Plan CL 5: waiting for an approver, or refused, says so before anything else a draft can be.
  if (c.status === 'draft' && c.approval?.state === 'requested') return { label: 'Chờ duyệt', tone: 'approval' };
  if (isScheduled(c)) return { label: 'Hẹn giờ', tone: 'scheduled' };
  if (c.status === 'draft' && c.approval?.state === 'rejected') return { label: 'Bị từ chối', tone: 'failed' };
  if (c.status === 'draft') return { label: 'Nháp', tone: 'draft' };
  if (c.status === 'sending') return { label: 'Đang gửi', tone: 'sending' };
  if (c.status === 'paused') return { label: 'Tạm dừng', tone: 'paused' };
  if (c.failed > 0 && c.sent === 0) return { label: 'Gửi lỗi', tone: 'failed' };
  if (c.failed > 0) return { label: `Xong, ${c.failed} lỗi`, tone: 'partial' };
  return { label: 'Đã gửi xong', tone: 'done' };
}

/** What a retry did, from the campaign it answered with: on a paused campaign they wait for Gửi tiếp. */
export function retriedMessage(after: Pick<CampaignSummary, 'status' | 'pending'>, n: number): string {
  return after.status === 'paused' && after.pending === 0
    ? `Đã đưa ${n} người vào hàng chờ. Bấm Gửi tiếp để gửi.`
    : `Đang gửi lại ${n} người`;
}

/** The campaign list's filter (Plan AW): every status, one, or those with failures whatever their status (Plan CA). */
export type CampaignFilter = CampaignStatus | 'all' | 'failed' | 'scheduled' | 'approval';

/** Plan CL 5: a draft waiting for an approver. */
export const awaitingApproval = (c: Pick<CampaignSummary, 'status' | 'approval'>): boolean => c.status === 'draft' && c.approval?.state === 'requested';

export function filterCampaigns(list: readonly CampaignSummary[], status: CampaignFilter, q: string): CampaignSummary[] {
  const needle = foldText(q.trim());
  const matches = (c: CampaignSummary): boolean => {
    if (status === 'all') return true;
    if (status === 'failed') return c.failed > 0;
    if (status === 'scheduled') return isScheduled(c);
    if (status === 'approval') return awaitingApproval(c);
    // A draft waiting for its hour (or for an approver) is under Hẹn giờ (Chờ duyệt), not among those still being written.
    return c.status === status && !isScheduled(c) && !awaitingApproval(c);
  };
  return list.filter((c) => matches(c) && (!needle || foldText(`${c.name} ${c.subject} ${c.createdByName}`).includes(needle)));
}

export function statusCounts(list: readonly CampaignSummary[]): Record<CampaignFilter, number> {
  const out: Record<CampaignFilter, number> = { all: list.length, draft: 0, approval: 0, scheduled: 0, sending: 0, paused: 0, done: 0, failed: 0 };
  for (const c of list) {
    out[awaitingApproval(c) ? 'approval' : isScheduled(c) ? 'scheduled' : c.status] += 1;
    if (c.failed > 0) out.failed += 1;
  }
  return out;
}

/** What wants a look in the hub's first part (Plan CR): waiting for an approver, scheduled, sending, paused, failed. */
const ATTENTION: ReadonlySet<CampaignTone> = new Set(['approval', 'scheduled', 'sending', 'paused', 'partial', 'failed']);
/** How many campaigns "Cần để ý" shows as cards before the rest join the list. */
export const ATTENTION_CARDS = 6;

/**
 * Gửi mail's first part when nothing is filtered (Plan CR, as Bài viết shows what waits to go out): the campaigns
 * that want a look, in the list's order, at most ATTENTION_CARDS; `rest` is everything else, so none is shown twice.
 */
export function splitAttention<T extends Pick<CampaignSummary, 'id' | 'status' | 'sent' | 'failed' | 'scheduledAt' | 'approval'>>(list: readonly T[]): { attention: T[]; rest: T[] } {
  const attention = list.filter((c) => ATTENTION.has(campaignBadge(c).tone)).slice(0, ATTENTION_CARDS);
  const taken = new Set(attention.map((c) => c.id));
  return { attention, rest: list.filter((c) => !taken.has(c.id)) };
}

/** The first words of a Markdown body as plain text, for a template's card. */
export function excerpt(markdown: string, max = 120): string {
  const text = markdown
    .replace(/\{\{\s*([^}]+?)\s*\}\}/g, '[$1]')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^:::\w*\s*$/gm, '')
    // Tables: the separator row goes, the cells' bars become spaces.
    .replace(/^\s*\|?\s*:?-{3,}.*$/gm, '')
    .replace(/\|/g, ' ')
    .replace(/^[#>\-*+|]+\s*|[*_`~]/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** A card's few words of a mail, whatever it is written in (Plan AY): an HTML mail's words, not its code. */
export function mailExcerpt(body: string, format: MailFormat, max = 120): string {
  if (format !== 'html') return excerpt(body, max);
  const text = String(body ?? '')
    .replace(/<(head|style|script|title)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\{\{\s*([^}]+?)\s*\}\}/g, '[$1]')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}
