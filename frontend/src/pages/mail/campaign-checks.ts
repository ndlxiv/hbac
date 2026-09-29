/**
 * What stands between a draft and "Gửi" (Plan AD): blocking problems disable
 * the button, advice does not.
 */
export interface CampaignCheck {
  key: 'subject' | 'body' | 'recipients' | 'variables' | 'test' | 'budget';
  ok: boolean;
  /** A blocking check that fails keeps the send button off. */
  blocking: boolean;
  label: string;
}

export interface CheckInput {
  subject: string;
  body: string;
  total: number;
  /** Variables used in the mail, and those the list has no column for. */
  used: string[];
  missing: string[];
  tested: boolean;
  budgetLeft: number;
}

export function campaignChecks(i: CheckInput): CampaignCheck[] {
  const checks: CampaignCheck[] = [
    { key: 'recipients', ok: i.total > 0, blocking: true, label: i.total > 0 ? `${i.total} người nhận` : 'Chưa có người nhận' },
    { key: 'subject', ok: i.subject.trim() !== '', blocking: true, label: i.subject.trim() ? 'Có tiêu đề' : 'Thiếu tiêu đề' },
    { key: 'body', ok: i.body.trim() !== '', blocking: true, label: i.body.trim() ? 'Có nội dung' : 'Thiếu nội dung' },
  ];
  if (i.used.length > 0 && i.total > 0) {
    checks.push({
      key: 'variables',
      ok: i.missing.length === 0,
      blocking: true,
      label: i.missing.length ? `Danh sách không có cột ${i.missing.map((m) => `{{${m}}}`).join(', ')}` : 'Biến khớp cột danh sách',
    });
  }
  checks.push({ key: 'test', ok: i.tested, blocking: false, label: i.tested ? 'Đã gửi thử bản này' : 'Nên gửi thử cho mình trước' });
  if (i.total > i.budgetLeft) {
    checks.push({
      key: 'budget',
      ok: false,
      blocking: false,
      label: `Hạn mức 24 giờ còn ${i.budgetLeft} mail: ${i.total - i.budgetLeft} người sau tự gửi khi có hạn mức`,
    });
  }
  return checks;
}

export const canSend = (checks: CampaignCheck[]): boolean => checks.every((c) => c.ok || !c.blocking);
