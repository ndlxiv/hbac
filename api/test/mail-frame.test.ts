import { sqliteD1 } from './support/sqlite-d1';
import { MAIL_CLIP_BYTES } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { checkMailHtml } from '../src/mail/render-html';
import { payTo } from '../src/lib/qr';
import { templates } from '../src/mail/templates';

// Plan CS (28/11/2026): every mail the system sends wears one frame, after the letters of the big firms' Management
// Trainee programmes, with its one button in the middle and, wherever it asks for a transfer, the QR and its words.

const APP = 'https://hbac.io.vn';
const bank = { bankCode: 'TCB', bankNumber: '19031234567', bankOwner: 'TRAN QUOC BAO', bankName: 'Techcombank' };
const bill = (pay: ReturnType<typeof payTo>) => ({
  memberName: 'Nguyễn Minh Anh', billId: 18, publicId: 'b1', description: 'Mua nước họp ban', amount: 160000,
  payerName: 'Trần Quốc Bảo', pay, dueDate: '05/12/2026', appUrl: APP,
});

const all = (): Array<[string, { subject: string; html: string }]> => [
  ['otp', templates.otp('482913', 'HBAC')],
  ['announcement', templates.announcement({ fullName: 'An', title: 'Họp', body: 'Nội dung', appUrl: APP }, 'HBAC')],
  ['notification', templates.notification({ fullName: 'An', title: 'Việc mới', body: 'x', link: '/tasks', appUrl: APP }, 'HBAC')],
  ['passwordReset', templates.passwordReset({ fullName: 'An', email: 'a@b.vn', link: `${APP}/login?reset=x`, minutes: 15, appUrl: APP }, 'HBAC')],
  ['invite', templates.invite({ fullName: 'An', email: 'a@b.vn', genName: 'Gen 8', appUrl: APP }, 'HBAC')],
  ['accountChange', templates.accountChange({ fullName: 'An', what: 'emailChanged', oldEmail: 'a@b.vn', newEmail: 'c@d.vn', appUrl: APP }, 'HBAC')],
  ['billNotice', templates.billNotice(bill(payTo(bank, 160000, 'HBAC 18 ANH')), 'HBAC')],
  ['reminder', templates.reminder({ ...bill(payTo(bank, 160000, 'HBAC 18 ANH')), daysOverdue: 3 }, 'HBAC')],
  ['rejection', templates.rejection({ creatorName: 'An', billId: 18, description: 'x', total: 1000, reason: 'Thiếu hoá đơn' }, 'HBAC')],
  ['approvalDigest', templates.approvalDigest({ ownerName: 'An', items: [{ memberName: 'Bình', description: 'x', amount: 1000 }], appUrl: APP }, 'HBAC')],
];

describe('the system mails\' frame (Plan CS)', () => {
  it('every mail wears it: the mark, a title, "Trân trọng," and the foot', () => {
    for (const [name, m] of all()) {
      expect(m.html, name).toContain('logo/icon-96.png');
      expect(m.html, name).toMatch(/<h1 [^>]*>[^<]+<\/h1>/);
      expect(m.html, name).toContain('Trân trọng,</td>');
      expect(m.html, name).toContain('Email được gửi tự động');
    }
  });

  it('reads on a phone (28/11/2026): no full club name at the top, no Ban signing every mail', () => {
    for (const [name, m] of all()) {
      expect(m.html, name).not.toContain('HUST Business Analytics Club');
      expect(m.html, name).not.toContain('Ban Điều hành');
      // The mark and the name are two cells of one row: the name never drops under the mark, and may wrap in its cell.
      expect(m.html, name).toMatch(/icon-96\.png[^>]*><\/td>\s*<td style="vertical-align:middle;padding-left:10px;[^"]*">HBAC<\/td>/);
      // A long CLUB_NAME (Cài đặt takes up to 50 characters) wraps in its cell rather than widening the letter.
      expect(m.html, name).not.toMatch(/padding-left:10px;[^"]*nowrap/);
    }
  });

  it('a button stands in the middle of the letter', () => {
    for (const [name, m] of all()) {
      if (!/style="display:inline-block;padding:12px 28px/.test(m.html)) continue;
      expect(m.html, name).toMatch(/<table role="presentation" align="center"[^>]*margin:28px auto/);
    }
  });

  it('asking for a transfer, the QR in the middle, and no table of the facts under it (taken off 28/11/2026)', () => {
    for (const html of [all()[6]![1].html, all()[7]![1].html]) {
      expect(html).toContain('Quét mã để chuyển khoản');
      expect(html).toMatch(/<img src="https:\/\/img\.vietqr\.io\/image\/TCB-19031234567-compact2\.png\?[^"]+" width="200"/);
      expect(html).not.toContain('Số tài khoản');
      expect(html).not.toContain('Techcombank (TCB)');
    }
  });

  it('with no complete account, says so and shows no broken picture', () => {
    const { html } = templates.billNotice(bill(payTo({ ...bank, bankNumber: '' }, 160000, 'x')), 'HBAC');
    expect(html).not.toContain('img.vietqr.io');
    expect(html).toContain('Trần Quốc Bảo chưa cập nhật tài khoản ngân hàng');
  });

  it('a notification that asks for a transfer carries it; others do not', () => {
    const owed = templates.notification({ fullName: 'An', title: 'Người ứng báo chưa nhận được tiền', body: 'x', link: '/portal?bill=b1', appUrl: APP, pay: payTo(bank, 50000, 'HBAC 18 AN'), payWhose: 'Bảo' }, 'HBAC');
    expect(owed.html).toContain('img.vietqr.io');
    expect(all()[2]![1].html).not.toContain('Quét mã để chuyển khoản');
  });

  it('what people typed stays text', () => {
    const { html } = templates.billNotice({ ...bill(null), memberName: '<script>x</script>', description: '<img src=x onerror=1>' }, 'HBAC');
    expect(html).not.toContain('<script>x');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;script&gt;');
  });
});

describe('the six templates of migration 0063, as 0064 left them (Plan CS 2)', () => {
  const db = sqliteD1();
  const bodies = (db.raw.prepare("SELECT body FROM mail_templates WHERE name LIKE 'Sự kiện: %' OR name LIKE 'Đối tác: %' ORDER BY sort_order").all() as Array<{ body: string }>).map((r) => r.body);

  it('are six, and the sanitizer takes nothing out of any', () => {
    expect(bodies).toHaveLength(6);
    for (const html of bodies) {
      const check = checkMailHtml(html, 'https://hbac.io.vn', 'Bạn nhận mail này vì đã đăng ký.');
      expect(check.removed, html.slice(0, 200)).toEqual([]);
      expect(check.bytes).toBeLessThan(MAIL_CLIP_BYTES);
    }
  });

  it('read on a phone: the mark and short name only on top, ending at "Trân trọng,"', () => {
    for (const html of bodies) {
      expect(html).not.toContain('HUST Business Analytics Club');
      expect(html).not.toMatch(/Trân trọng,<br><strong/);
      expect(html).toContain('white-space:nowrap;">HBAC</td>');
    }
  });

  it('centre their one button and carry no middle dot or em dash', () => {
    for (const html of bodies) {
      expect(html).toMatch(/<table role="presentation" align="center"[^>]*margin:28px auto/);
      expect(html).not.toMatch(/[·—]/);
    }
  });
});

describe('a long club name (review 28/11/2026)', () => {
  it('may wrap beside the mark, so the letter never grows wider than a phone', () => {
    const long = 'Câu lạc bộ Phân tích Kinh doanh Bách khoa Hà Nội';
    const { html } = templates.otp('123456', long);
    expect(html).toMatch(new RegExp(`<td style="vertical-align:middle;padding-left:10px;[^"]*">${long}</td>`));
    expect(html).not.toMatch(/padding-left:10px;[^"]*nowrap/);
  });
});
