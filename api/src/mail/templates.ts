import { formatMoney } from '@hbac/contract';
import type { CalendarLinks } from './calendar-links';
/**
 * Email templates.
 *
 * Extracted from the inline HTML strings that used to sit in the middle of the
 * Apps Script business logic, so they can be read, tested and previewed on
 * their own.
 */

/** Escapes text before it goes into an HTML body. Member names are user input. */
/**
 * An in-app link for an email: a real path, not the old hash-router form;
 * PUBLIC_APP_URL may or may not end in a slash, so never produce `//portal`.
 */
export function appLink(appUrl: string, path: string): string {
  return `${String(appUrl ?? '').replace(/\/+$/, '')}${path}`;
}

export function escapeHtml(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const money = formatMoney;

/*
 * The frame of every mail the system sends (Plan CS, 28/11/2026), after the letters of the big firms' Management
 * Trainee programmes: a light grey page, a white letter 600 px wide with a thin edge, a 4 px bar in the accent colour
 * on top, the club's mark and name, a small coloured label over a large navy title, the facts in a two-column table,
 * one button in the middle, "Trân trọng,", and a grey foot. On a phone (28/11/2026) the club's full name at the top right
 * pushed the mark and name onto two lines: only the mark and the club's name stand there now, the name in a cell of its
 * own beside the mark (it may wrap there, so a long CLUB_NAME never makes the letter wider than the screen), the signature is only
 * "Trân trọng," (not every mail is the Ban Điều hành's), and the foot names the club once. Tables and inline styles only, as mail apps want them.
 */
const NAVY = '#0b1f3a';
const INK = '#334155';
const MUTED = '#64748b';
const LINE = '#e5e9f0';
const FONT = "'Segoe UI','Helvetica Neue',Helvetica,Arial,sans-serif";

function layout(accent: string, eyebrow: string, title: string, body: string, opts: { appUrl?: string; clubName?: string } = {}): string {
  const club = escapeHtml(opts.clubName || 'HBAC');
  const home = opts.appUrl ? escapeHtml(String(opts.appUrl).replace(/\/+$/, '')) : 'https://hbac.io.vn';
  return `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background-color:#f4f6f9;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f6f9;"><tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid ${LINE};border-radius:8px;font-family:${FONT};color:${INK};">
<tr><td style="height:4px;line-height:4px;font-size:0;background-color:${accent};border-radius:8px 8px 0 0;">&nbsp;</td></tr>
<tr><td style="padding:22px 40px 18px;border-bottom:1px solid #eef1f5;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;"><img src="https://hbac.io.vn/logo/icon-96.png" width="32" height="32" alt="${club}" style="display:block;border:0;border-radius:6px;"></td>
<td style="vertical-align:middle;padding-left:10px;font-size:16px;line-height:1.3;font-weight:700;color:${NAVY};">${club}</td>
</tr></table>
</td></tr>
<tr><td style="padding:32px 40px 8px;">
<p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:${accent};">${escapeHtml(eyebrow)}</p>
<h1 style="margin:0 0 20px;font-size:24px;line-height:1.3;font-weight:700;color:${NAVY};">${escapeHtml(title)}</h1>
<div style="font-size:15px;line-height:1.65;">${body}</div>
</td></tr>
<tr><td style="padding:8px 40px 32px;font-size:15px;line-height:1.65;">Trân trọng,</td></tr>
<tr><td style="padding:20px 40px;background-color:#f8fafc;border-top:1px solid #eef1f5;border-radius:0 0 8px 8px;font-size:12px;line-height:1.6;color:${MUTED};">
<strong style="color:${INK};">${club}</strong><br>Đại học Bách khoa Hà Nội<br><a href="${home}" style="color:#0369a1;text-decoration:none;">${home.replace(/^https?:\/\//, '')}</a><br>Email được gửi tự động từ hệ thống HBAC. Vui lòng không trả lời email này.
</td></tr>
</table></td></tr></table></body></html>`;
}

/** A paragraph of the letter's body. */
const para = (html: string, extra = ''): string => `<p style="margin:0 0 12px;${extra}">${html}</p>`;
const hello = (name: string): string => para(`Chào ${escapeHtml(name)},`);
/** A quieter line under the main text (how long a link lives, what to do if it was not you). */
const note = (html: string): string => para(html, `font-size:13px;color:${MUTED};`);

/** The facts in a two-column table: a grey label at the left, the value bold at the right. Values are HTML already escaped. */
function details(rows: Array<[string, string]>): string {
  const tr = rows
    .map(([k, v], i) => {
      const top = i === 0 ? '' : 'border-top:1px solid #eef1f5;';
      return `<tr><td style="padding:10px 16px;font-size:13px;color:${MUTED};width:40%;${top}">${escapeHtml(k)}</td><td style="padding:10px 16px;font-size:14px;font-weight:600;color:${NAVY};${top}">${v}</td></tr>`;
    })
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0;border:1px solid ${LINE};border-radius:6px;border-collapse:separate;">${tr}</table>`;
}

/** The one button, in the middle of the letter (asked 28/11/2026): a table cell holding a link, which Outlook draws. */
function button(label: string, href: string, accent: string = BRAND): string {
  return `<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:28px auto;"><tr><td align="center" style="background-color:${accent};border-radius:6px;"><a href="${escapeHtml(href)}" style="display:inline-block;padding:12px 28px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;">${escapeHtml(label)}</a></td></tr></table>`;
}

/** "Thêm vào lịch" under an event reminder's button (Plan DI F): two plain links, centred, quieter than the button. */
function calendarLine(c: CalendarLinks): string {
  const a = (href: string, label: string) => `<a href="${escapeHtml(href)}" style="color:#0369a1;font-weight:600;text-decoration:none;">${label}</a>`;
  return para(`Thêm vào lịch: ${a(c.google, 'Google Calendar')} hoặc ${a(c.outlook, 'Outlook')}`, `font-size:13px;color:${MUTED};text-align:center;margin-top:-12px;`);
}

/** Where the money goes, for a mail telling someone to transfer it (Plan CS). */
export interface PayTo {
  /** The VietQR picture, with the amount and the transfer's words already in it. */
  qrUrl: string;
  bankOwner: string;
  amount: number;
}

/**
 * "Quét mã để chuyển khoản" (Plan CS, asked 28/11/2026): every mail asking for a transfer carries the QR in the middle
 * (the image itself prints the account, owner and amount). The facts in words under it were taken off on the user's
 * word the same day. With no complete account the mail says so instead of showing a broken picture.
 */
function payBlock(p: PayTo | null, whose: string): string {
  if (!p || !p.qrUrl) {
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0;"><tr><td style="padding:14px 16px;background-color:#fffbeb;border:1px solid #fde68a;border-radius:6px;font-size:14px;color:#92400e;">${escapeHtml(whose)} chưa cập nhật tài khoản ngân hàng trên HBAC. Vui lòng liên hệ trực tiếp để chuyển khoản.</td></tr></table>`;
  }
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0;border:1px solid ${LINE};border-radius:6px;border-collapse:separate;">
<tr><td align="center" style="padding:20px 16px;"><p style="margin:0 0 12px;font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:${MUTED};">Quét mã để chuyển khoản</p><img src="${escapeHtml(p.qrUrl)}" width="200" alt="Mã QR chuyển khoản ${escapeHtml(money(p.amount))} cho ${escapeHtml(p.bankOwner)}" style="display:block;width:200px;max-width:100%;height:auto;border:0;margin:0 auto;"></td></tr>
</table>`;
}

const BRAND = '#0369a1';
const DANGER = '#be123c';

export interface BillNoticeVars {
  memberName: string;
  billId: number;
  publicId?: string;
  description: string;
  amount: number;
  payerName: string;
  /** Where to transfer (Plan CS): the payer's account, its QR and the transfer's words; null without a complete account. */
  pay: PayTo | null;
  /** The day it is due, dd/mm/yyyy, when known. */
  dueDate?: string;
  appUrl: string;
}

export const templates = {
  otp(code: string, clubName: string) {
    return {
      subject: `[${clubName}] Mã xác nhận`,
      html: layout(
        BRAND,
        'Mã xác nhận',
        'Mã xác nhận đăng nhập của bạn',
        `${para('Dùng mã dưới đây để tiếp tục trên HBAC.')}
         <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:24px auto;"><tr><td align="center" style="padding:16px 32px;background-color:#f0f9ff;border:1px solid #bae6fd;border-radius:8px;font-family:Consolas,Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:${NAVY};">${escapeHtml(code)}</td></tr></table>
         ${note('Mã có hiệu lực trong 10 phút. Nếu bạn không yêu cầu mã này, hãy bỏ qua email.')}`,
        { clubName },
      ),
    };
  },

  /** A hand-written announcement, by email. The body is text: escaped, line breaks kept. */
  announcement(v: { fullName: string; title: string; body: string; appUrl: string }, clubName: string) {
    const inbox = appLink(v.appUrl, '/notifications');
    const body = escapeHtml(v.body).replace(/\r?\n/g, '<br>');
    return {
      subject: `[${clubName}] ${v.title}`,
      html: layout(
        BRAND,
        'Thông báo',
        v.title,
        `${hello(v.fullName)}${body ? para(body) : ''}${button('Xem thông báo', inbox)}`,
        { appUrl: v.appUrl, clubName },
      ),
    };
  },

  /**
   * A notification's mail (Plan CL 3): what the bell says, and one button to where the reader acts on it. The text is
   * the notification's own, escaped; the link is the app's own path (safeInternalLink), joined to the app's address.
   * `pay` (Plan CS): the reader still owes, or is to pay the fund's money back, so the transfer's QR goes with it.
   */
  notification(v: { fullName: string; title: string; body: string; link: string; action?: string; appUrl: string; pay?: PayTo | null; payWhose?: string; calendar?: CalendarLinks | null }, clubName: string) {
    const target = appLink(v.appUrl, v.link || '/notifications');
    const body = escapeHtml(v.body).replace(/\r?\n/g, '<br>');
    const text = [`Xin chào ${v.fullName},`, '', v.title, ...(v.body ? [v.body] : []), '', `${v.action ?? 'Xem chi tiết'}: ${target}`, ...(v.calendar ? ['', `Thêm vào Google Calendar: ${v.calendar.google}`, `Thêm vào Outlook: ${v.calendar.outlook}`] : [])].join('\n');
    return {
      subject: `[${clubName}] ${v.title}`,
      html: layout(
        BRAND,
        'Cần bạn xử lý',
        v.title,
        `${hello(v.fullName)}${body ? para(body) : ''}${v.pay !== undefined ? payBlock(v.pay, v.payWhose ?? 'Người nhận tiền') : ''}${button(v.action ?? 'Xem chi tiết', target)}${v.calendar ? calendarLine(v.calendar) : ''}`,
        { appUrl: v.appUrl, clubName },
      ),
      text,
    };
  },

  /** A link that sets a new password (Plan AG), sent by an administrator. The link is the credential: it lives 15 minutes. */
  passwordReset(v: { fullName: string; email: string; link: string; minutes: number; appUrl: string }, clubName: string) {
    const login = appLink(v.appUrl, '/login');
    return {
      subject: `[${clubName}] Đặt mật khẩu tài khoản`,
      html: layout(
        BRAND,
        'Bảo mật tài khoản',
        'Đặt mật khẩu cho tài khoản của bạn',
        `${hello(v.fullName)}
         ${para(`Quản trị viên ${escapeHtml(clubName)} đã gửi liên kết đặt mật khẩu cho tài khoản <strong style="color:${NAVY};">${escapeHtml(v.email)}</strong>. Bấm nút dưới đây để đặt mật khẩu mới.`)}
         ${button('Đặt mật khẩu', v.link)}
         ${note(`Liên kết chỉ dùng được một lần và hết hạn sau ${v.minutes} phút. Sau thời hạn này, hãy chọn "Quên mật khẩu?" tại <a href="${escapeHtml(login)}" style="color:${BRAND};">trang đăng nhập</a>.`)}`,
        { appUrl: v.appUrl, clubName },
      ),
    };
  },

  /**
   * Welcome for a member added in a gen change. Deliberately carries NO code:
   * an OTP lives 10 minutes, and people open a welcome email days later. It
   * sends them to sign in, where "Lần đầu / Quên mật khẩu" issues a fresh code.
   */
  invite(v: { fullName: string; email: string; genName: string; appUrl: string }, clubName: string) {
    const login = appLink(v.appUrl, '/login');
    return {
      subject: `[${clubName}] Chào mừng bạn đến với ${clubName}`,
      html: layout(
        BRAND,
        'Chào mừng thành viên mới',
        `Chào mừng bạn đến với ${clubName}`,
        `${hello(v.fullName)}
         ${para(`Bạn đã chính thức là thành viên ${escapeHtml(clubName)}. Tài khoản HBAC của bạn đã sẵn sàng.`)}
         ${details([
           ['Khoá', escapeHtml(v.genName)],
           ['Email đăng nhập', escapeHtml(v.email)],
         ])}
         ${para('Để đăng nhập lần đầu, chọn <strong>"Quên mật khẩu?"</strong> tại trang đăng nhập và nhập email trên để nhận mã đặt mật khẩu.')}
         ${button('Đăng nhập', login)}`,
        { appUrl: v.appUrl, clubName },
      ),
    };
  },

  /**
   * Plan CN 2: a change an administrator made to someone's account. A member who is locked cannot open the app, so
   * this goes by mail, not in-app. `what` picks the wording.
   */
  accountChange(v: { fullName: string; what: 'locked' | 'unlocked' | 'emailChanged'; oldEmail?: string; newEmail?: string; appUrl: string }, clubName: string) {
    const login = appLink(v.appUrl, '/login');
    const copy = {
      locked: {
        subject: `[${clubName}] Tài khoản của bạn đã bị khoá`,
        title: 'Tài khoản của bạn đã bị khoá',
        text: `${para(`Quản trị viên đã khoá tài khoản của bạn tại ${escapeHtml(clubName)}. Bạn chưa thể đăng nhập cho đến khi tài khoản được mở lại.`)}${note('Nếu bạn nghĩ đây là nhầm lẫn, hãy liên hệ ban quản trị CLB.')}`,
        button: '',
      },
      unlocked: {
        subject: `[${clubName}] Tài khoản của bạn đã được mở lại`,
        title: 'Tài khoản của bạn đã được mở lại',
        text: para(`Quản trị viên đã mở lại tài khoản của bạn tại ${escapeHtml(clubName)}. Bạn có thể đăng nhập bình thường.`),
        button: 'Đăng nhập',
      },
      emailChanged: {
        subject: `[${clubName}] Email đăng nhập của bạn đã đổi`,
        title: 'Email đăng nhập của bạn đã đổi',
        text: `${para(`Quản trị viên đã đổi email đăng nhập của tài khoản bạn tại ${escapeHtml(clubName)}.`)}${details([
          ...(v.oldEmail ? ([['Email cũ', escapeHtml(v.oldEmail)]] as Array<[string, string]>) : []),
          ...(v.newEmail ? ([['Email mới', escapeHtml(v.newEmail)]] as Array<[string, string]>) : []),
        ])}${note('Từ nay hãy dùng email mới để đăng nhập. Nếu bạn không biết về thay đổi này, hãy liên hệ ban quản trị CLB ngay.')}`,
        button: 'Đăng nhập',
      },
    }[v.what];
    return {
      subject: copy.subject,
      html: layout(
        v.what === 'locked' ? DANGER : BRAND,
        'Tài khoản',
        copy.title,
        `${hello(v.fullName)}${copy.text}${copy.button ? button(copy.button, login) : ''}`,
        { appUrl: v.appUrl, clubName },
      ),
    };
  },

  billNotice(v: BillNoticeVars, clubName: string) {
    const open = appLink(v.appUrl, `/portal?bill=${v.publicId ?? v.billId}`);
    return {
      subject: `[${clubName}] Khoản cần thanh toán #${v.billId}`,
      html: layout(
        BRAND,
        'Khoản cần thanh toán',
        `Bạn có một khoản cần thanh toán #${v.billId}`,
        `${hello(v.memberName)}
         ${para('Khoản chi dưới đây có phần của bạn. Vui lòng chuyển khoản cho người ứng tiền, rồi bấm "Đã chuyển" trên HBAC.')}
         ${details([
           ['Nội dung', escapeHtml(v.description)],
           ['Số tiền của bạn', `<span style="color:${BRAND};">${escapeHtml(money(v.amount))}</span>`],
           ['Người ứng', escapeHtml(v.payerName)],
           ...(v.dueDate ? ([['Hạn thanh toán', escapeHtml(v.dueDate)]] as Array<[string, string]>) : []),
         ])}
         ${payBlock(v.pay, v.payerName)}
         ${button('Xem và báo đã chuyển', open)}`,
        { appUrl: v.appUrl, clubName },
      ),
    };
  },

  reminder(v: BillNoticeVars & { daysOverdue: number }, clubName: string) {
    const open = appLink(v.appUrl, `/portal?bill=${v.publicId ?? v.billId}`);
    return {
      subject: `[${clubName}] Nhắc thanh toán khoản #${v.billId}`,
      html: layout(
        DANGER,
        'Nhắc thanh toán',
        v.daysOverdue > 0 ? `Khoản #${v.billId} đã quá hạn ${v.daysOverdue} ngày` : `Khoản #${v.billId} chưa được thanh toán`,
        `${hello(v.memberName)}
         ${para(v.daysOverdue > 0 ? `Khoản dưới đây đã quá hạn <strong style="color:${DANGER};">${v.daysOverdue} ngày</strong>. Vui lòng thanh toán sớm.` : 'Khoản dưới đây vẫn chưa được thanh toán. Vui lòng thanh toán sớm.')}
         ${details([
           ['Nội dung', escapeHtml(v.description)],
           ['Số tiền của bạn', `<span style="color:${DANGER};">${escapeHtml(money(v.amount))}</span>`],
           ['Người ứng', escapeHtml(v.payerName)],
           ...(v.dueDate ? ([['Hạn thanh toán', escapeHtml(v.dueDate)]] as Array<[string, string]>) : []),
         ])}
         ${payBlock(v.pay, v.payerName)}
         ${button('Thanh toán ngay', open, DANGER)}`,
        { appUrl: v.appUrl, clubName },
      ),
    };
  },

  rejection(v: { creatorName: string; billId: number; description: string; total: number; reason: string }, clubName: string) {
    return {
      subject: `[${clubName}] Khoản #${v.billId} bị từ chối`,
      html: layout(
        DANGER,
        'Khoản bị từ chối',
        `Khoản #${v.billId} chưa được duyệt`,
        `${hello(v.creatorName)}
         ${para('Khoản dưới đây không được duyệt. Bạn có thể sửa theo lý do bên dưới và gửi duyệt lại.')}
         ${details([
           ['Khoản', `#${v.billId}: ${escapeHtml(v.description)}`],
           ['Tổng tiền', escapeHtml(money(v.total))],
           ['Lý do', escapeHtml(v.reason)],
         ])}`,
        { clubName },
      ),
    };
  },

  approvalDigest(v: { ownerName: string; items: Array<{ memberName: string; description: string; amount: number }>; appUrl: string }, clubName: string) {
    const rows = v.items
      .map((it, i) => {
        const top = i === 0 ? '' : 'border-top:1px solid #eef1f5;';
        return `<tr><td style="padding:10px 16px;font-size:14px;font-weight:600;color:${NAVY};${top}">${escapeHtml(it.memberName)}</td><td style="padding:10px 16px;font-size:13px;color:${MUTED};${top}">${escapeHtml(it.description)}</td><td align="right" style="padding:10px 16px;font-size:14px;font-weight:700;color:${BRAND};white-space:nowrap;${top}">${escapeHtml(money(it.amount))}</td></tr>`;
      })
      .join('');
    return {
      subject: `[${clubName}] ${v.items.length} khoản thanh toán chờ xác nhận`,
      html: layout(
        BRAND,
        'Chờ bạn xác nhận',
        `${v.items.length} khoản đang chờ bạn xác nhận`,
        `${hello(v.ownerName)}
         ${para('Những người dưới đây báo đã chuyển tiền cho bạn. Hãy kiểm tra tài khoản và xác nhận trên HBAC.')}
         <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0;border:1px solid ${LINE};border-radius:6px;border-collapse:separate;">${rows}</table>
         ${button('Xác nhận đã nhận tiền', appLink(v.appUrl, '/approvals'))}`,
        { appUrl: v.appUrl, clubName },
      ),
    };
  },
};
