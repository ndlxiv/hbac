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

const money = (n: number) => `${Number(n || 0).toLocaleString('vi-VN')} đ`;

function layout(accent: string, heading: string, body: string): string {
  return `
<div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #333; line-height: 1.6; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
  <div style="background-color: ${accent}; padding: 20px; text-align: center;">
    <h2 style="color: white; margin: 0; font-size: 20px;">${escapeHtml(heading)}</h2>
  </div>
  <div style="padding: 30px;">${body}</div>
  <div style="background-color: #f8fafc; padding: 16px; text-align: center; font-size: 12px; color: #94a3b8;">
    Email tự động từ hệ thống thành viên HBAC, vui lòng không trả lời.
  </div>
</div>`.trim();
}

const BRAND = '#0ea5e9';
const DANGER = '#ef4444';

export interface BillNoticeVars {
  memberName: string;
  billId: number;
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
      subject: `[${clubName}] Mã đăng nhập của bạn`,
      html: layout(
        BRAND,
        'MÃ ĐĂNG NHẬP',
        `<p style="text-align:center;">Mã xác nhận của bạn:</p>
         <p style="text-align:center; font-size:34px; font-weight:bold; letter-spacing:8px; color:${BRAND}; margin:18px 0;">${escapeHtml(code)}</p>
         <p style="text-align:center; font-size:13px; color:#64748b;">Mã có hiệu lực trong 10 phút. Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>`,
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
        `<p>Chào <strong>${escapeHtml(v.fullName)}</strong>,</p>
         <p style="font-size:17px; font-weight:bold; margin:16px 0 8px;">${escapeHtml(v.title)}</p>
         ${body ? `<p>${body}</p>` : ''}
         <p style="text-align:center; margin:24px 0;">
           <a href="${escapeHtml(inbox)}" style="background-color:${BRAND}; color:white; padding:12px 24px; border-radius:8px; text-decoration:none; font-weight:bold;">Xem trên HBAC Hub</a>
         </p>`,
      ),
    };
  },

  /** A link that sets a new password (Plan AG), sent by an administrator. The link is the credential: it lives 15 minutes. */
  passwordReset(v: { fullName: string; email: string; link: string; minutes: number; appUrl: string }, clubName: string) {
    const login = appLink(v.appUrl, '/login');
    return {
      subject: `[${clubName}] Đặt mật khẩu cho tài khoản của bạn`,
      html: layout(
        BRAND,
        'ĐẶT MẬT KHẨU',
        `<p>Chào <strong>${escapeHtml(v.fullName)}</strong>,</p>
         <p>Quản trị viên ${escapeHtml(clubName)} vừa gửi cho bạn link đặt mật khẩu cho tài khoản <strong>${escapeHtml(v.email)}</strong>.
            Bấm nút bên dưới, nhập mật khẩu mới hai lần là đăng nhập được ngay.</p>
         <p style="text-align:center; margin:24px 0;">
           <a href="${escapeHtml(v.link)}" style="background-color:${BRAND}; color:white; padding:12px 24px; border-radius:8px; text-decoration:none; font-weight:bold;">Đặt mật khẩu</a>
         </p>
         <p style="font-size:13px; color:#64748b;">Link chỉ dùng được <strong>một lần</strong> và hết hạn sau <strong>${v.minutes} phút</strong>.
            Hết hạn thì mở <a href="${escapeHtml(login)}">trang đăng nhập</a>, bấm "Quên mật khẩu?" để nhận mã.
            Không nhờ ai gửi thì bạn cứ bỏ qua email này; đừng chuyển tiếp nó cho người khác.</p>`,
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
        `<p>Chào <strong>${escapeHtml(v.fullName)}</strong>,</p>
         <p>Bạn đã được thêm vào ${escapeHtml(clubName)} (${escapeHtml(v.genName)}) với email <strong>${escapeHtml(v.email)}</strong>.</p>
         <p>Để đăng nhập lần đầu: mở trang đăng nhập, bấm <strong>"Quên mật khẩu?"</strong>, nhập email này để nhận mã rồi đặt mật khẩu.</p>
         <p style="text-align:center; margin:24px 0;">
           <a href="${escapeHtml(login)}" style="background-color:${BRAND}; color:white; padding:12px 24px; border-radius:8px; text-decoration:none; font-weight:bold;">Đăng nhập</a>
         </p>`,
      ),
    };
  },

  billNotice(v: BillNoticeVars, clubName: string) {
    return {
      subject: `[${clubName}] Thông báo chi phí mới #${v.billId}`,
      html: layout(
        BRAND,
        'KHOẢN CHI MỚI',
        `<p>Chào <strong>${escapeHtml(v.memberName)}</strong>,</p>
         <p>Bạn có một khoản cần thanh toán:</p>
         <table style="width:100%; border-collapse:collapse; margin:16px 0;">
           <tr><td style="padding:8px 0; color:#64748b;">Nội dung</td><td style="padding:8px 0; text-align:right; font-weight:600;">${escapeHtml(v.description)}</td></tr>
           <tr><td style="padding:8px 0; color:#64748b;">Số tiền</td><td style="padding:8px 0; text-align:right; font-weight:bold; color:${BRAND};">${money(v.amount)}</td></tr>
           <tr><td style="padding:8px 0; color:#64748b;">Người ứng</td><td style="padding:8px 0; text-align:right;">${escapeHtml(v.payerName)}</td></tr>
           <tr><td style="padding:8px 0; color:#64748b;">Nội dung CK</td><td style="padding:8px 0; text-align:right; font-family:monospace; font-weight:600;">${escapeHtml(v.transferContent)}</td></tr>
         </table>
         ${v.qrUrl ? `<p style="text-align:center;"><img src="${escapeHtml(v.qrUrl)}" alt="VietQR" style="max-width:240px; width:100%;" /></p>` : ''}
         <p style="text-align:center; margin-top:20px;">
           <a href="${escapeHtml(appLink(v.appUrl, `/portal?bill=${v.billId}`))}" style="background-color:${BRAND}; color:white; padding:12px 24px; border-radius:8px; text-decoration:none; font-weight:bold;">Xem chi tiết</a>
         </p>`,
      ),
    };
  },

  reminder(v: BillNoticeVars & { daysOverdue: number }, clubName: string) {
    return {
      subject: `[NHẮC NHỞ] Thông báo quá hạn #${v.billId} - ${clubName}`,
      html: layout(
        DANGER,
        'THÔNG BÁO NHẮC NỢ',
        `<p>Chào <strong>${escapeHtml(v.memberName)}</strong>,</p>
         <p>Khoản dưới đây đã quá hạn <strong style="color:${DANGER};">${v.daysOverdue} ngày</strong>:</p>
         <table style="width:100%; border-collapse:collapse; margin:16px 0;">
           <tr><td style="padding:8px 0; color:#64748b;">Nội dung</td><td style="padding:8px 0; text-align:right; font-weight:600;">${escapeHtml(v.description)}</td></tr>
           <tr><td style="padding:8px 0; color:#64748b;">Số tiền</td><td style="padding:8px 0; text-align:right; font-weight:bold; color:${DANGER};">${money(v.amount)}</td></tr>
           <tr><td style="padding:8px 0; color:#64748b;">Nội dung CK</td><td style="padding:8px 0; text-align:right; font-family:monospace; font-weight:600;">${escapeHtml(v.transferContent)}</td></tr>
         </table>
         ${v.qrUrl ? `<p style="text-align:center;"><img src="${escapeHtml(v.qrUrl)}" alt="VietQR" style="max-width:240px; width:100%;" /></p>` : ''}
         <p style="text-align:center; margin-top:20px;">
           <a href="${escapeHtml(appLink(v.appUrl, `/portal?bill=${v.billId}`))}" style="background-color:${DANGER}; color:white; padding:12px 24px; border-radius:8px; text-decoration:none; font-weight:bold;">Thanh toán ngay</a>
         </p>`,
      ),
    };
  },

  rejection(v: { creatorName: string; billId: number; description: string; total: number; reason: string }, clubName: string) {
    return {
      subject: `[${clubName}] Bill #${v.billId} đã bị từ chối`,
      html: layout(
        DANGER,
        'BILL BỊ TỪ CHỐI',
        `<p>Chào <strong>${escapeHtml(v.creatorName)}</strong>,</p>
         <p>Bill <strong>#${v.billId}: ${escapeHtml(v.description)}</strong> (${money(v.total)}) đã bị admin từ chối.</p>
         <div style="background:#fef2f2; border-left:4px solid ${DANGER}; padding:12px 16px; margin:16px 0;">
           <p style="margin:0; color:#64748b; font-size:13px;">Lý do</p>
           <p style="margin:4px 0 0; font-weight:600;">${escapeHtml(v.reason)}</p>
         </div>
         <p style="font-size:13px; color:#64748b;">Bạn có thể tạo lại bill sau khi điều chỉnh.</p>`,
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
      subject: `[${clubName}] ${v.items.length} khoản thanh toán chờ bạn duyệt`,
      html: layout(
        BRAND,
        'THANH TOÁN CHỜ DUYỆT',
        `<p>Chào <strong>${escapeHtml(v.ownerName)}</strong>,</p>
         <p>Có ${v.items.length} khoản đang chờ bạn xác nhận đã nhận tiền:</p>
         <table style="width:100%; border-collapse:collapse; margin:16px 0;">${rows}</table>
         <p style="text-align:center; margin-top:20px;">
           <a href="${escapeHtml(appLink(v.appUrl, '/approvals'))}" style="background-color:${BRAND}; color:white; padding:12px 24px; border-radius:8px; text-decoration:none; font-weight:bold;">Duyệt ngay</a>
         </p>`,
      ),
    };
  },
};
