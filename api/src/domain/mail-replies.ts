import PostalMime from 'postal-mime';
import { isMailAccountNo, vnIso, type AttachmentFile, type Me, type MailThread, type MailThreadFile, type MailThreadList, type MailThreadSummary } from '@hbac/contract';
import { getConfigValue, setConfigValue } from '../db/config';
import { logEvent } from '../db/log';
import type { Env } from '../env';
import { badRequest, notFound } from '../lib/errors';
import { replyToken, verifyReplyToken } from '../lib/crypto';
import { escapeHtml } from '../mail/templates';
import { htmlToText, sanitizeIncomingHtml } from '../mail/render-html';
import { openMailSession } from '../mail/send';
import { mailArrived, mailReplied } from './events';
import { senderOf } from './campaigns';

/**
 * The club's inbox, read and answered on the web (Plan CG 7, decided 26/11/2026; every mail since Plan CL 4,
 * 27/11/2026). Cloudflare Email Routing hands every mail to the inbox address (MAIL_REPLY_INBOX, e.g.
 * phanhoi@hbac.io.vn) to the Worker's email() handler.
 *
 * - A campaign mail's Reply-To is that address with "+" and a signed token naming its recipient (lib/crypto
 *   replyToken): a reply is filed under its campaign and person (Phản hồi).
 * - Mail sent to the inbox address itself is filed as Thư đến, one conversation per sender's address.
 * - Anything else (a "+" with a bad token, another address) is only forwarded.
 *
 * This is a way in that needs no account: it writes only mail_threads, mail_messages and R2 under inbox/, for
 * those two cases only, a mail failing SPF with no DKIM pass is dropped, everything is made safe and size-limited,
 * and the original is also forwarded to a verified address. Kept 90 days.
 */

export const REPLY_KEYS = { inbox: 'MAIL_REPLY_INBOX', forward: 'MAIL_REPLY_FORWARD_TO' } as const;

const ADDRESS = /^([^\s@+<>"]+)@([^\s@<>"]+\.[^\s@<>"]+)$/;
const MAX_FILES = 5;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_TEXT = 50_000;
const MAX_REPLY = 10_000;
/** File types kept from a reply (the rest are listed in the forwarded original only). */
const FILE_EXT: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'application/pdf': 'pdf',
  'text/plain': 'txt', 'text/csv': 'csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};

/** The inbox address, when replies are on: a plain address with no "+" of its own. */
export async function replyInbox(env: Env): Promise<{ local: string; domain: string } | null> {
  const m = ADDRESS.exec((await getConfigValue(env.DB, REPLY_KEYS.inbox, '')).trim().toLowerCase());
  return m ? { local: m[1]!, domain: m[2]! } : null;
}

/** Saved with the main account's settings: '' turns replies off. */
export async function saveReplySettings(env: Env, inbox: unknown, forward: unknown): Promise<void> {
  if (inbox !== undefined) {
    const v = String(inbox ?? '').trim().toLowerCase();
    if (v && !ADDRESS.test(v)) throw badRequest('Địa chỉ nhận phản hồi không hợp lệ (dạng phanhoi@hbac.io.vn, không có dấu +).');
    await setConfigValue(env.DB, REPLY_KEYS.inbox, v);
  }
  if (forward !== undefined) {
    const v = String(forward ?? '').trim();
    if (v && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(v)) throw badRequest('Địa chỉ chuyển tiếp không hợp lệ.');
    await setConfigValue(env.DB, REPLY_KEYS.forward, v);
  }
}

/** A campaign recipient's Reply-To, or null while replies are off. */
export async function replyAddressFor(env: Env, recipientId: number, inbox?: { local: string; domain: string } | null): Promise<string | null> {
  const box = inbox === undefined ? await replyInbox(env) : inbox;
  if (!box) return null;
  return `${box.local}+${await replyToken(env.AUTH_SECRET, recipientId)}@${box.domain}`;
}

/** The sender's check as Email Routing recorded it: refused only when SPF failed and DKIM did not pass. */
export function failsAuthentication(headers: Headers): boolean {
  const all = ['authentication-results', 'arc-authentication-results', 'received-spf'].map((h) => headers.get(h) ?? '').join(' ').toLowerCase();
  const spfFailed = /spf=(fail|softfail)\b/.test(all) || /^\s*(fail|softfail)\b/.test(headers.get('received-spf') ?? '');
  return spfFailed && !/dkim=pass\b/.test(all);
}

async function sha256Hex(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('');
}

interface Incoming {
  readonly from: string;
  readonly to: string;
  readonly raw: ReadableStream<Uint8Array>;
  readonly headers: Headers;
  readonly rawSize: number;
  forward(rcptTo: string, headers?: Headers): Promise<unknown>;
}

/**
 * One mail to the inbox: filed under its campaign recipient when its token is good, forwarded to the club's
 * address either way. Never throws: a problem here must not bounce a person's reply.
 */
export async function receiveReply(env: Env, message: Incoming): Promise<'filed' | 'forwarded' | 'dropped'> {
  const forwardTo = (await getConfigValue(env.DB, REPLY_KEYS.forward, '')).trim();
  const forward = async () => {
    if (!forwardTo) return;
    await message.forward(forwardTo).catch((e) => console.warn('reply forward failed:', e instanceof Error ? e.message : e));
  };
  try {
    const inbox = await replyInbox(env);
    const to = message.to.toLowerCase();
    const token = /^[^+@]+\+([^@]+)@/.exec(to)?.[1] ?? '';
    const recipientId = inbox && token ? await verifyReplyToken(env.AUTH_SECRET, token) : null;
    // Straight to the inbox address itself (no "+"): Thư đến (Plan CL 4).
    const direct = Boolean(inbox) && to === `${inbox!.local}@${inbox!.domain}`;
    if ((!recipientId && !direct) || message.rawSize > 25 * 1024 * 1024) {
      await forward();
      return 'forwarded';
    }
    if (failsAuthentication(message.headers)) {
      await logEvent(env.DB, 'WARN', 'MAIL_REPLY_DROPPED', `${message.from}: SPF không đạt, DKIM không đạt`);
      return 'dropped';
    }
    const rec = recipientId
      ? await env.DB.prepare(
          `SELECT r.id, r.email, r.campaign_id, c.name AS campaign_name, c.created_by
           FROM mail_recipients r LEFT JOIN mail_campaigns c ON c.id = r.campaign_id WHERE r.id = ?`,
        ).bind(recipientId).first<{ id: number; email: string; campaign_id: number | null; campaign_name: string | null; created_by: number | null }>()
      : null;
    if (recipientId && !rec) {
      await forward();
      return 'forwarded';
    }

    const parsed = await PostalMime.parse(message.raw);
    const fromAddr = parsed.from?.address || message.from;
    const subject = String(parsed.subject ?? '').replace(/[\r\n]+/g, ' ').slice(0, 250);
    const html = parsed.html ? sanitizeIncomingHtml(parsed.html) : '';
    const text = String(parsed.text ?? (html ? htmlToText(html) : '')).slice(0, MAX_TEXT);

    const files: Array<{ key: string; name: string; type: string; size: number }> = [];
    for (const a of parsed.attachments ?? []) {
      if (files.length >= MAX_FILES) break;
      const type = String(a.mimeType ?? '').toLowerCase();
      const ext = FILE_EXT[type];
      const content = typeof a.content === 'string' ? new TextEncoder().encode(a.content) : new Uint8Array(a.content);
      if (!ext || content.byteLength === 0 || content.byteLength > MAX_FILE_BYTES || a.disposition === 'inline') continue;
      const key = `inbox/${await sha256Hex(content)}.${ext}`;
      await env.MEDIA.put(key, content, { httpMetadata: { contentType: type } });
      files.push({ key, name: String(a.filename || `tep.${ext}`).slice(0, 200), type, size: content.byteLength });
    }

    const name = String(parsed.from?.name ?? '').slice(0, 120);
    const thread = rec
      ? await env.DB.prepare(
          `INSERT INTO mail_threads (campaign_id, recipient_id, email, name, subject, unread) VALUES (?, ?, ?, ?, ?, 1)
           ON CONFLICT(recipient_id) DO UPDATE SET unread = unread + 1, archived_at = NULL, last_at = datetime('now', '+7 hours'), name = CASE WHEN excluded.name != '' THEN excluded.name ELSE name END
           RETURNING id`,
        ).bind(rec.campaign_id, rec.id, rec.email, name, subject).first<{ id: number }>()
      : // One conversation per sender's address; its subject the latest one.
        await env.DB.prepare(
          `INSERT INTO mail_threads (source, email, name, subject, unread) VALUES ('direct', ?, ?, ?, 1)
           ON CONFLICT(email) WHERE source = 'direct' DO UPDATE SET unread = unread + 1, archived_at = NULL, last_at = datetime('now', '+7 hours'), subject = excluded.subject,
             name = CASE WHEN excluded.name != '' THEN excluded.name ELSE name END
           RETURNING id`,
        ).bind(fromAddr.toLowerCase().slice(0, 254), name, subject).first<{ id: number }>();
    await env.DB.prepare(
      'INSERT INTO mail_messages (thread_id, direction, from_addr, subject, html, text, message_id, files) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    ).bind(thread!.id, 'in', fromAddr.slice(0, 254), subject, html, text, String(parsed.messageId ?? '').slice(0, 300) || null, JSON.stringify(files)).run();

    if (rec?.created_by) await mailReplied(env, { threadId: thread!.id, campaignName: rec.campaign_name ?? 'Đợt gửi', from: parsed.from?.name || fromAddr, to: rec.created_by });
    // Thư đến concerns whoever reads the club's mail: everyone holding mail.campaigns (Plan CL 4).
    if (!rec) await mailArrived(env, { threadId: thread!.id, from: parsed.from?.name || fromAddr, subject });
    await forward();
    return 'filed';
  } catch (e) {
    console.warn('reply receive failed:', e instanceof Error ? e.message : e);
    await logEvent(env.DB, 'ERROR', 'MAIL_REPLY_FAILED', `${message.from}: ${String(e).slice(0, 200)}`).catch(() => undefined);
    await forward();
    return 'forwarded';
  }
}

interface ThreadRow {
  id: number;
  source: 'reply' | 'direct' | null;
  campaign_id: number | null;
  campaign_name: string | null;
  email: string;
  name: string;
  subject: string;
  unread: number;
  archived_at: string | null;
  last_at: string;
  last_text: string | null;
}

const toSummary = (r: ThreadRow): MailThreadSummary => ({
  id: r.id, source: r.source === 'direct' ? 'direct' : 'reply', campaignId: r.campaign_id, campaignName: r.campaign_name, email: r.email, name: r.name, subject: r.subject,
  unread: r.unread, archived: r.archived_at !== null, lastAt: vnIso(r.last_at)!, lastText: String(r.last_text ?? '').replace(/\s+/g, ' ').trim().slice(0, 140),
});
const THREAD_SELECT = `SELECT t.*, c.name AS campaign_name,
  (SELECT m.text FROM mail_messages m WHERE m.thread_id = t.id ORDER BY m.id DESC LIMIT 1) AS last_text
  FROM mail_threads t LEFT JOIN mail_campaigns c ON c.id = t.campaign_id`;

export async function listMailThreads(env: Env, archived = false): Promise<MailThreadList> {
  const [inbox, { results }] = await Promise.all([
    replyInbox(env),
    env.DB.prepare(`${THREAD_SELECT} WHERE (t.archived_at IS NOT NULL) = ? ORDER BY t.last_at DESC, t.id DESC LIMIT 200`).bind(archived ? 1 : 0).all<ThreadRow>(),
  ]);
  return { enabled: Boolean(inbox), threads: results.map(toSummary) };
}

export async function getMailThread(env: Env, threadId: number): Promise<MailThread> {
  const t = await env.DB.prepare(`${THREAD_SELECT} WHERE t.id = ?`).bind(threadId).first<ThreadRow>();
  if (!t) throw notFound('Không tìm thấy hội thoại.');
  const { results } = await env.DB.prepare(
    `SELECT m.id, m.direction, m.from_addr, m.subject, m.html, m.text, m.files, m.created_at, mb.full_name AS sent_by_name
     FROM mail_messages m LEFT JOIN members mb ON mb.id = m.sent_by WHERE m.thread_id = ? ORDER BY m.id`,
  ).bind(threadId).all<{ id: number; direction: 'in' | 'out'; from_addr: string; subject: string; html: string; text: string; files: string; created_at: string; sent_by_name: string | null }>();
  return {
    thread: toSummary(t),
    messages: results.map((m) => ({
      id: m.id, direction: m.direction, from: m.from_addr, subject: m.subject, html: m.html, text: m.text, at: vnIso(m.created_at)!,
      files: (JSON.parse(m.files || '[]') as Array<{ name: string; type: string; size: number }>).map((f, index): MailThreadFile => ({ index, name: f.name, type: f.type, size: f.size })),
      ...(m.sent_by_name ? { sentByName: m.sent_by_name } : {}),
    })),
  };
}

export async function readMailThread(env: Env, threadId: number): Promise<{ success: true }> {
  await env.DB.prepare('UPDATE mail_threads SET unread = 0 WHERE id = ?').bind(threadId).run();
  return { success: true };
}

export async function archiveMailThread(env: Env, threadId: number, archived: unknown): Promise<{ success: true }> {
  if (typeof archived !== 'boolean') throw badRequest('Trạng thái lưu trữ không hợp lệ.');
  const updated = await env.DB.prepare(
    "UPDATE mail_threads SET archived_at = CASE WHEN ? THEN COALESCE(archived_at, datetime('now', '+7 hours')) ELSE NULL END WHERE id = ? RETURNING id",
  ).bind(archived ? 1 : 0, threadId).first();
  if (!updated) throw notFound('Không tìm thấy hội thoại.');
  return { success: true };
}

/**
 * An answer from the web: plain text (escaped, its lines kept), from the campaign's account and name, threaded
 * under the last mail received (In-Reply-To, References), its Reply-To the same token so the talk goes on here.
 */
export async function replyMailThread(env: Env, actor: Me, threadId: number, rawText: unknown, account?: unknown): Promise<MailThread> {
  if (account !== undefined && account !== null && !isMailAccountNo(account)) throw badRequest('Tài khoản gửi không hợp lệ.');
  const text = String(rawText ?? '').replace(/\r\n?/g, '\n').trim();
  if (!text) throw badRequest('Viết nội dung trả lời.');
  if (text.length > MAX_REPLY) throw badRequest(`Trả lời tối đa ${MAX_REPLY} ký tự.`);
  const t = await env.DB.prepare('SELECT t.id, t.recipient_id, t.email, t.subject, t.campaign_id FROM mail_threads t WHERE t.id = ?').bind(threadId)
    .first<{ id: number; recipient_id: number | null; email: string; subject: string; campaign_id: number | null }>();
  if (!t) throw notFound('Không tìm thấy hội thoại.');
  const [ids, campaign, inbox] = await Promise.all([
    env.DB.prepare("SELECT message_id FROM mail_messages WHERE thread_id = ? AND message_id IS NOT NULL ORDER BY id").bind(threadId).all<{ message_id: string }>(),
    t.campaign_id ? env.DB.prepare('SELECT account, from_name, reply_to, signature, reason_enabled, reason_line FROM mail_campaigns WHERE id = ?').bind(t.campaign_id).first<Parameters<typeof senderOf>[0]>() : null,
    replyInbox(env),
  ]);
  const sender = senderOf(campaign ?? {});
  const refs = ids.results.map((r) => r.message_id).filter((x) => /^<[^<>\s]+>$/.test(x));
  const lastSubject = (await env.DB.prepare("SELECT subject FROM mail_messages WHERE thread_id = ? AND direction = 'in' ORDER BY id DESC LIMIT 1").bind(threadId).first<{ subject: string }>())?.subject || t.subject;
  const subject = /^re:/i.test(lastSubject) ? lastSubject : `Re: ${lastSubject}`;
  const messageId = `<${crypto.randomUUID()}@${inbox?.domain ?? 'hbac.io.vn'}>`;
  const html = `<!doctype html><html><body><div style="font-family:Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#0f172a">${
    text.split(/\n{2,}/).map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`).join('')
  }${sender.signature ? `<p style="color:#334155">${escapeHtml(sender.signature).replace(/\n/g, '<br>')}</p>` : ''}</div></body></html>`;
  // A campaign reply answers with the same token; mail sent straight to the inbox with the inbox address (Plan CL 4),
  // so either way the talk goes on here.
  const replyTo = t.recipient_id ? await replyAddressFor(env, t.recipient_id, inbox) : inbox ? `${inbox.local}@${inbox.domain}` : null;

  const session = await openMailSession(env);
  try {
    const out = await session.send({
      to: t.email,
      subject,
      html,
      text: sender.signature ? `${text}\n\n${sender.signature}` : text,
      ...(sender.fromName ? { fromName: sender.fromName } : {}),
      ...(replyTo ? { replyTo } : sender.replyTo ? { replyTo: sender.replyTo } : {}),
      headers: {
        'Message-ID': messageId,
        ...(refs.length ? { 'In-Reply-To': refs[refs.length - 1]!, References: refs.slice(-10).join(' ') } : {}),
      },
    }, { account: account === undefined ? sender.account : account });
    if (!out.ok) throw badRequest(`Không gửi được: ${out.error}`);
  } finally {
    await session.close();
  }
  await env.DB.batch([
    env.DB.prepare('INSERT INTO mail_messages (thread_id, direction, from_addr, subject, html, text, message_id, sent_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(threadId, 'out', actor.email ?? '', subject, html, text, messageId, Number(actor.memberId)),
    env.DB.prepare("UPDATE mail_threads SET unread = 0, last_at = datetime('now', '+7 hours') WHERE id = ?").bind(threadId),
  ]);
  await logEvent(env.DB, 'INFO', 'MAIL_REPLY_SENT', `Hội thoại #${threadId} → ${t.email}`, actor.fullName);
  return getMailThread(env, threadId);
}

/** A file of a reply, read by a signed-in holder of mail.campaigns only (never a public route). */
export async function getMailThreadFile(env: Env, threadId: number, messageId: number, index: number): Promise<AttachmentFile> {
  const m = await env.DB.prepare('SELECT files FROM mail_messages WHERE id = ? AND thread_id = ?').bind(messageId, threadId).first<{ files: string }>();
  const f = m ? (JSON.parse(m.files || '[]') as Array<{ key: string; name: string; type: string }>)[Number(index)] : undefined;
  if (!f || !/^inbox\/[0-9a-f]{64}\.[a-z]{3,4}$/.test(f.key)) throw notFound('Không tìm thấy tệp.');
  const obj = await env.MEDIA.get(f.key);
  if (!obj) throw notFound('Tệp không còn.');
  const bytes = new Uint8Array(await obj.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { name: f.name, contentType: f.type, dataBase64: btoa(bin) };
}

/** Conversations quiet for 90 days go, their files with them unless another reply holds the same bytes. */
export async function purgeOldThreads(env: Env): Promise<void> {
  const { results } = await env.DB.prepare(
    "SELECT m.files FROM mail_messages m JOIN mail_threads t ON t.id = m.thread_id WHERE t.last_at < datetime('now', '+7 hours', '-90 days')",
  ).all<{ files: string }>();
  const keys = new Set(results.flatMap((r) => (JSON.parse(r.files || '[]') as Array<{ key: string }>).map((f) => f.key)));
  await env.DB.prepare("DELETE FROM mail_threads WHERE last_at < datetime('now', '+7 hours', '-90 days')").run();
  for (const key of keys) {
    const still = await env.DB.prepare('SELECT 1 FROM mail_messages WHERE files LIKE ? LIMIT 1').bind(`%${key}%`).first();
    if (!still) await env.MEDIA.delete(key).catch(() => undefined);
  }
}
