import { detectNameColumn } from '@hbac/contract';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { compileCampaign } from '../src/domain/campaigns';
import { compileMailBody, fillMailBody, mailText, renderMailBody } from '../src/mail/render-markdown';
import { SmtpProvider } from '../src/mail/smtp';

/** Plan AD: a campaign is rendered once and filled per recipient; a batch shares one SMTP connection. */

const BASE = 'https://hbac.io.vn';
const BODY = 'Chào **{{Họ tên}}**,\n\n:::center\n[Mở form]({{Link}})\n:::\n\n| Đội | {{Đội}} |\n| - | - |';

describe('compiled mail bodies', () => {
  it('fill to exactly what a per-recipient render gives', () => {
    const compiled = compileMailBody(BODY, BASE);
    for (const fields of [
      { 'Họ tên': 'An', Link: 'https://forms.gle/x', Đội: 'A1' },
      { 'Họ tên': '<b>Bình</b> & co', Link: 'javascript:alert(1)', Đội: '' },
      {},
    ]) {
      expect(fillMailBody(compiled, fields)).toBe(renderMailBody(BODY, fields, BASE));
    }
  });
  it('keep escaping and the address check after the fill', () => {
    const compiled = compileMailBody(BODY, BASE);
    const html = fillMailBody(compiled, { 'Họ tên': '<script>x</script>', Link: 'javascript:alert(1)' });
    expect(html).not.toMatch(/<script|href="javascript/);
    expect(html).toContain('&lt;script&gt;');
  });
  it('compileCampaign gives subject, HTML and a plain-text part', () => {
    const fill = compileCampaign({ subject: 'Mời {{Họ tên}}\nxuống dòng', body: BODY }, { club: 'HBAC', base: BASE, contact: 'hbac@x.vn' });
    const mail = fill({ 'Họ tên': 'An', Link: 'https://forms.gle/x', Đội: 'A1' });
    expect(mail.subject).toBe('Mời An xuống dòng');
    expect(mail.html).toContain('<strong>An</strong>');
    expect(mail.text).toContain('Chào **An**');
    expect(mail.text).toContain('https://forms.gle/x');
    expect(mail.text).not.toContain(':::');
    expect(mail.text).toMatch(/Bạn nhận mail này từ HBAC\. Liên hệ: hbac@x\.vn\.$/);
  });
});

describe('mailText', () => {
  it('leaves an unknown variable as written', () => {
    expect(mailText('Xin chào {{Ai}}', {}, 'HBAC', '')).toMatch(/^Xin chào \{\{Ai\}\}/);
  });
});

describe('detectNameColumn', () => {
  it('finds the name column, never the email one', () => {
    expect(detectNameColumn(['Email', 'Họ và tên', 'Đội'], 'Email')).toBe('Họ và tên');
    expect(detectNameColumn(['Tên', 'Email'], 'Email')).toBe('Tên');
    expect(detectNameColumn(['Full name', 'Mail'], 'Mail')).toBe('Full name');
    expect(detectNameColumn(['Email', 'Đội'], 'Email')).toBe('');
  });
});

// A stand-in for worker-mailer: counts connections and can fail on demand.
const state = vi.hoisted(() => ({ connects: 0, sends: [] as string[], closes: 0, failNext: null as Error | null }));
vi.mock('worker-mailer', () => ({
  WorkerMailer: {
    connect: async () => {
      state.connects++;
      return {
        send: async (o: { to: string }) => {
          if (state.failNext) {
            const e = state.failNext;
            state.failNext = null;
            throw e;
          }
          state.sends.push(o.to);
        },
        close: async () => {
          state.closes++;
        },
      };
    },
  },
}));

const provider = () => new SmtpProvider({ host: 'smtp.x', port: 465, user: 'u', pass: 'p', from: 'club@x.vn' });
const msg = (to: string) => ({ to, subject: 's', html: '<p>h</p>', text: 'h' });

describe('SmtpProvider batches', () => {
  beforeEach(() => Object.assign(state, { connects: 0, sends: [], closes: 0, failNext: null }));

  it('sends a whole batch over one connection and closes it once', async () => {
    const p = provider();
    for (const to of ['a@x.vn', 'b@x.vn', 'c@x.vn']) await p.send(msg(to));
    await p.close();
    expect(state).toMatchObject({ connects: 1, sends: ['a@x.vn', 'b@x.vn', 'c@x.vn'], closes: 1 });
  });

  it('retries once on a fresh connection when a used one was dropped', async () => {
    const p = provider();
    await p.send(msg('a@x.vn'));
    state.failNext = new Error('Socket closed by peer');
    await p.send(msg('b@x.vn'));
    await p.close();
    expect(state.connects).toBe(2);
    expect(state.sends).toEqual(['a@x.vn', 'b@x.vn']);
  });

  it('does not retry a refusal, and uses a new connection for the next mail', async () => {
    const p = provider();
    await p.send(msg('a@x.vn'));
    state.failNext = new Error('550 5.1.1 The email account that you tried to reach does not exist');
    await expect(p.send(msg('bad@x.vn'))).rejects.toThrow(/550/);
    await p.send(msg('c@x.vn'));
    await p.close();
    expect(state.connects).toBe(2);
    expect(state.sends).toEqual(['a@x.vn', 'c@x.vn']);
  });
});
