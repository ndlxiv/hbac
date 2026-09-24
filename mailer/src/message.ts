/** The request body Apps Script posts. */
export interface MailRequest {
  to: string;
  subject: string;
  html: string;
  fromName?: string;
}

export type ParseResult = { ok: true; value: MailRequest } | { ok: false; reason: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Validates the payload before anything is sent.
 *
 * `to` is checked against a single-address pattern specifically to reject
 * comma-separated lists: the caller sends one member at a time, and accepting a
 * list here would turn one compromised call into a broadcast.
 */
export function parseMailRequest(raw: unknown): ParseResult {
  if (typeof raw !== 'object' || raw === null) return { ok: false, reason: 'body must be an object' };
  const b = raw as Record<string, unknown>;

  const to = typeof b.to === 'string' ? b.to.trim() : '';
  if (!EMAIL.test(to)) return { ok: false, reason: 'invalid "to" address' };

  const subject = typeof b.subject === 'string' ? b.subject : '';
  if (!subject.trim()) return { ok: false, reason: 'missing "subject"' };
  // Header injection: a newline in the subject could start a new header.
  if (/[\r\n]/.test(subject)) return { ok: false, reason: 'subject must be a single line' };

  const html = typeof b.html === 'string' ? b.html : '';
  if (!html.trim()) return { ok: false, reason: 'missing "html"' };

  // Collapse any run of whitespace, so a CRLF becomes one space rather than two.
  const fromName = typeof b.fromName === 'string' ? b.fromName.replace(/\s+/g, ' ').trim() : undefined;

  return { ok: true, value: { to, subject, html, ...(fromName ? { fromName } : {}) } };
}
