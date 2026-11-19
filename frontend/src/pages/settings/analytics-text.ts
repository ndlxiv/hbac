import type { ExportTable } from '@hbac/contract';

/** The words of Cài đặt → Dữ liệu phân tích (Plan U): what each table holds and how each figure is counted. */

export const TABLE_ABOUT: Record<ExportTable, string> = {
  dim_member: 'Thành viên: tên, gen, trạng thái, ban hiện tại',
  dim_team: 'Các ban',
  fact_team_membership: 'Ai ở ban nào, từ ngày nào đến ngày nào',
  dim_event: 'Sự kiện và buổi họp, ban chủ trì, ban phối hợp, cả sự kiện đã xoá',
  fact_attendance: 'Mỗi người được mời mỗi sự kiện: có mặt, muộn hay vắng',
  dim_project: 'Dự án, ban chủ trì, ban phối hợp',
  fact_task: 'Việc và người được giao, ngày giao, hạn, ngày xong',
  fact_task_status: 'Mỗi lần một việc đổi cột',
  fact_money: 'Mỗi phần chia của mỗi khoản, và khoản chi từ quỹ',
  fact_engagement: 'Đăng nhập, mở tài liệu, mở thông báo (chỉ mã, không nội dung)',
  dim_date: 'Lịch: ngày, tuần, tháng, quý, năm, thứ',
  dim_period: 'Các kỳ thời gian CLB khai báo',
  bridge_date_period: 'Ngày nào nằm trong kỳ nào',
};

export const METRICS: Array<[string, string]> = [
  ['Tỷ lệ điểm danh', 'Số dòng fact_attendance có invited = 1 và status là present hoặc late, chia cho số dòng có invited = 1. Bỏ deleted = 1 nếu chỉ tính sự kiện còn giữ.'],
  ['Tỷ lệ đúng giờ', 'Số dòng status = present chia cho số dòng present hoặc late.'],
  ['Danh sách mời', 'Chụp lúc sự kiện bắt đầu hoặc có lượt điểm danh đầu tiên; ai đổi ban hay rời CLB sau đó vẫn ở trong danh sách cũ.'],
  ['Việc xong đúng hạn', 'Việc trong fact_task có done_at và due_date, với ngày của done_at không sau due_date.'],
  ['Số tiền chưa thanh toán', 'Tổng amount của fact_money có status là OPEN và paid_status khác PAID.'],
  ['Thành viên hoạt động', 'Người có ít nhất một dòng fact_engagement action = login trong kỳ.'],
  ['Thời gian', 'Mọi giờ là giờ Việt Nam, dạng YYYY-MM-DD HH:MM:SS. Nối với dim_date bằng 10 ký tự đầu.'],
];

export const when = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' });
/** '2026-11-20' or an ISO instant, as '20/11/2026'. */
export const dayText = (s: string) => {
  const d = s.length === 10 ? s : new Date(Date.parse(s) + 7 * 3_600_000).toISOString().slice(0, 10);
  return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
};
export const kb = (bytes: number) => (bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} KB`);
