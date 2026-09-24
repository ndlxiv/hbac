import { describe, expect, it } from 'vitest';
import { createGasEnv } from './harness.js';

const MAILER = { MAILER_URL: 'https://mail.example/api/send', MAILER_SHARED_SECRET: 'shh' };

describe('sendMail_ transport routing', () => {
  it('uses MailApp when the sheet says mailapp', () => {
    const env = createGasEnv({ config: { MAIL_TRANSPORT: 'mailapp' }, props: MAILER });
    const res = env.run('sendMail_("a@b.c", "Subject", "<p>hi</p>", "HBAC Finance")');
    expect(res.via).toBe('mailapp');
    expect(env.sent).toHaveLength(1);
    expect(env.fetched).toHaveLength(0);
    expect(env.sent[0].name).toBe('HBAC Finance');
  });

  it('posts to the mailer when the sheet says smtp', () => {
    const env = createGasEnv({ config: { MAIL_TRANSPORT: 'smtp' }, props: MAILER });
    const res = env.run('sendMail_("a@b.c", "Subject", "<p>hi</p>", "HBAC Finance")');
    expect(res.via).toBe('smtp');
    expect(env.fetched).toHaveLength(1);
    expect(env.sent).toHaveLength(0);

    const req = env.fetched[0];
    expect(req.url).toBe(MAILER.MAILER_URL);
    expect(JSON.parse(req.params.payload)).toMatchObject({
      to: 'a@b.c',
      subject: 'Subject',
      fromName: 'HBAC Finance',
    });
  });

  it('signs the request with a timestamp so it cannot be replayed', () => {
    const env = createGasEnv({ config: { MAIL_TRANSPORT: 'smtp' }, props: MAILER });
    env.run('sendMail_("a@b.c", "S", "<p>h</p>")');
    const headers = env.fetched[0].params.headers;
    expect(headers['X-HBAC-Timestamp']).toMatch(/^\d+$/);
    expect(headers['X-HBAC-Signature']).toMatch(/^[0-9a-f]{64}$/);
  });

  it('falls back to MailApp when the mailer is unreachable', () => {
    const env = createGasEnv({ config: { MAIL_TRANSPORT: 'smtp' }, props: MAILER });
    env.run('UrlFetchApp.fetch = function () { throw new Error("ECONNREFUSED"); };');
    const res = env.run('sendMail_("a@b.c", "S", "<p>h</p>")');
    // A payment reminder must not be silently dropped because SMTP is down.
    expect(res.ok).toBe(true);
    expect(res.via).toBe('mailapp');
    expect(env.sent).toHaveLength(1);
  });

  it('falls back when the mailer answers with an error status', () => {
    const env = createGasEnv({ config: { MAIL_TRANSPORT: 'smtp' }, props: MAILER });
    env.run('UrlFetchApp.fetch = function () { return { getResponseCode: function () { return 500; }, getContentText: function () { return "boom"; } }; };');
    const res = env.run('sendMail_("a@b.c", "S", "<p>h</p>")');
    expect(res.via).toBe('mailapp');
  });

  it('falls back when the mailer secret is not configured', () => {
    const env = createGasEnv({ config: { MAIL_TRANSPORT: 'smtp' }, props: {} });
    const res = env.run('sendMail_("a@b.c", "S", "<p>h</p>")');
    expect(res.via).toBe('mailapp');
    expect(env.fetched).toHaveLength(0);
  });

  it('reports failure instead of throwing when every channel fails', () => {
    const env = createGasEnv({ config: { MAIL_TRANSPORT: 'mailapp' } });
    env.run('MailApp.sendEmail = function () { throw new Error("quota"); };');
    const res = env.run('sendMail_("a@b.c", "S", "<p>h</p>")');
    // Callers loop over members; one bad address must not abort the rest.
    expect(res.ok).toBe(false);
    expect(res.error).toContain('quota');
  });
});

describe('remainingMailQuota_', () => {
  it('reports the Gmail cap under MailApp', () => {
    const env = createGasEnv({ config: { MAIL_TRANSPORT: 'mailapp' } });
    expect(env.run('remainingMailQuota_()')).toBe(100);
  });

  it('does not apply the Gmail cap under SMTP', () => {
    const env = createGasEnv({ config: { MAIL_TRANSPORT: 'smtp' } });
    // Batching callers stop early when quota runs out; under SMTP that limit
    // is not in force, so they must not stop at 100.
    expect(env.run('remainingMailQuota_()')).toBeGreaterThan(100000);
  });
});

describe('every send routes through the seam', () => {
  it('leaves no direct MailApp call outside 61_mail_transport.js', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const dir = new URL('../src/', import.meta.url);
    const offenders = readdirSync(dir)
      .filter((f) => f.endsWith('.js') && f !== '61_mail_transport.js')
      .filter((f) => /MailApp\.(sendEmail|getRemainingDailyQuota)\s*\(/.test(readFileSync(new URL(f, dir), 'utf8')));
    expect(offenders).toEqual([]);
  });
});
