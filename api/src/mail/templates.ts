import { formatMoney } from '@hbac/contract';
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

function layout(accent: string, heading: string, body: string): string {
  return `
<div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #333; line-height: 1.6; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
  <div style="background-color: ${accent}; padding: 20px; text-align: center;">
    <h2 style="color: white; margin: 0; font-size: 20px;">${escapeHtml(heading)}</h2>
  </div>
  <div style="padding: 30px;">${body}</div>
  <div style="background-color: #f8fafc; padding: 16px; text-align: center; font-size: 12px; color: #94a3b8;">
    Email được gửi tự động từ hệ thống HBAC. Vui lòng không trả lời email này.
  </div>
</div>`.trim();
}

const BRAND = '#0ea5e9';
const DANGER = '#ef4444';

export interface BillNoticeVars {
  memberName: string;
  billId: number;
  publicId?: string;
  description: string;
  amount: number;
  payerName: string;
  transferContent: string;
  qrUrl: string;
  appUrl: string;
}

export const templates = {
  otp(code: string, clubName: string) {
    return {
      subject: `[${clubName}] Mã xác nhận`,
      html: layout(
        BRAND,
        'MÃ XÁC NHẬN',
        `<p style="text-align:center;">Mã xác nhận của bạn là:</p>
         <p style="text-align:center; font-size:34px; font-weight:bold; letter-spacing:8px; color:${BRAND}; margin:18px 0;">${escapeHtml(code)}</p>
         <p style="text-align:center; font-size:13px; color:#64748b;">Mã có hiệu lực trong 10 phút. Nếu bạn không yêu cầu mã này, vui lòng bỏ qua email.</p>`,
      ),
    };
  },

  /**
   * Welcome for a member added in a gen change. Deliberately carries NO code:
   * an OTP lives 10 minutes, and people open a welcome email days later. It
   * sends them to sign in, where "Lần đầu / Quên mật khẩu" issues a fresh code.
   */
  /** A hand-written announcement, by email. The body is text: escaped, line breaks kept. */
  announcement(v: { fullName: string; title: string; body: string; appUrl: string }, clubName: string) {
    const inbox = appLink(v.appUrl, '/notifications');
    const body = escapeHtml(v.body).replace(/\r?\n/g, '<br>');
    return {
      subject: `[${clubName}] ${v.title}`,
      html: layout(
        BRAND,
        'THÔNG BÁO',
        `<p>Xin chào <strong>${escapeHtml(v.fullName)}</strong>,</p>
         <p style="font-size:17px; font-weight:bold; margin:16px 0 8px;">${escapeHtml(v.title)}</p>
         ${body ? `<p>${body}</p>` : ''}
         <p style="text-align:center; margin:24px 0;">
           <a href="${escapeHtml(inbox)}" style="background-color:${BRAND}; color:white; padding:12px 24px; border-radius:8px; text-decoration:none; font-weight:bold;">Xem thông báo</a>
         </p>`,
      ),
    };
  },

  /**
   * A notification's mail (Plan CL 3): what the bell says, and one button to where the reader acts on it. The text is
   * the notification's own, escaped; the link is the app's own path (safeInternalLink), joined to the app's address.
   */
  notification(v: { fullName: string; title: string; body: string; link: string; action?: string; appUrl: string }, clubName: string) {
    const target = appLink(v.appUrl, v.link || '/notifications');
    const body = escapeHtml(v.body).replace(/\r?\n/g, '<br>');
    const text = [`Xin chào ${v.fullName},`, '', v.title, ...(v.body ? [v.body] : []), '', `${v.action ?? 'Mở trên HBAC Hub'}: ${target}`].join('\n');
    return {
      subject: `[${clubName}] ${v.title}`,
      html: layout(
        BRAND,
        'CẦN BẠN XỬ LÝ',
        `<p>Xin chào <strong>${escapeHtml(v.fullName)}</strong>,</p>
         <p style="font-size:17px; font-weight:bold; margin:16px 0 8px;">${escapeHtml(v.title)}</p>
         ${body ? `<p>${body}</p>` : ''}
         <p style="text-align:center; margin:24px 0;">
           <a href="${escapeHtml(target)}" style="background-color:${BRAND}; color:white; padding:12px 24px; border-radius:8px; text-decoration:none; font-weight:bold;">${escapeHtml(v.action ?? 'Mở trên HBAC Hub')}</a>
         </p>`,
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
        'ĐẶT MẬT KHẨU',
        `<p>Xin chào <strong>${escapeHtml(v.fullName)}</strong>,</p>
         <p>Quản trị viên ${escapeHtml(clubName)} đã gửi liên kết đặt mật khẩu cho tài khoản <strong>${escapeHtml(v.email)}</strong>.
            Vui lòng bấm nút dưới đây để đặt mật khẩu mới.</p>
         <p style="text-align:center; margin:24px 0;">
           <a href="${escapeHtml(v.link)}" style="background-color:${BRAND}; color:white; padding:12px 24px; border-radius:8px; text-decoration:none; font-weight:bold;">Đặt mật khẩu</a>
         </p>
         <p style="font-size:13px; color:#64748b;">Liên kết chỉ dùng được một lần và hết hạn sau ${v.minutes} phút. Sau thời hạn này,
            vui lòng chọn "Quên mật khẩu?" tại <a href="${escapeHtml(login)}">trang đăng nhập</a>.</p>`,
      ),
    };
  },

  invite(v: { fullName: string; email: string; genName: string; appUrl: string }, clubName: string) {
    const login = appLink(v.appUrl, '/login');
    return {
      subject: `[${clubName}] Chào mừng bạn đến với ${clubName}`,
      html: layout(
        BRAND,
        'CHÀO MỪNG THÀNH VIÊN MỚI',
        `<p>Xin chào <strong>${escapeHtml(v.fullName)}</strong>,</p>
         <p>Bạn đã được thêm vào ${escapeHtml(clubName)} (${escapeHtml(v.genName)}) với email <strong>${escapeHtml(v.email)}</strong>.</p>
         <p>Để đăng nhập lần đầu, vui lòng chọn <strong>"Quên mật khẩu?"</strong> tại trang đăng nhập và nhập email trên để nhận mã đặt mật khẩu.</p>
         <p style="text-align:center; margin:24px 0;">
           <a href="${escapeHtml(login)}" style="background-color:${BRAND}; color:white; padding:12px 24px; border-radius:8px; text-decoration:none; font-weight:bold;">Đăng nhập</a>
         </p>`,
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
        heading: 'TÀI KHOẢN BỊ KHOÁ',
        text: `<p>Quản trị viên đã khoá tài khoản của bạn tại ${escapeHtml(clubName)}. Bạn chưa thể đăng nhập cho đến khi tài khoản được mở lại.</p>
               <p>Nếu bạn nghĩ đây là nhầm lẫn, hãy liên hệ ban quản trị CLB để được mở lại.</p>`,
        button: '',
      },
      unlocked: {
        subject: `[${clubName}] Tài khoản của bạn đã được mở lại`,
        heading: 'TÀI KHOẢN ĐÃ MỞ LẠI',
        text: `<p>Quản trị viên đã mở lại tài khoản của bạn tại ${escapeHtml(clubName)}. Bạn có thể đăng nhập bình thường.</p>`,
        button: 'Đăng nhập',
      },
      emailChanged: {
        subject: `[${clubName}] Email đăng nhập của bạn đã đổi`,
        heading: 'EMAIL ĐĂNG NHẬP ĐÃ ĐỔI',
        text: `<p>Quản trị viên đã đổi email của tài khoản bạn tại ${escapeHtml(clubName)}${v.oldEmail ? ` từ <strong>${escapeHtml(v.oldEmail)}</strong>` : ''}${v.newEmail ? ` sang <strong>${escapeHtml(v.newEmail)}</strong>` : ''}.</p>
               <p>Từ nay hãy dùng email mới để đăng nhập. Nếu bạn không biết về thay đổi này, hãy liên hệ ban quản trị CLB ngay.</p>`,
        button: 'Đăng nhập',
      },
    }[v.what];
    return {
      subject: copy.subject,
      html: layout(
        v.what === 'locked' ? DANGER : BRAND,
        copy.heading,
        `<p>Xin chào <strong>${escapeHtml(v.fullName)}</strong>,</p>${copy.text}${
          copy.button
            ? `<p style="text-align:center; margin:24px 0;"><a href="${escapeHtml(login)}" style="background-color:${BRAND}; color:white; padding:12px 24px; border-radius:8px; text-decoration:none; font-weight:bold;">${copy.button}</a></p>`
            : ''
        }`,
      ),
    };
  },

  billNotice(v: BillNoticeVars, clubName: string) {
    return {
      subject: `[${clubName}] Khoản cần thanh toán #${v.billId}`,
      html: layout(
        BRAND,
        'KHOẢN CẦN THANH TOÁN',
        `<p>Xin chào <strong>${escapeHtml(v.memberName)}</strong>,</p>
         <p>Bạn có một khoản cần thanh toán như sau:</p>
         <table style="width:100%; border-collapse:collapse; margin:16px 0;">
           <tr><td style="padding:8px 0; color:#64748b;">Nội dung</td><td style="padding:8px 0; text-align:right; font-weight:600;">${escapeHtml(v.description)}</td></tr>
           <tr><td style="padding:8px 0; color:#64748b;">Số tiền</td><td style="padding:8px 0; text-align:right; font-weight:bold; color:${BRAND};">${money(v.amount)}</td></tr>
           <tr><td style="padding:8px 0; color:#64748b;">Người ứng</td><td style="padding:8px 0; text-align:right;">${escapeHtml(v.payerName)}</td></tr>
           <tr><td style="padding:8px 0; color:#64748b;">Nội dung chuyển khoản</td><td style="padding:8px 0; text-align:right; font-family:monospace; font-weight:600;">${escapeHtml(v.transferContent)}</td></tr>
         </table>
         ${v.qrUrl ? `<p style="text-align:center;"><img src="${escapeHtml(v.qrUrl)}" alt="VietQR" style="max-width:240px; width:100%;" /></p>` : ''}
         <p style="text-align:center; margin-top:20px;">
           <a href="${escapeHtml(appLink(v.appUrl, `/portal?bill=${v.publicId ?? v.billId}`))}" style="background-color:${BRAND}; color:white; padding:12px 24px; border-radius:8px; text-decoration:none; font-weight:bold;">Xem chi tiết</a>
         </p>`,
      ),
    };
  },

  reminder(v: BillNoticeVars & { daysOverdue: number }, clubName: string) {
    return {
      subject: `[${clubName}] Nhắc thanh toán khoản #${v.billId}`,
      html: layout(
        DANGER,
        'NHẮC THANH TOÁN',
        `<p>Xin chào <strong>${escapeHtml(v.memberName)}</strong>,</p>
         ${v.daysOverdue > 0
           ? `<p>Khoản dưới đây đã quá hạn <strong style="color:${DANGER};">${v.daysOverdue} ngày</strong>. Vui lòng thanh toán sớm.</p>`
           : '<p>Khoản dưới đây vẫn chưa được thanh toán. Vui lòng thanh toán sớm.</p>'}
         <table style="width:100%; border-collapse:collapse; margin:16px 0;">
           <tr><td style="padding:8px 0; color:#64748b;">Nội dung</td><td style="padding:8px 0; text-align:right; font-weight:600;">${escapeHtml(v.description)}</td></tr>
           <tr><td style="padding:8px 0; color:#64748b;">Số tiền</td><td style="padding:8px 0; text-align:right; font-weight:bold; color:${DANGER};">${money(v.amount)}</td></tr>
           <tr><td style="padding:8px 0; color:#64748b;">Nội dung chuyển khoản</td><td style="padding:8px 0; text-align:right; font-family:monospace; font-weight:600;">${escapeHtml(v.transferContent)}</td></tr>
         </table>
         ${v.qrUrl ? `<p style="text-align:center;"><img src="${escapeHtml(v.qrUrl)}" alt="VietQR" style="max-width:240px; width:100%;" /></p>` : ''}
         <p style="text-align:center; margin-top:20px;">
           <a href="${escapeHtml(appLink(v.appUrl, `/portal?bill=${v.publicId ?? v.billId}`))}" style="background-color:${DANGER}; color:white; padding:12px 24px; border-radius:8px; text-decoration:none; font-weight:bold;">Thanh toán</a>
         </p>`,
      ),
    };
  },

  rejection(v: { creatorName: string; billId: number; description: string; total: number; reason: string }, clubName: string) {
    return {
      subject: `[${clubName}] Khoản #${v.billId} bị từ chối`,
      html: layout(
        DANGER,
        'BILL BỊ TỪ CHỐI',
        `<p>Xin chào <strong>${escapeHtml(v.creatorName)}</strong>,</p>
         <p>Khoản <strong>#${v.billId}: ${escapeHtml(v.description)}</strong> (${money(v.total)}) không được duyệt.</p>
         <div style="background:#fef2f2; border-left:4px solid ${DANGER}; padding:12px 16px; margin:16px 0;">
           <p style="margin:0; color:#64748b; font-size:13px;">Lý do</p>
           <p style="margin:4px 0 0; font-weight:600;">${escapeHtml(v.reason)}</p>
         </div>
         <p style="font-size:13px; color:#64748b;">Bạn có thể điều chỉnh và tạo lại khoản.</p>`,
      ),
    };
  },

  approvalDigest(v: { ownerName: string; items: Array<{ memberName: string; description: string; amount: number }>; appUrl: string }, clubName: string) {
    const rows = v.items
      .map(
        (it) => `<tr>
          <td style="padding:12px 15px; border-bottom:1px solid #e2e8f0; font-size:14px;">${escapeHtml(it.memberName)}</td>
          <td style="padding:12px 15px; border-bottom:1px solid #e2e8f0; font-size:14px; color:#64748b;">${escapeHtml(it.description)}</td>
          <td style="padding:12px 15px; border-bottom:1px solid #e2e8f0; font-weight:bold; text-align:right; color:#0284c7;">${money(it.amount)}</td>
        </tr>`,
      )
      .join('');

    return {
      subject: `[${clubName}] ${v.items.length} khoản thanh toán chờ xác nhận`,
      html: layout(
        BRAND,
        'THANH TOÁN CHỜ XÁC NHẬN',
        `<p>Xin chào <strong>${escapeHtml(v.ownerName)}</strong>,</p>
         <p>Các khoản dưới đây đang chờ bạn xác nhận đã nhận tiền:</p>
         <table style="width:100%; border-collapse:collapse; margin:16px 0;">${rows}</table>
         <p style="text-align:center; margin-top:20px;">
           <a href="${escapeHtml(appLink(v.appUrl, '/approvals'))}" style="background-color:${BRAND}; color:white; padding:12px 24px; border-radius:8px; text-decoration:none; font-weight:bold;">Xác nhận</a>
         </p>`,
      ),
    };
  },
};
