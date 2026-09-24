import { describe, expect, it } from 'vitest';
import { parseMailRequest } from '../src/message.js';

const valid = { to: 'a@b.c', subject: 'Hi', html: '<p>x</p>' };

describe('parseMailRequest', () => {
  it('accepts a well-formed request', () => {
    expect(parseMailRequest(valid)).toEqual({ ok: true, value: valid });
  });

  it('rejects a comma-separated recipient list', () => {
    // One compromised call must not become a broadcast.
    expect(parseMailRequest({ ...valid, to: 'a@b.c, everyone@b.c' }).ok).toBe(false);
  });

  it('rejects a newline in the subject (header injection)', () => {
    expect(parseMailRequest({ ...valid, subject: 'Hi\r\nBcc: attacker@evil.com' }).ok).toBe(false);
  });

  it('strips newlines from fromName rather than rejecting', () => {
    const res = parseMailRequest({ ...valid, fromName: 'HBAC\r\nFinance' });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.value.fromName).toBe('HBAC Finance');
  });

  it.each([null, undefined, 'string', 42, []])('rejects a non-object body: %j', (body) => {
    expect(parseMailRequest(body).ok).toBe(false);
  });

  it('rejects empty subject or html', () => {
    expect(parseMailRequest({ ...valid, subject: '   ' }).ok).toBe(false);
    expect(parseMailRequest({ ...valid, html: '' }).ok).toBe(false);
  });
});
