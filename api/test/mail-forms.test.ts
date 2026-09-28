import { tableFromRows } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { newAnswerMails, sanitizeForm } from '../src/domain/mail-forms';

const SHEET = 'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789/edit#gid=0';

describe('tableFromRows (a responses Sheet)', () => {
  it('uses the first row as headers and drops empty rows', () => {
    expect(tableFromRows([['Dấu thời gian', 'Email', ''], ['29/09', 'a@x.vn', '1'], ['', '', ''], ['30/09', 'b@x.vn']])).toEqual({
      columns: ['Dấu thời gian', 'Email', 'Cột 3'],
      rows: [{ 'Dấu thời gian': '29/09', Email: 'a@x.vn', 'Cột 3': '1' }, { 'Dấu thời gian': '30/09', Email: 'b@x.vn', 'Cột 3': '' }],
    });
  });
});

describe('newAnswerMails', () => {
  const rows = [{ Email: 'An@x.vn', Tên: 'An' }, { Email: 'khong-hop-le', Tên: 'B' }, { Email: 'c@x.vn', Tên: 'C' }];
  it('confirms to each valid address and tells every organiser of every answer', () => {
    const m = newAnswerMails({ email_column: 'Email', confirm_enabled: 1, notify_emails: 'btc@x.vn,tk@x.vn', daily_cap: 200 }, rows, 0);
    expect(m.filter((x) => x.kind === 'confirm').map((x) => x.email)).toEqual(['an@x.vn', 'c@x.vn']);
    expect(m.filter((x) => x.kind === 'notify').length).toBe(6);
  });
  it("stops confirmations at the day's cap, organisers still told", () => {
    const m = newAnswerMails({ email_column: 'Email', confirm_enabled: 1, notify_emails: 'btc@x.vn', daily_cap: 5 }, rows, 4);
    expect(m.filter((x) => x.kind === 'confirm').length).toBe(1);
    expect(m.filter((x) => x.kind === 'notify').length).toBe(3);
  });
  it('sends nothing to the respondent when confirmation is off', () => {
    expect(newAnswerMails({ email_column: 'Email', confirm_enabled: 0, notify_emails: '', daily_cap: 200 }, rows, 0)).toEqual([]);
  });
});

describe('sanitizeForm', () => {
  const base = { name: 'Đăng ký HBAAC', sheetUrl: SHEET, emailColumn: 'Email', confirmEnabled: true, confirmSubject: 'Xác nhận', confirmBody: 'Chào {{Tên}}', notifyEmails: '', dailyCap: 100 };
  it('takes a confirmation form', () => {
    expect(sanitizeForm(base)).toMatchObject({ confirmEnabled: true, notifyEmails: [], dailyCap: 100, enabled: true });
  });
  it('needs something to send, a Sheet link, valid organiser addresses and a sane cap', () => {
    expect(() => sanitizeForm({ ...base, confirmEnabled: false })).toThrow(/Chọn gửi/);
    expect(() => sanitizeForm({ ...base, sheetUrl: 'https://forms.gle/x' })).toThrow(/Link/);
    expect(() => sanitizeForm({ ...base, notifyEmails: 'btc@x.vn, sai' })).toThrow(/sai/);
    expect(() => sanitizeForm({ ...base, dailyCap: 1000 })).toThrow();
    expect(sanitizeForm({ ...base, confirmEnabled: false, notifyEmails: 'BTC@x.vn; btc@x.vn' }).notifyEmails).toEqual(['btc@x.vn']);
  });
});
