import { foldText, vnDate, type CampaignStatus, type CampaignSummary, type MailFormat } from '@hbac/contract';

/**
 * A campaign's line under its name, as drawn (Plan BF): "Mẫu: Sự kiện · Gửi lúc 15:02 hôm nay",
 * "Mẫu: Đối tác · <why it paused>", "Mẫu: Tuyển thành viên · 14/10/2026, 3 lỗi", "Trống · Sửa lần
 * cuối 13/10". Times are the stored Vietnam wall clock, read from the text.
 */
export function campaignLine(c: Pick<CampaignSummary, 'status' | 'templateName' | 'lastSentAt' | 'updatedAt' | 'failed' | 'pausedReason'>, nowMs: number): string {
  const from = c.templateName ? `Mẫu: ${c.templateName}` : 'Trống';
  const parts = (iso: string | null) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso ?? '');
    return m ? { day: `${m[1]}-${m[2]}-${m[3]}`, dm: `${m[3]}/${m[2]}`, dmy: `${m[3]}/${m[2]}/${m[1]}`, hm: `${m[4]}:${m[5]}` } : null;
  };
  const sent = parts(c.lastSentAt);
  let note: string;
  if (c.status === 'draft') note = `Sửa lần cuối ${parts(c.updatedAt)?.dm ?? ''}`.trim();
  else if (c.status === 'paused') note = c.pausedReason || 'Đã tạm dừng';
  else if (c.status === 'sending') note = sent ? `Gửi lúc ${sent.hm} ${sent.day === vnDate(nowMs) ? 'hôm nay' : sent.dm}` : 'Đang bắt đầu gửi';
  else note = `${sent?.dmy ?? (c.failed ? 'Chưa gửi được mail nào' : 'Đã gửi')}${c.failed ? `, ${c.failed} lỗi` : ''}`;
  return `${from}. ${note}`;
}

/** People a campaign has still to send to, held or queued. */
export const leftToSend = (c: Pick<CampaignSummary, 'total' | 'sent' | 'failed'>): number => Math.max(0, c.total - c.sent - c.failed);

export type CampaignTone = 'draft' | 'sending' | 'paused' | 'done' | 'partial' | 'failed';

/**
 * A campaign's badge, read from its counts (Plan CA): one that failed for everyone used to say a
 * green "Đã gửi xong". The database has no such states: a campaign is done once nobody is left.
 */
export function campaignBadge(c: Pick<CampaignSummary, 'status' | 'sent' | 'failed'>): { label: string; tone: CampaignTone } {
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
export type CampaignFilter = CampaignStatus | 'all' | 'failed';

export function filterCampaigns(list: readonly CampaignSummary[], status: CampaignFilter, q: string): CampaignSummary[] {
  const needle = foldText(q.trim());
  return list.filter((c) => (status === 'all' || (status === 'failed' ? c.failed > 0 : c.status === status)) && (!needle || foldText(`${c.name} ${c.subject} ${c.createdByName}`).includes(needle)));
}

export function statusCounts(list: readonly CampaignSummary[]): Record<CampaignFilter, number> {
  const out: Record<CampaignFilter, number> = { all: list.length, draft: 0, sending: 0, paused: 0, done: 0, failed: 0 };
  for (const c of list) {
    out[c.status] += 1;
    if (c.failed > 0) out.failed += 1;
  }
  return out;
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
