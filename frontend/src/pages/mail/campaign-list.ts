import { foldText, type CampaignStatus, type CampaignSummary, type MailFormat } from '@hbac/contract';

/** The campaign list's filter (Plan AW): every status, or one. */
export type CampaignFilter = CampaignStatus | 'all';

export function filterCampaigns(list: readonly CampaignSummary[], status: CampaignFilter, q: string): CampaignSummary[] {
  const needle = foldText(q.trim());
  return list.filter((c) => (status === 'all' || c.status === status) && (!needle || foldText(`${c.name} ${c.subject} ${c.createdByName}`).includes(needle)));
}

export function statusCounts(list: readonly CampaignSummary[]): Record<CampaignFilter, number> {
  const out: Record<CampaignFilter, number> = { all: list.length, draft: 0, sending: 0, paused: 0, done: 0 };
  for (const c of list) out[c.status] += 1;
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
