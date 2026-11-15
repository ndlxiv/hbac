import { MAIL_CLIP_BYTES, type MailFormat } from '@hbac/contract';

/**
 * What stands between a draft and "Gửi" (Plan AD): blocking problems disable
 * the button, advice does not.
 */
export interface CampaignCheck {
  key: 'mail' | 'subject' | 'body' | 'recipients' | 'variables' | 'blanks' | 'test' | 'budget' | 'size' | 'style' | 'images';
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
  /** How the body is written (Plan AY); absent, Markdown. */
  format?: MailFormat;
  /** Why no mail can go now (Plan CA); the server refuses too. */
  mailProblem?: string | null;
  /** Empty cells per column of the list. */
  blankCounts?: Record<string, number>;
}

/**
 * Advice on a mail written in HTML (Plan AY), none of it blocking: too big for Gmail
 * to show whole, a <style> block some mail apps ignore, pictures over plain http.
 */
export function htmlAdvice(body: string): CampaignCheck[] {
  const out: CampaignCheck[] = [];
  const bytes = new TextEncoder().encode(body).length;
  if (bytes > MAIL_CLIP_BYTES) {
    out.push({ key: 'size', ok: false, blocking: false, label: `Mail ${Math.round(bytes / 1000)} KB: Gmail cắt bớt mail trên 102 KB, nên rút gọn` });
  }
  if (/<style\b/i.test(body)) {
    out.push({ key: 'style', ok: false, blocking: false, label: 'Có thẻ <style>: một số ứng dụng mail bỏ qua, nên viết CSS trong style="" của từng thẻ' });
  }
  if (/<img\b[^>]*\ssrc\s*=\s*["']?http:/i.test(body)) {
    out.push({ key: 'images', ok: false, blocking: false, label: 'Ảnh dùng http: sẽ không hiện, cần địa chỉ https' });
  }
  return out;
}

export function campaignChecks(i: CheckInput): CampaignCheck[] {
  const checks: CampaignCheck[] = [
    ...(i.mailProblem ? [{ key: 'mail' as const, ok: false, blocking: true, label: i.mailProblem }] : []),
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
  // Advice, not a stop: a name left out of a list is often fine, but the sender should know (Plan CA).
  for (const v of i.used) {
    const n = i.blankCounts?.[v];
    if (n) checks.push({ key: 'blanks', ok: false, blocking: false, label: `${n} người trống cột {{${v}}}: chỗ đó trong mail của họ sẽ để trống, như "Xin chào ,"` });
  }
  if (i.format === 'html') checks.push(...htmlAdvice(i.body));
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
