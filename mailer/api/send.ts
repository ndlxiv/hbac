import type { IncomingMessage, ServerResponse } from 'node:http';
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, verify } from '../src/auth.js';
import { parseMailRequest } from '../src/message.js';
import { getTransport } from '../src/smtp.js';

/**
 * POST /api/send — the only endpoint. Apps Script calls it; nothing else should.
 *
 * Every rejection returns a short reason and no detail about the SMTP account,
 * because the endpoint is public by necessity (Apps Script cannot present a
 * client certificate) and the HMAC is the only thing standing in front of it.
 */

function readRawBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      // Cap the body: an unbounded read is a trivial memory exhaustion vector
      // on an endpoint that anyone can POST to.
      if (data.length > 1_000_000) reject(new Error('body too large'));
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function json(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'method not allowed' });

  let raw: string;
  try {
    raw = await readRawBody(req);
  } catch {
    return json(res, 413, { ok: false, error: 'body too large' });
  }

  // Signature is checked over the RAW body, before parsing: verifying a
  // re-serialised object would let a different byte sequence pass.
  const check = verify(
    process.env.MAILER_SHARED_SECRET ?? '',
    req.headers[TIMESTAMP_HEADER] as string | undefined,
    req.headers[SIGNATURE_HEADER] as string | undefined,
    raw,
  );
  if (!check.ok) return json(res, 401, { ok: false, error: check.reason });

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    return json(res, 400, { ok: false, error: 'invalid JSON' });
  }

  const parsed = parseMailRequest(parsedJson);
  if (!parsed.ok) return json(res, 400, { ok: false, error: parsed.reason });

  const { to, subject, html, fromName } = parsed.value;
  const from = process.env.MAIL_FROM;
  if (!from) return json(res, 500, { ok: false, error: 'server missing MAIL_FROM' });

  try {
    const info = await getTransport().sendMail({
      from: fromName ? { name: fromName, address: from } : from,
      to,
      subject,
      html,
    });
    return json(res, 200, { ok: true, messageId: info.messageId });
  } catch (e) {
    // Surface the SMTP failure so the Apps Script side can log a real reason
    // and fall back, rather than recording a generic "processed".
    const message = e instanceof Error ? e.message : String(e);
    console.error('smtp send failed:', message);
    return json(res, 502, { ok: false, error: `smtp: ${message}` });
  }
}
