import { EmptyState, ErrorState } from '../../components/ui/StatePanel';
import type { ApprovalDone, MyApprovalRow, MyApprovalsQuery } from '@hbac/contract';
import { Check, HandCoins, Search, ThumbsUp, XCircle } from 'lucide-react';
import { useEffect } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { FilterPills } from '../../components/ui/FilterPills';
import { SelectBox } from '../../components/ui/SelectBox';
import { SelectionHeader } from '../../components/ui/SelectionHeader';
import { SelectToggle } from '../../components/ui/SelectToggle';
import { AppliedFilter, FilterButton } from '../../components/ui/PhoneFilter';
import * as ui from '../../components/ui/styles';
import { Tabs, type TabItem } from '../../components/ui/Tabs';
import { useSelection } from '../../hooks/use-selection';
import { dayVN } from '../../lib/format';
import { allIn, lockedKind, pickable, someIn } from '../../lib/selection';
import { paths } from '../../routes/paths';
import { useMyApprovals } from '../../services/queries';
import { useBillLink } from '../bills/use-bill-link';
import { KIND_LABEL, stageBadge } from '../bills/bill-stage';
import { BillDetailModal } from '../bills/BillDetailModal';
import { bulkKind, bulkWhy } from './approval-bulk';
import { DONE_CHIPS, rowSentence } from './approval-rows';
import { APPROVALS_SHOWN } from '../../services/screen-queries';
import { isApprovalTab, legacyTabTarget, type ApprovalTab } from './approval-tabs';
import { useBulkApprovals } from './use-bulk-approvals';

/**
 * Duyệt (Plan BV): two tabs, one row per khoản. "Cần xử lý" is what waits on the viewer (approve a new
 * khoản, confirm the shares reported as paid, pay a club reimbursement back); "Đã xử lý" is what the
 * viewer has dealt with. A row opens the khoản's dialog, where the work is done and the badge changes.
 * Which rows a person gets is decided by the server from the record and their permissions; nothing
 * here looks at a role. What waits on other people is on Thu/Chi.
 */
/** The most the server answers at once (PAGE_MAX in `domain/my-approvals.ts`). */
const SHOWN = APPROVALS_SHOWN;

const isDoneChip = (v: string | null): v is ApprovalDone => DONE_CHIPS.some((c) => c.key === v);

export function Approvals() {
  const [params, setParams] = useSearchParams();
  const rawTab = params.get('tab');
  const legacy = legacyTabTarget(rawTab);
  const tab: ApprovalTab = isApprovalTab(rawTab) ? rawTab : 'todo';
  const askedChip = params.get('chip');
  const chip = tab === 'done' && isDoneChip(askedChip) ? askedChip : undefined;
  const q = params.get('q') ?? '';
  // A link from a notification carries ?bill=<uuid>: open that khoản, or say why it cannot be (Plan CK).
  const { openId, setOpenId, gone: billGone, failure: billFailure, close: closeBill } = useBillLink();
  // Chọn (Plan BW): several khoản of the first tab at once, all of one kind.
  const selection = useSelection<number>();
  const bulk = useBulkApprovals();

  // The old names of a tab in mail already sent: the work waiting on the viewer is the first tab.
  useEffect(() => {
    if (!legacy || 'bills' in legacy) return;
    const next = new URLSearchParams(params);
    next.set('tab', legacy.tab);
    setParams(next, { replace: true });
  }, [legacy]); // eslint-disable-line react-hooks/exhaustive-deps

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (!value) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };
  const pick = (k: ApprovalTab) => {
    const next = new URLSearchParams(params);
    next.set('tab', k);
    for (const key of ['bill', 'chip', 'q', 'page']) next.delete(key);
    selection.exit();
    setParams(next, { replace: true });
  };

  // No pages here (Plan BX): few khoản wait on anyone. The server answers at most SHOWN at once; past
  // that the list says so under its rows, and the search still reaches every khoản.
  const query: MyApprovalsQuery = { view: tab, ...(chip ? { chip } : {}), ...(q.trim() ? { search: q.trim() } : {}), pageSize: SHOWN };
  const list = useMyApprovals(query);
  // The first tab's number, kept whichever tab is open, to name the work waiting. On that tab the list already holds it
  // (`all` counts the whole tab, before any search or chip), so it is not asked for twice (Plan DQ).
  const todoIsOpen = tab === 'todo';
  const todo = useMyApprovals({ view: 'todo', pageSize: 1 }, !todoIsOpen);
  const todoCount = todoIsOpen ? list.data?.all : todo.data?.all;
  // A khoản that left the list (acted on) is no longer chosen.
  const choosableKey = (list.data?.rows ?? []).filter((r) => bulkKind(r) !== null).map((r) => r.billId).join(',');
  useEffect(() => {
    selection.keepOnly(choosableKey ? choosableKey.split(',').map(Number) : []);
  }, [choosableKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // The old links to what waits on others lead to Thu/Chi, with the filter they were about.
  if (legacy && 'bills' in legacy) {
    const next = new URLSearchParams(legacy.query ?? {});
    const bill = params.get('bill');
    if (bill) next.set('bill', bill);
    const qs = next.toString();
    return <Navigate to={`${paths.bills}${qs ? `?${qs}` : ''}`} replace />;
  }

  const tabs: Array<TabItem<ApprovalTab>> = [
    { key: 'todo', label: 'Cần xử lý', count: todoCount, alert: true },
    { key: 'done', label: 'Đã xử lý' },
  ];
  const rows = list.data?.rows ?? [];
  const counts = list.data?.counts ?? {};
  const now = Date.now();
  const filtered = Boolean(chip) || q.trim() !== '';
  const choosable = rows.filter((r) => bulkKind(r) !== null);
  const lock = lockedKind(selection.selected, rows, (r) => r.billId, bulkKind);
  const firstKind = choosable[0] ? bulkKind(choosable[0]) : null;
  const sameKindIds = choosable.filter((r) => bulkKind(r) === (lock ?? firstKind)).map((r) => r.billId);
  const chosen = rows.filter((r) => selection.has(r.billId));
  const doneFilter = {
    label: 'Lọc theo việc đã làm',
    value: chip ?? ('all' as ApprovalDone | 'all'),
    onChange: (k: ApprovalDone | 'all') => setParam('chip', k === 'all' ? '' : k),
    items: [
      { key: 'all' as ApprovalDone | 'all', label: 'Tất cả', ...(list.data ? { count: Object.values(counts).reduce((t, n) => t + (n ?? 0), 0) } : {}) },
      ...DONE_CHIPS.map((c) => ({ key: c.key as ApprovalDone | 'all', label: c.label, ...(c.short ? { short: c.short } : {}), ...(list.data ? { count: counts[c.key] ?? 0 } : {}) })),
    ],
  };
  const runChosen = async (job: (picked: MyApprovalRow[]) => Promise<boolean>) => {
    if (await job(chosen)) selection.exit();
  };

  return (
    <div className={`${ui.page.manage} ${ui.stack}`} data-testid="approvals-page">
      <Tabs label="Mục duyệt" items={tabs} value={tab} onChange={pick} />

      <div className={`${ui.card} !p-0 overflow-clip`}>
        {/* The kinds of work done and the search in the list's head, as every list on the screens (Plan BD). */}
        {selection.active ? (
          <SelectionHeader
            className="border-b border-slate-100 px-4 py-2 sm:px-5 dark:border-navy-700"
            count={selection.count}
            noun="khoản"
            total={sameKindIds.length}
            checked={allIn(selection.selected, sameKindIds)}
            some={someIn(selection.selected, sameKindIds)}
            onToggleAll={() => selection.toggleEvery(sameKindIds)}
            busy={bulk.busy}
            hint="Chọn khoản cần xử lý"
            onCancel={selection.exit}
            primary={
              lock === 'approve'
                ? { label: `Duyệt ${selection.count} khoản`, short: 'Duyệt', icon: ThumbsUp, onClick: () => void runChosen(bulk.approveMany) }
                : lock === 'refund'
                  ? { label: `Đã hoàn ${selection.count} khoản`, short: 'Đã hoàn', icon: Check, onClick: () => void runChosen(bulk.payBackMany) }
                  : undefined
            }
            more={lock === 'approve' ? [{ label: `Từ chối ${selection.count} khoản`, icon: XCircle, danger: true, onClick: () => void runChosen(bulk.rejectMany) }] : []}
          />
        ) : (
        <div className="sticky top-0 z-10 bg-white dark:bg-navy-800 flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:px-5 lg:flex-row lg:items-center dark:border-navy-700">
          {tab === 'done' && <FilterPills className="hidden sm:flex" {...doneFilter} />}
          <div className="flex items-center gap-2 lg:ml-auto">
            <div className="relative min-w-0 flex-1 lg:w-72 lg:flex-none">
              <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
              <input value={q} onChange={(e) => setParam('q', e.target.value)} placeholder="Tìm theo tên, số khoản…" aria-label={tab === 'todo' ? 'Tìm trong các khoản cần xử lý' : 'Tìm trong các khoản đã xử lý'} className={`${ui.field} pl-9`} />
            </div>
            {tab === 'done' && <FilterButton allKey={'all' as const} {...doneFilter} />}
            {tab === 'todo' && choosable.length > 0 && <SelectToggle quiet active={false} onEnter={selection.enter} onExit={selection.exit} label="Chọn nhiều khoản để xử lý cùng lúc" />}
          </div>
          {tab === 'done' && <AppliedFilter allKey={'all' as const} items={doneFilter.items} value={doneFilter.value} onChange={doneFilter.onChange} />}
        </div>
        )}

        {list.isPending ? (
          <div className="space-y-2 p-4" aria-busy="true">
            {[...Array(3)].map((_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-200 dark:bg-navy-700" />)}
          </div>
        ) : list.isError && !list.data ? (
          <ErrorState detail="Chưa tải được danh sách duyệt." retry={() => void list.refetch()} />
        ) : rows.length === 0 ? (
          <div data-testid="approvals-empty">
            <EmptyState
              title={filtered ? 'Không có khoản nào khớp.' : tab === 'todo' ? 'Không có khoản nào đang chờ bạn.' : 'Bạn chưa xử lý khoản nào.'}
              detail={filtered ? 'Bỏ bộ lọc để xem các khoản khác.' : undefined}
              action={filtered ? <button type="button" className={ui.button.secondarySm} onClick={() => {
                const next = new URLSearchParams(params);
                next.delete('chip');
                next.delete('q');
                setParams(next, { replace: true });
              }}>Bỏ lọc</button> : undefined}
            />
          </div>
        ) : (
          <ul data-testid={`approvals-${tab}`}>
            {rows.map((r) => (
              <ApprovalRow
                key={`${r.what}-${r.billId}`}
                row={r}
                now={now}
                onOpen={() => setOpenId(r.billId)}
                select={selection.active ? { open: pickable(lock, bulkKind(r)), checked: selection.has(r.billId), why: bulkWhy(r, lock), onToggle: () => selection.toggle(r.billId) } : undefined}
              />
            ))}
          </ul>
        )}
        {(list.data?.total ?? 0) > rows.length && (
          <p className="border-t border-slate-100 px-4 py-2 text-[13px] text-slate-500 sm:px-5 dark:border-navy-700 dark:text-slate-400" data-testid="approvals-more">
            Đang xem {rows.length} khoản đầu trong {list.data?.total} khoản. Tìm theo tên hoặc số khoản để thấy các khoản còn lại.
          </p>
        )}
      </div>

      {(openId !== null || billGone || billFailure) && <BillDetailModal billId={openId} failure={billFailure} onClose={closeBill} />}
    </div>
  );
}

/** One khoản: what it was, where it stands, and in one sentence what the viewer has to do about it or did. */
function ApprovalRow({ row: r, now, onOpen, select }: { row: MyApprovalRow; now: number; onOpen: () => void; select?: { open: boolean; checked: boolean; why: string; onToggle: () => void } }) {
  const st = stageBadge(r.kind, r.status);
  const fund = r.kind === 'reimburse';
  // While choosing, a row is ticked, not opened; one that cannot be chosen now has no tick and says why (never faded: its words must stay readable).
  const act = select ? (select.open ? select.onToggle : undefined) : onOpen;
  return (
    <li className="border-t border-slate-100 first:border-t-0 dark:border-navy-700">
      <div
        // While choosing the tick is the one control (a button holding a checkbox is not valid); the row still takes a click.
        {...(select ? {} : { role: 'button', tabIndex: 0, onKeyDown: (e: React.KeyboardEvent) => e.key === 'Enter' && (e.preventDefault(), onOpen()) })}
        onClick={act}
        className={`${select && !select.open ? 'cursor-not-allowed' : 'cursor-pointer'} ${select?.checked ? 'bg-brand-50 dark:bg-brand-500/10' : ''} flex items-start gap-3 px-4 py-3 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600 sm:px-5 dark:hover:bg-navy-700/40 dark:focus-visible:ring-brand-400`}
        data-testid="approval-row"
      >
        {select && (select.open ? <SelectBox compact checked={select.checked} onChange={select.onToggle} label={`Chọn khoản #${r.billId}`} /> : <span className="w-10 shrink-0" aria-hidden />)}
        <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">#{r.billId}: {r.description}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>{dayVN(r.date)}</span>
              <span>Người ứng: {r.payerName}</span>
              {/* Only a fund payment is told apart (Plan BW): the same words on every shared khoản only made each row a line taller (Plan BZ). */}
              {fund && (
                <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                  <HandCoins size={11} aria-hidden /> {KIND_LABEL[r.kind]}
                </span>
              )}
            </p>
          </div>
          <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${st.cls}`}>{st.label}</span>
        </div>
        <p className={`mt-1.5 text-sm font-medium ${select && !select.open ? 'text-slate-500 dark:text-slate-400' : 'text-brand-700 dark:text-brand-300'}`}>{select && !select.open ? select.why : rowSentence(r, now)}</p>
        </div>
      </div>
    </li>
  );
}
