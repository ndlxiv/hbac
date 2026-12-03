/**
 * What the Webhook guide shows (Plan DX). They say what `api/src/webhooks/generic.ts` really sends, and
 * `api/test/webhooks-guide.test.ts` runs them against it.
 */

export const PAYLOAD_SAMPLE = `{
  "id": "a:12",
  "kind": "ANNOUNCEMENT",
  "title": "Họp CLB",
  "body": "Tối thứ Bảy",
  "url": "https://hbac.io.vn/notifications",
  "occurredAt": "2026-12-05T19:00:00+07:00",
  "club": "HBAC"
}`;

export const HEADERS_SAMPLE = `content-type: application/json
user-agent: HBAC-Webhook/1.0
x-hbac-event: ANNOUNCEMENT
x-hbac-timestamp: 1796472000
x-hbac-signature: sha256=<hex>`;

/** Node.js. `rawBody` is the text as it arrived, before JSON.parse; `headers` has lower-case names. */
export const VERIFY_SAMPLE = `const { createHmac, timingSafeEqual } = require('node:crypto');

function fromHbac(headers, rawBody, signingKey) {
  const timestamp = headers['x-hbac-timestamp'] || '';
  const expected = Buffer.from('sha256=' + createHmac('sha256', signingKey)
    .update(timestamp + '.' + rawBody)
    .digest('hex'));
  const received = Buffer.from(headers['x-hbac-signature'] || '');
  const recent = Math.abs(Date.now() / 1000 - Number(timestamp)) < 300;
  return recent && received.length === expected.length && timingSafeEqual(received, expected);
}`;
