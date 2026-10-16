import type { CampaignSummary } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { excerpt, filterCampaigns, statusCounts } from './campaign-list';
import { mailExcerpt } from './campaign-list';

const c = (id: number, status: CampaignSummary['status'], name: string, subject = ''): CampaignSummary =>
  ({ id, name, subject, status, total: 10, sent: 0, failed: 0, pending: 0, createdAt: '2026-10-01T10:00:00+07:00', createdByName: 'An' });
const list = [c(1, 'draft', 'Mời workshop'), c(2, 'sending', 'Xác nhận HBAAC', 'Đăng ký thành công'), c(3, 'done', 'Tuyển thành viên')];

describe('campaign list (Plan AW)', () => {
  it('filters by status and finds words without accents', () => {
    expect(filterCampaigns(list, 'all', '').map((x) => x.id)).toEqual([1, 2, 3]);
    expect(filterCampaigns(list, 'sending', '').map((x) => x.id)).toEqual([2]);
    expect(filterCampaigns(list, 'all', 'dang ky').map((x) => x.id)).toEqual([2]);
    expect(filterCampaigns(list, 'draft', 'hbaac')).toEqual([]);
  });
  it('counts each status', () => {
    expect(statusCounts(list)).toEqual({ all: 3, draft: 1, sending: 1, paused: 0, done: 1 });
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
