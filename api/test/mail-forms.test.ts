import { tableFromRows } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { badAddressCount, newAnswerMails, sanitizeForm, fullRead, rowHash, tailRead } from '../src/domain/mail-forms';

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
  it("holds confirmations past the day's cap for a later day, organisers still told", () => {
    const m = newAnswerMails({ email_column: 'Email', confirm_enabled: 1, notify_emails: 'btc@x.vn', daily_cap: 5 }, rows, 4);
    expect(m.filter((x) => x.kind === 'confirm' && !x.held).map((x) => x.email)).toEqual(['an@x.vn']);
    expect(m.filter((x) => x.held).map((x) => x.email)).toEqual(['c@x.vn']);
    expect(m.filter((x) => x.kind === 'notify').length).toBe(3);
  });
  it('lets no new confirmation pass those already waiting', () => {
    const m = newAnswerMails({ email_column: 'Email', confirm_enabled: 1, notify_emails: '', daily_cap: 200 }, rows, 0, 1);
    expect(m.every((x) => x.held)).toBe(true);
  });
  it('counts the answers whose address cannot be used', () => {
    expect(badAddressCount({ email_column: 'Email', confirm_enabled: 1 }, rows)).toBe(1);
    expect(badAddressCount({ email_column: 'Email', confirm_enabled: 0 }, rows)).toBe(0);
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
    expect(() => sanitizeForm({ ...base, sheetUrl: 'https://forms.gle/x' })).toThrow(/Liên kết/);
    expect(() => sanitizeForm({ ...base, notifyEmails: 'btc@x.vn, sai' })).toThrow(/sai/);
    expect(() => sanitizeForm({ ...base, dailyCap: 1000 })).toThrow();
    expect(sanitizeForm({ ...base, confirmEnabled: false, notifyEmails: 'BTC@x.vn; btc@x.vn' }).notifyEmails).toEqual(['btc@x.vn']);
  });
});

describe('reading only what is new (Plan AE 3.5)', () => {
  const H = ['Dấu thời gian', 'Họ tên', 'Email'];
  const r = (i: number) => [`29/09/2026 10:0${i}`, `Người ${i}`, `n${i}@x.vn`];

  it('a full read sends what is past last_row and remembers the last row by position and hash', () => {
    const { fresh, cursor } = fullRead([H, r(1), r(2), r(3)], 1);
    expect(fresh.map((x) => x['Họ tên'])).toEqual(['Người 2', 'Người 3']);
    expect(cursor).toEqual({ lastRow: 3, lastPos: 4, lastHash: rowHash(r(3)) });
  });

  it('a tail read gives the new answers, skipping blank rows, and moves the cursor', () => {
    const cursor = { lastRow: 3, lastPos: 4, lastHash: rowHash(r(3)) };
    const out = tailRead(H, [r(3), r(4), ['', '', ''], r(5)], cursor)!;
    expect(out.fresh.map((x) => x.Email)).toEqual(['n4@x.vn', 'n5@x.vn']);
    expect(out.cursor).toEqual({ lastRow: 5, lastPos: 7, lastHash: rowHash(r(5)) });
    expect(tailRead(H, [r(3)], cursor)).toEqual({ fresh: [], cursor });
  });

  it('falls back to a full read when the remembered row is gone or changed, or never known', () => {
    const cursor = { lastRow: 3, lastPos: 4, lastHash: rowHash(r(3)) };
    expect(tailRead(H, [r(4), r(5)], cursor)).toBeNull();
    expect(tailRead(H, [], cursor)).toBeNull();
    expect(tailRead(H, [r(3)], { lastRow: 3, lastPos: null, lastHash: null })).toBeNull();
  });

  it('over a run of appends, tail reads send exactly what full reads would', () => {
    const sheet = [H, r(1)];
    let full = fullRead(sheet, 0).cursor;
    let tail = full;
    const sentFull: string[] = [];
    const sentTail: string[] = [];
    for (let i = 2; i <= 7; i++) {
      sheet.push(r(i));
      if (i === 5) sheet.push(['', '', '']);
      const f = fullRead(sheet, full.lastRow);
      sentFull.push(...f.fresh.map((x) => x.Email!));
      full = f.cursor;
      const t = tailRead(H, sheet.slice(tail.lastPos! - 1), tail)!;
      sentTail.push(...t.fresh.map((x) => x.Email!));
      tail = t.cursor;
    }
    expect(sentTail).toEqual(sentFull);
    expect(tail.lastRow).toBe(full.lastRow);
  });

  it('the hash never carries what the row says', () => {
    expect(rowHash(r(1))).not.toContain('n1@x.vn');
    expect(rowHash(r(1))).toBe(rowHash([...r(1)]));
    expect(rowHash(r(1))).not.toBe(rowHash(r(2)));
  });
});
