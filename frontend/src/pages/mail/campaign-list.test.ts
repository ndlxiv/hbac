import type { CampaignSummary } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { ATTENTION_CARDS, excerpt, filterCampaigns, splitAttention, statusCounts } from './campaign-list';
import { campaignBadge, campaignLine, defaultSchedule, leftToSend, mailExcerpt, retriedMessage, scheduleLabel, sendEstimate } from './campaign-list';

const c = (id: number, status: CampaignSummary['status'], name: string, subject = ''): CampaignSummary =>
  ({ id, publicId: String(id), name, subject, status, total: 10, sent: 0, failed: 0, pending: 0, createdAt: '2026-10-01T10:00:00+07:00', createdById: '1', hiddenFromMembers: false, createdByName: 'An', updatedAt: '2026-10-01T10:00:00+07:00', lastSentAt: null, templateName: null });
const list = [c(1, 'draft', 'Mời workshop'), c(2, 'sending', 'Xác nhận HBAAC', 'Đăng ký thành công'), c(3, 'done', 'Tuyển thành viên')];

describe('campaign list (Plan AW)', () => {
  it('filters by status and finds words without accents', () => {
    expect(filterCampaigns(list, 'all', '').map((x) => x.id)).toEqual([1, 2, 3]);
    expect(filterCampaigns(list, 'sending', '').map((x) => x.id)).toEqual([2]);
    expect(filterCampaigns(list, 'all', 'dang ky').map((x) => x.id)).toEqual([2]);
    expect(filterCampaigns(list, 'draft', 'hbaac')).toEqual([]);
  });
  it('counts each status', () => {
    expect(statusCounts(list)).toEqual({ all: 3, draft: 1, approval: 0, scheduled: 0, sending: 1, paused: 0, done: 1, failed: 0 });
  });
  it('finds those with failures whatever their status', () => {
    const mixed = [{ ...c(1, 'done', 'A'), failed: 2 }, { ...c(2, 'paused', 'B'), failed: 1 }, c(3, 'done', 'C')];
    expect(filterCampaigns(mixed, 'failed', '').map((x) => x.id)).toEqual([1, 2]);
    expect(statusCounts(mixed).failed).toBe(2);
  });
  it('turns a Markdown body into a short plain line', () => {
    expect(excerpt('## Chào {{Họ tên}}\n\nMời bạn **dự** [workshop](https://x.vn "nút").\n\n- Một')).toBe('Chào [Họ tên] Mời bạn dự workshop. Một');
    expect(excerpt('a'.repeat(200), 20)).toHaveLength(20);
    expect(excerpt('Đội đã đăng ký.\n\n| Mục | Thông tin |\n| --- | --- |\n| Tên đội | {{Tên đội}} |')).toBe('Đội đã đăng ký. Mục Thông tin Tên đội [Tên đội]');
  });
});

describe('mailExcerpt (Plan AY)', () => {
  it('reads an HTML mail\'s words, not its code', () => {
    expect(mailExcerpt('<html><head><style>p{color:red}</style><title>T</title></head><body><h1>Chào {{Họ tên}}</h1><p>Hẹn&nbsp;gặp &amp; vui</p></body></html>', 'html')).toBe('Chào [Họ tên] Hẹn gặp & vui');
    expect(mailExcerpt('**Chào**', 'markdown')).toBe('Chào');
  });
});

describe('campaignLine', () => {
  const now = Date.parse('2026-10-17T16:00:00+07:00');
  const base = { templateName: 'Sự kiện', lastSentAt: '2026-10-17T15:02:00+07:00', updatedAt: '2026-10-13T09:00:00+07:00', failed: 0 };
  it('says where each state stands', () => {
    expect(campaignLine({ ...base, status: 'sending' }, now)).toBe('Mẫu: Sự kiện. Gửi lúc 15:02 hôm nay');
    expect(campaignLine({ ...base, status: 'paused', pausedReason: 'Hết hạn mức ngày' }, now)).toBe('Mẫu: Sự kiện. Hết hạn mức ngày');
    expect(campaignLine({ ...base, status: 'done', failed: 3 }, now)).toBe('Mẫu: Sự kiện. 17/10/2026, 3 lỗi');
    expect(campaignLine({ ...base, status: 'draft', templateName: null }, now)).toBe('Khung CLB. Sửa lần cuối 13/10');
  });
  it('a send from another day names the day', () => {
    expect(campaignLine({ ...base, status: 'sending', lastSentAt: '2026-10-16T23:10:00+07:00' }, now)).toBe('Mẫu: Sự kiện. Gửi lúc 23:10 16/10');
  });
});

describe('what a campaign says about itself (Plan CA)', () => {
  it('never calls one that failed for everyone "Đã gửi xong"', () => {
    expect(campaignBadge({ status: 'done', sent: 0, failed: 5 })).toEqual({ label: 'Gửi lỗi', tone: 'failed' });
    expect(campaignBadge({ status: 'done', sent: 3, failed: 2 })).toEqual({ label: 'Xong, 2 lỗi', tone: 'partial' });
    expect(campaignBadge({ status: 'done', sent: 5, failed: 0 })).toEqual({ label: 'Đã gửi xong', tone: 'done' });
    expect(campaignBadge({ status: 'paused', sent: 0, failed: 5 }).label).toBe('Tạm dừng');
  });
  it('counts who is left: not the sent, not the failed', () => {
    expect(leftToSend({ total: 10, sent: 3, failed: 2 })).toBe(5);
    expect(leftToSend({ total: 5, sent: 3, failed: 2 })).toBe(0);
  });
  it('says a retry on a paused campaign waits, and that any other goes', () => {
    expect(retriedMessage({ status: 'paused', pending: 0 }, 3)).toContain('Bấm Gửi tiếp');
    expect(retriedMessage({ status: 'paused', pending: 4 }, 3)).toBe('Đang gửi lại 3 người');
    expect(retriedMessage({ status: 'sending', pending: 3 }, 3)).toBe('Đang gửi lại 3 người');
  });
  it('a line for one that sent nothing does not say it was sent', () => {
    const line = campaignLine({ status: 'done', templateName: null, lastSentAt: null, updatedAt: '2026-10-13T09:00:00+07:00', failed: 5 }, Date.parse('2026-10-17T16:00:00+07:00'));
    expect(line).toBe('Khung CLB. Chưa gửi được mail nào, 5 lỗi');
  });
});

describe('a campaign set to go out by itself (Plan CA)', () => {
  const at = '2026-11-07T14:05:00+07:00';
  const waiting = { ...c(9, 'draft', 'Hẹn'), scheduledAt: at };
  it('says when, under its own heading and filter', () => {
    expect(campaignBadge(waiting)).toEqual({ label: 'Hẹn giờ', tone: 'scheduled' });
    expect(campaignLine({ ...waiting, templateName: null }, Date.now())).toBe('Khung CLB. Hẹn gửi lúc 14:05, 07/11');
    expect(filterCampaigns([waiting, c(1, 'draft', 'Nháp')], 'scheduled', '').map((x) => x.id)).toEqual([9]);
    expect(filterCampaigns([waiting, c(1, 'draft', 'Nháp')], 'draft', '').map((x) => x.id)).toEqual([1]);
    expect(statusCounts([waiting, c(1, 'draft', 'Nháp')])).toMatchObject({ draft: 1, scheduled: 1 });
  });
  it('a time left on a campaign that went is not read as waiting', () => {
    expect(campaignBadge({ status: 'done', sent: 1, failed: 0, scheduledAt: at }).label).toBe('Đã gửi xong');
  });
  it('reads the time as written, whatever the browser\'s zone', () => {
    expect(scheduleLabel(at)).toBe('14:05, 07/11');
    expect(scheduleLabel(null)).toBe('');
  });
  it('starts the dialog an hour on, on a 5-minute mark, in Vietnam time', () => {
    expect(defaultSchedule(Date.parse('2026-11-06T22:58:00+07:00'))).toEqual({ day: '2026-11-07', time: '00:00' });
    expect(defaultSchedule(Date.parse('2026-11-06T10:00:00+07:00'))).toEqual({ day: '2026-11-06', time: '11:00' });
  });
});

describe('how long a list takes (Plan CA)', () => {
  it('says nothing of a rest when there is none', () => {
    expect(sendEstimate(3)).toBe('Mail đi ngay sau khi bấm.');
    expect(sendEstimate(20)).toBe('Mail đi ngay sau khi bấm.');
  });
  it('says how long with the screen open (a mail a second) and closed (a round a minute)', () => {
    expect(sendEstimate(21)).toBe('Xong trong khoảng 1 phút nếu để màn hình này mở, khoảng 2 phút nếu đóng.');
    expect(sendEstimate(60)).toContain('khoảng 1 phút nếu để màn hình này mở');
    expect(sendEstimate(300)).toBe('Xong trong khoảng 5 phút nếu để màn hình này mở, khoảng 15 phút nếu đóng.');
  });
});

describe('a campaign waiting for approval (Plan CL 5)', () => {
  const waitingOne = { status: 'draft' as const, sent: 0, failed: 0, scheduledAt: null, approval: { state: 'requested' as const, requestedByName: 'Bình', decidedByName: null, decidedAt: null, note: '' } };
  it('reads Chờ duyệt, or Bị từ chối, before Nháp', () => {
    expect(campaignBadge(waitingOne)).toEqual({ label: 'Chờ duyệt', tone: 'approval' });
    expect(campaignBadge({ ...waitingOne, approval: { ...waitingOne.approval, state: 'rejected' } })).toEqual({ label: 'Bị từ chối', tone: 'failed' });
  });
});

describe('Cần để ý (Plan CR)', () => {
  it('puts what wants a look first, each campaign once', () => {
    const rows = [
      c(1, 'draft', 'Nháp'),
      c(2, 'sending', 'Đang gửi'),
      { ...c(3, 'done', 'Xong có lỗi'), sent: 8, failed: 2 },
      { ...c(4, 'done', 'Xong'), sent: 10 },
      c(5, 'paused', 'Tạm dừng'),
      { ...c(6, 'draft', 'Chờ duyệt'), approval: { state: 'requested' } } as CampaignSummary,
    ];
    const { attention, rest } = splitAttention(rows);
    expect(attention.map((x) => x.id)).toEqual([2, 3, 5, 6]);
    expect(rest.map((x) => x.id)).toEqual([1, 4]);
  });

  it('keeps the cards few; the others stay in the list', () => {
    const rows = Array.from({ length: ATTENTION_CARDS + 2 }, (_, i) => c(i + 1, 'sending', `Đợt ${i}`));
    const { attention, rest } = splitAttention(rows);
    expect(attention).toHaveLength(ATTENTION_CARDS);
    expect(rest.map((x) => x.id)).toEqual([ATTENTION_CARDS + 1, ATTENTION_CARDS + 2]);
  });
});
