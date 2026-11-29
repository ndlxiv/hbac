/**
 * The permission catalogue.
 *
 * Fixed in code on purpose: a permission only means something if some code
 * checks it, so an admin cannot invent one. What admins do compose freely is
 * ROLES — named bundles of these — and which members hold them.
 *
 * Doing ordinary member things (creating a bill, paying, approving payments on
 * a bill you fronted) needs no permission at all; that is the `session` level.
 */

export const PERMISSIONS = {
  'members.manage': {
    label: 'Quản lý thành viên',
    description: 'Thêm, sửa, mời, ngừng/kích hoạt thành viên và gán vai trò.',
    group: 'Thành viên',
  },
  'members.resetPassword': {
    label: 'Gửi mail đặt lại mật khẩu',
    description: 'Gửi cho thành viên liên kết đặt mật khẩu mới (sống 15 phút).',
    group: 'Thành viên',
    // A link that sets someone's password is a way into their account: administrators only (decided 29/09/2026).
    adminOnly: true,
  },
  'members.delete': {
    label: 'Xoá hẳn thành viên',
    description: 'Xoá vĩnh viễn một thành viên chưa có lịch sử (thêm nhầm, trùng, tài khoản thử).',
    group: 'Thành viên',
    // Cannot be undone: administrators only (decided 19/11/2026).
    adminOnly: true,
  },
  'generations.manage': {
    label: 'Quản lý gen & bàn giao',
    description: 'Chuyển sang gen mới: thêm thành viên mới, chuyển người rời đi thành cựu thành viên, chuyển giao vai trò.',
    group: 'Thành viên',
  },
  'teams.manage': {
    label: 'Quản lý ban',
    description: 'Tạo, đổi tên, sắp xếp, lưu trữ ban và xếp thành viên vào ban. Ban chỉ để phân loại thành viên, không cấp quyền nào.',
    group: 'Thành viên',
  },
  'roles.manage': {
    label: 'Quản lý vai trò',
    description: 'Tạo, sửa, xoá vai trò và chọn quyền cho từng vai trò.',
    group: 'Thành viên',
  },
  'bills.approve': {
    label: 'Duyệt khoản',
    description: 'Duyệt/từ chối khoản chờ duyệt, sửa và huỷ khoản của người khác, ghi nhận thay khi người ứng bị khoá. Khoản do người có quyền này tạo được duyệt ngay, và người duyệt khác được báo.',
    group: 'Tài chính',
  },
  'fund.pay': {
    label: 'Chi quỹ CLB',
    description: 'Hoàn tiền từ quỹ cho khoản thành viên ứng giúp CLB, luôn kèm ảnh giao dịch; xem tài khoản người được hoàn; hoàn tác trong 24 giờ.',
    group: 'Tài chính',
  },
  'analytics.manage': {
    label: 'Dữ liệu phân tích',
    description: 'Khai báo kỳ thời gian (năm học, học kỳ, đợt tuyển) và tạo khoá đọc dữ liệu xuất cho Looker Studio, Power BI.',
    group: 'Hệ thống',
  },
  'bills.delete': {
    label: 'Xoá hẳn khoản',
    description: 'Xoá vĩnh viễn một khoản cùng phần chia, minh chứng, mail và lịch sử của nó. Nhật ký giữ một dòng ghi lại.',
    group: 'Tài chính',
    // Cannot be undone and moves the club's figures: administrators only (decided 26/11/2026, Plan CG).
    adminOnly: true,
  },
  'bills.viewAll': {
    label: 'Xem mọi khoản của CLB',
    description: 'Xem các thanh toán đang chờ và khoản của người khác trong Duyệt, chỉ để xem. Không duyệt được gì thêm.',
    group: 'Tài chính',
  },
  'reports.view': {
    label: 'Xem thống kê',
    description: 'Xem Thống kê và báo cáo Thu/Chi của toàn CLB.',
    group: 'Tài chính',
  },
  'reports.team': {
    label: 'Xem thống kê ban mình',
    description: 'Xem bảng Thống kê → Thành viên của ban mình đang ở (điểm danh, công việc, đóng góp) và hoạt động của từng người trong ban. Ban chỉ giới hạn phạm vi xem; quyền vẫn đến từ vai trò.',
    group: 'Tài chính',
  },
  'posts.manage': {
    label: 'Quản lý bài viết',
    description: 'Viết, sửa, xuất bản, gỡ, xoá bài viết và tải ảnh lên.',
    group: 'Nội dung',
  },
  'events.manage': {
    label: 'Quản lý sự kiện & điểm danh',
    description: 'Tạo sự kiện, cuộc họp; trình chiếu QR điểm danh; điểm danh hộ, huỷ và xem báo cáo điểm danh.',
    group: 'Thành viên',
  },
  'projects.create': {
    label: 'Tạo dự án',
    description: 'Tạo dự án mới và làm quản lý dự án mình tạo. Không có quyền gì trên dự án của người khác.',
    group: 'Thành viên',
  },
  'tasks.manage': {
    label: 'Quản lý mọi dự án & công việc',
    description: 'Làm quản lý ở mọi dự án của CLB: thành viên dự án, sửa, xoá, duyệt việc, lưu trữ. Dành cho Ban Chủ nhiệm.',
    group: 'Thành viên',
  },
  'docs.manage': {
    label: 'Quản lý tài liệu',
    description: 'Tạo, sửa, ghim, xoá mọi tài liệu (quy trình, biểu mẫu, hướng dẫn) và chọn ai được đọc, ai được sửa từng tài liệu.',
    group: 'Nội dung',
  },
  'mail.campaigns': {
    label: 'Gửi mail',
    description: 'Mọi việc của Gửi mail: soạn và gửi theo danh sách hoặc Google Sheet (người ngoài CLB), duyệt và gửi đợt người khác soạn, ẩn đợt đã gửi khỏi thành viên, mẫu mail, form tự động, phản hồi. Đợt mình soạn gửi luôn.',
    group: 'Nội dung',
  },
  // Plan DG B (29/11/2026): replaces mail.approve, whose approving is now part of mail.campaigns.
  'mail.draft': {
    label: 'Soạn đợt gửi mail',
    description: 'Soạn một đợt gửi và gửi lên để người có quyền Gửi mail duyệt và gửi; xem mẫu mail. Không gửi thật.',
    group: 'Nội dung',
  },
  // Plan DG C (29/11/2026): a lead lets one of their Ban write one article or send one campaign; taken back once used.
  'grants.post': {
    label: 'Cấp tạm đăng bài',
    description: 'Cho một thành viên trong Ban của mình viết và đăng đúng một bài; hết hạn sau 3 ngày nếu chưa dùng, thu hồi lúc nào cũng được. Ai quản lý thành viên thì cấp cho mọi thành viên.',
    group: 'Nội dung',
  },
  'grants.campaign': {
    label: 'Cấp tạm gửi mail',
    description: 'Cho một thành viên trong Ban của mình soạn và gửi thẳng đúng một đợt mail, không qua duyệt; hết hạn sau 3 ngày nếu chưa dùng. Ai quản lý thành viên thì cấp cho mọi thành viên.',
    group: 'Nội dung',
  },
  'notifications.send': {
    label: 'Gửi thông báo',
    description: 'Soạn và gửi thông báo cho cả CLB, theo ban, theo vai trò hoặc từng người.',
    group: 'Nội dung',
  },
  'settings.manage': {
    label: 'Cấu hình hệ thống',
    description: 'Sửa cấu hình, bật/tắt tác vụ tự động và cấu hình email.',
    group: 'Hệ thống',
  },
  'logs.view': {
    label: 'Xem nhật ký',
    description: 'Xem nhật ký hệ thống.',
    group: 'Hệ thống',
    // The log names who did what, including refused attempts: only administrators read it.
    adminOnly: true,
  },
} as const satisfies Record<string, { label: string; description: string; group: string; adminOnly?: true }>;

export type Permission = keyof typeof PERMISSIONS;

export const PERMISSION_NAMES = Object.keys(PERMISSIONS) as Permission[];

export function isPermission(p: unknown): p is Permission {
  return typeof p === 'string' && Object.prototype.hasOwnProperty.call(PERMISSIONS, p);
}

/**
 * Whether a permission can be put in an ordinary role. Admin-only ones are held
 * through the built-in "Quản trị viên" role alone: never offered, never granted,
 * and ignored if a custom role somehow carries one.
 */
export function isGrantable(p: Permission): boolean {
  return !('adminOnly' in PERMISSIONS[p]);
}

/** A role as it appears on a member: enough to render a chip. */
export interface RoleRef {
  id: number;
  name: string;
  /** The built-in "Quản trị viên" role: holds every permission, cannot be deleted. */
  isSystem: boolean;
}

/** A role as the roles screen sees it. */
export interface RoleSummary extends RoleRef {
  description: string;
  /** For the system role this is always the full catalogue. */
  permissions: Permission[];
  memberCount: number;
  /** Permissions it adds only for holders who are in a given Ban now (Plan DG C). */
  teamPermissions: Array<{ teamId: number; permission: Permission }>;
}

export interface RoleInput {
  name: string;
  description: string;
  permissions: Permission[];
  /** Permissions added only for holders in a given Ban (Plan DG C); left as they are when absent. */
  teamPermissions?: Array<{ teamId: number; permission: Permission }>;
}
