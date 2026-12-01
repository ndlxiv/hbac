import type { BillKind, BillStatus, MyCreatedBill } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { filterList, monthLabel, stageFiltersFor, sortForList, stageBadge, stageCounts, STAGE_FILTERS, stageOf, withMonthHeaders } from './bill-stage';

const bill = (id: number, over: Partial<MyCreatedBill> = {}): MyCreatedBill => ({
  billId: String(id), kind: 'split', description: `Khoản ${id}`, total: 100000, date: '2026-10-01', status: 'OPEN', payerName: 'Ứng', createdByName: 'Tạo', unpaid: 0, ...over,
});

describe('the words for where a khoản stands', () => {
  const labels = (kind: BillKind) => (['PENDING_APPROVAL', 'OPEN', 'DONE', 'REJECTED', 'CANCELLED'] as BillStatus[]).map((s) => stageBadge(kind, s).label);

  it('a khoản shared among members', () => {
    expect(labels('split')).toEqual(['Chờ duyệt', 'Đang thu', 'Đã thu đủ', 'Bị từ chối', 'Đã huỷ']);
  });

  it('a payment out of the fund says who has to move', () => {
    expect(labels('reimburse')).toEqual(['Chờ duyệt', 'Chờ hoàn ứng', 'Đã hoàn ứng', 'Bị từ chối', 'Đã huỷ']);
  });

  it('keeps "duyệt" for approving a new khoản only', () => {
    for (const kind of ['split', 'reimburse'] as BillKind[]) {
      for (const s of ['OPEN', 'DONE'] as BillStatus[]) expect(stageBadge(kind, s).label).not.toMatch(/duyệt/i);
    }
  });
});

describe('the chips of the list', () => {
  const list = [
    bill(1, { status: 'PENDING_APPROVAL' }), bill(2), bill(3, { kind: 'reimburse' }), bill(4, { status: 'DONE' }),
    bill(5, { status: 'DONE', kind: 'reimburse' }), bill(6, { status: 'REJECTED' }), bill(7, { status: 'CANCELLED' }),
  ];

  it('count every khoản once, and the open fund khoản with the open ones', () => {
    expect(stageCounts(list)).toEqual({ all: 7, pending: 1, open: 2, unpaid: 0, reported: 0, done: 2, rejected: 1, cancelled: 1 });
  });

  it('filters by chip', () => {
    expect(filterList(list, 'open', '').map((b) => b.billId).sort()).toEqual(['2', '3']);
    expect(filterList(list, 'done', '')).toHaveLength(2);
    expect(filterList(list, 'all', '')).toHaveLength(7);
  });

  it('"Còn người chưa thanh toán" is the khoản with someone still to pay, whoever made them', () => {
    const l = [bill(1, { unpaid: 2 }), bill(2), bill(3, { unpaid: 1, payerName: 'Người khác' })];
    expect(stageCounts(l).unpaid).toBe(2);
    expect(filterList(l, 'unpaid', '').map((b) => b.billId).sort()).toEqual(['1', '3']);
  });

  it('has a chip for every state, in the order of a khoản\'s life', () => {
    expect(STAGE_FILTERS.map((f) => f.key)).toEqual(['all', 'pending', 'open', 'unpaid', 'reported', 'done', 'rejected', 'cancelled']);
    expect(stageOf('PENDING_APPROVAL')).toBe('pending');
  });
});

describe('searching the list', () => {
  const list = [bill(12, { description: 'Mượn phòng họp' }), bill(13, { description: 'Quà sự kiện', kind: 'reimburse' })];

  it('ignores accents and case', () => {
    expect(filterList(list, 'all', 'MUON PHONG').map((b) => b.billId)).toEqual(['12']);
    expect(filterList(list, 'all', 'sự kiện').map((b) => b.billId)).toEqual(['13']);
  });

  it('finds a khoản by its number, with or without the #', () => {
    expect(filterList(list, 'all', '#13').map((b) => b.billId)).toEqual(['13']);
    expect(filterList(list, 'all', '12').map((b) => b.billId)).toEqual(['12']);
  });

  it('finds by the kind and the state as they read', () => {
    expect(filterList(list, 'all', 'chi tu quy').map((b) => b.billId)).toEqual(['13']);
    expect(filterList(list, 'all', 'cho hoan ung').map((b) => b.billId)).toEqual(['13']);
  });

  it('applies the chip and the search together', () => {
    expect(filterList(list, 'done', 'phong')).toEqual([]);
  });
});

describe('the order and the months', () => {
  it('puts the newest day first, then the later number', () => {
    const list = [bill(1, { date: '2026-09-30' }), bill(3, { date: '2026-10-02' }), bill(2, { date: '2026-10-02' })];
    expect(sortForList(list).map((b) => b.billId)).toEqual(['3', '2', '1']);
  });

  it('does not change the list it is given', () => {
    const list = [bill(1, { date: '2026-09-30' }), bill(2)];
    sortForList(list);
    expect(list.map((b) => b.billId)).toEqual(['1', '2']);
  });

  it('names the month of a day', () => {
    expect(monthLabel('2026-10-27')).toBe('Tháng 10/2026');
    expect(monthLabel('2026-01-02')).toBe('Tháng 1/2026');
    expect(monthLabel('')).toBe('Không rõ ngày');
  });

  it('puts a header before each run of a month, the first row of a page included', () => {
    const rows = [bill(3, { date: '2026-10-02' }), bill(2, { date: '2026-10-01' }), bill(1, { date: '2026-09-30' })];
    const out = withMonthHeaders(rows);
    expect(out.map((x) => ('header' in x ? x.header : `#${x.bill.billId}`))).toEqual(['Tháng 10/2026', '#3', '#2', 'Tháng 9/2026', '#1']);
    expect(withMonthHeaders([])).toEqual([]);
  });
});

describe('the club view (Plan DK)', () => {
  const club = [
    { ...bill(1), reported: 2, unpaid: 3, payerName: 'Trần Thị Bình', createdByName: 'Lê Minh Cường' },
    { ...bill(2), reported: 0, unpaid: 3 },
    { ...bill(3, { status: 'DONE' }), reported: 0 },
    { ...bill(4, { status: 'CANCELLED' }), reported: 1 },
  ];

  it('offers "Chờ xác nhận" only to the club view', () => {
    expect(stageFiltersFor(true).map((f) => f.label)).toContain('Chờ xác nhận');
    expect(stageFiltersFor(false).map((f) => f.key)).not.toContain('reported');
  });

  it('counts and keeps the open khoản with something reported', () => {
    expect(stageCounts(club).reported).toBe(1);
    expect(filterList(club, 'reported', '').map((b) => b.billId)).toEqual(['1']);
    expect(filterList(club, 'all', '').map((b) => b.billId)).toHaveLength(4);
  });

  it('finds by the creator or the payer, without accents', () => {
    expect(filterList(club, 'all', 'le minh cuong').map((b) => b.billId)).toEqual(['1']);
    expect(filterList(club, 'all', 'TRAN thi binh').map((b) => b.billId)).toEqual(['1']);
    expect(filterList(club, 'all', '#3').map((b) => b.billId)).toEqual(['3']);
  });
});

describe('3-tier bill views and refinements (Plan DM)', () => {
  const mixed = [
    { ...bill(1, { status: 'PENDING_APPROVAL', kind: 'split' }), unpaid: 0, reported: 0 },
    { ...bill(2, { status: 'OPEN', kind: 'split' }), unpaid: 3, reported: 2 },
    { ...bill(3, { status: 'OPEN', kind: 'reimburse' }), unpaid: 0, reported: 0 },
    { ...bill(4, { status: 'DONE', kind: 'split' }), unpaid: 0, reported: 0 },
    { ...bill(5, { status: 'REJECTED', kind: 'reimburse' }), unpaid: 0, reported: 0 },
    { ...bill(6, { status: 'CANCELLED', kind: 'split' }), unpaid: 0, reported: 0 },
  ];

  it('counts mutually-exclusive primary tabs that always add up to all', async () => {
    const { billViewCounts } = await import('./bill-stage');
    const c = billViewCounts(mixed);
    expect(c).toEqual({ all: 6, active: 3, done: 1, closed: 2 });
    expect(c.active + c.done + c.closed).toBe(c.all);
  });

  it('combines view tab, secondary refinement, and search', async () => {
    const { filterBills, NO_BILL_REFINEMENT } = await import('./bill-stage');
    expect(filterBills(mixed, 'active', { ...NO_BILL_REFINEMENT, kind: 'reimburse' }, '').map((b) => b.billId)).toEqual(['3']);
    expect(filterBills(mixed, 'all', { ...NO_BILL_REFINEMENT, reported: true }, '').map((b) => b.billId)).toEqual(['2']);
    expect(filterBills(mixed, 'closed', { ...NO_BILL_REFINEMENT, status: 'cancelled' }, '').map((b) => b.billId)).toEqual(['6']);
  });

  it('maps legacy ?stage= links into the 3-tier model', async () => {
    const { legacyStageToFilters } = await import('./bill-stage');
    expect(legacyStageToFilters('reported', true)).toMatchObject({ view: 'all', refinement: { reported: true } });
    expect(legacyStageToFilters('reported', false)).toBeNull();
    expect(legacyStageToFilters('unpaid', false)).toMatchObject({ view: 'all', refinement: { unpaid: true } });
    expect(legacyStageToFilters('pending', false)).toMatchObject({ view: 'active', refinement: { status: 'pending' } });
    expect(legacyStageToFilters('done', false)).toMatchObject({ view: 'done' });
  });
});

