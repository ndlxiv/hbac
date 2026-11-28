import { describe, expect, it } from 'vitest';
import { explainMailError, normaliseSmtpPassword, sanitizeSettings } from '../src/domain/settings';

describe('sanitizeSettings — only what the Settings screen edits, validated', () => {
  it('accepts and normalises the editable keys', () => {
    expect(
      sanitizeSettings({ CLUB_NAME: '  HBAC  ', REMINDER_DAYS_THRESHOLD: '3', MAX_REMINDERS: 0, PUBLIC_APP_URL: 'https://hbac.ndlxiv.workers.dev/some/path' }),
    ).toEqual([
      ['CLUB_NAME', 'HBAC'],
      ['REMINDER_DAYS_THRESHOLD', '3'],
      ['MAX_REMINDERS', '0'],
      ['PUBLIC_APP_URL', 'https://hbac.ndlxiv.workers.dev'],
    ]);
  });

  it.each([
    [{ SMTP_PASSWORD_ENC: 'x' }, 'Không sửa được'],
    [{ MAIL_PROVIDER: 'resend' }, 'Không sửa được'],
    // The jobs' switches are saved with the form since Plan X1; a stray key still is not.
    [{ SMTP_USER: 'x@y.z' }, 'Không sửa được'],
    [{ AUTO_REMINDER_ENABLED: 'maybe' }, 'bật hoặc tắt'],
    [{ REMINDER_DAYS_THRESHOLD: '-5' }, 'số nguyên'],
    [{ REMINDER_DAYS_THRESHOLD: '61' }, 'từ 0 đến 60'],
    [{ MAX_REMINDERS: '2.5' }, 'số nguyên'],
    [{ CLUB_NAME: '' }, 'Tên CLB'],
    [{ PUBLIC_APP_URL: 'http://hbac.vn' }, 'https://'],
    [{ PUBLIC_APP_URL: 'not a url' }, 'không hợp lệ'],
    [{}, 'Không có gì'],
    [null, 'không hợp lệ'],
  ])('refuses %j', (input, message) => {
    expect(() => sanitizeSettings(input)).toThrow(message);
  });
});

describe('App Password', () => {
  it('strips the spaces Google shows for Gmail only', () => {
    expect(normaliseSmtpPassword('smtp.gmail.com', 'abcd efgh ijkl mnop')).toBe('abcdefghijklmnop');
    expect(normaliseSmtpPassword('smtp.mx.cloudflare.net', 'pass with space')).toBe('pass with space');
  });
});

describe('explainMailError', () => {
  it('explains a Gmail credential refusal and keeps the raw text', () => {
    const out = explainMailError('535-5.7.8 Username and Password not accepted. BadCredentials', 'smtp.gmail.com');
    expect(out).toContain('App Password');
    expect(out).toContain('535-5.7.8');
  });
  it('explains a connection failure, and passes anything else through', () => {
    expect(explainMailError('connect ETIMEDOUT', 'smtp.gmail.com')).toContain('Không kết nối được');
    expect(explainMailError('Invalid recipient', 'smtp.gmail.com')).toBe('Invalid recipient');
  });
});

import type { Member } from '@hbac/contract';
import { withoutOthersBank } from '../src/domain/members';
import { templates } from '../src/mail/templates';

describe('bank details stay with their owner', () => {
  const m: Member = {
    memberId: '2', fullName: 'Bình', email: 'b@x.vn', bankCode: 'TCB', bankNumber: '987', bankOwner: 'TRAN THI BINH',
    roles: [], active: true, status: 'active', genName: 'Gen 7',
  };
  it('blanks another member\'s account, keeps the caller\'s own', () => {
    expect(withoutOthersBank(m, '1')).toMatchObject({ bankCode: '', bankNumber: '', bankOwner: '' });
    expect(withoutOthersBank(m, '2')).toBe(m);
  });
});

describe('invite email for a new gen', () => {
  it('points at the real login page and carries no code that could expire', () => {
    const { html, subject } = templates.invite({ fullName: 'Kim', email: 'kim@x.vn', genName: 'Gen 8', appUrl: 'https://hbac.ndlxiv.workers.dev/' }, 'HBAC');
    expect(subject).toContain('Chào mừng');
    expect(html).toContain('https://hbac.ndlxiv.workers.dev/login');
    // No six-digit code; the frame's colours (#334155) are not one.
    expect(html.replace(/#[0-9a-f]{6}\b/gi, '')).not.toMatch(/\b\d{6}\b/);
    expect(html).toContain('Gen 8');
  });
  it('escapes names so a member name cannot inject HTML', () => {
    const { html } = templates.invite({ fullName: '<img src=x>', email: 'a@b.vn', genName: 'G', appUrl: 'https://a.vn' }, 'HBAC');
    expect(html).not.toContain('<img src=x>');
  });
});
