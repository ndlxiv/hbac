import { ErrorState } from '../../components/ui/StatePanel';
import type { BillKind } from '@hbac/contract';
import { Bell, HandCoins, MailWarning, MessageSquareWarning, PencilLine, Plus, Search } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { FilterCheck, FilterPopover, ViewTabs } from '../../components/ui/FilterBar';
import { PageBar } from '../../components/ui/PageBar';
import { Select } from '../../components/ui/Select';
import { SelectBox } from '../../components/ui/SelectBox';
import { SelectionHeader } from '../../components/ui/SelectionHeader';
import { SelectToggle } from '../../components/ui/SelectToggle';
import * as ui from '../../components/ui/styles';
import { Tabs } from '../../components/ui/Tabs';
import { useAuth } from '../../contexts/auth';
import { usePaged } from '../../hooks/use-paged';
import { useSelection } from '../../hooks/use-selection';
import { allIn, someIn } from '../../lib/selection';
import { dayVN, formatCurrency } from '../../lib/format';
import { paths } from '../../routes/paths';
import { approvalsCountQuery, approvalsQueryFor, billsSection, legacyApprovalsParams, type BillsSection } from '../../routes/bills-sections';
import { useBillDraft, useClubBills, useMyApprovals, useMyCreatedBills, useMyDebts, usePendingCounts } from '../../services/queries';
import { useBillLink } from './use-bill-link';
import { MyPayments } from './MyPayments';
import { OwedCard } from './OwedCard';
import { pickDraft, readDraft, readDraftAt, sessionStore } from './bill-draft';
import {
  BILL_DETAIL_STATUS_LABEL,
  BILL_VIEW_TABS,
  billRefinementCount,
  billViewCounts,
  filterBills,
  KIND_LABEL,
  legacyStageToFilters,
  NO_BILL_REFINEMENT,
  stageBadge,
  STAGE_FILTERS,
  withMonthHeaders,
  type BillDetailStatus,
  type BillRefinement,
  type BillViewTab,
  type ListBill,
  type StageFilter,
} from './bill-stage';
import { BillDetailModal } from './BillDetailModal';
import { remindable, remindWhy } from './bill-bulk';
import { useBulkBills } from './use-bulk-bills';

/**
 * Thu/Chi, the list (Plan BT, widened by Plan BV, 3-tier filters in Plan DM): every khoản the member created
 * or fronted, and for a holder of bills.viewAll a second view, Toàn CLB (Plan DK).
 */
const isStage = (v: string | null): v is StageFilter => STAGE_FILTERS.some((f) => f.key === v);
const isViewTab = (v: string | null): v is BillViewTab => BILL_VIEW_TABS.some((t) => t.key === v);
const isKind = (v: string | null): v is BillKind => v === 'split' || v === 'reimburse';
const isDetailStatus = (v: string | null): v is Exclude<BillDetailStatus, 'all'> =>
  v === 'pending' || v === 'open' || v === 'rejected' || v === 'cancelled';

const Approvals = lazy(() => import('../approvals/Approvals').then((module) => ({ default: module.Approvals })));

export function BillsPage() {
  const { isAlumni } = useAuth();
  const { hash, pathname } = useLocation();
  const legacyApprovals = pathname.replace(/\/+$/, '') === paths.approvals;
  const [params, setParams] = useSearchParams();
  const section = billsSection(params);
  const legacyPayment = params.has('payment');
  const approvalQuery = approvalsQueryFor(params);
  const showingTodo = section === 'work' && approvalQuery.view === 'todo';
  const { data: pending } = usePendingCounts();
  // The existing nav counts bound the number of distinct bills. For zero or one,
  // they already answer it without loading the work queue.
  const upperBound = pending ? pending.ownerPending + pending.pendingBills + (pending.reimbursePending ?? 0) : undefined;
  const mayOverlap = upperBound !== undefined && upperBound > 1;
  const todo = useMyApprovals(
    showingTodo ? approvalQuery : approvalsCountQuery,
    !legacyPayment && !legacyApprovals && (showingTodo || mayOverlap),
  );
  const todoCount = showingTodo || mayOverlap ? todo.data?.all : upperBound;

  if (legacyApprovals || legacyPayment) {
    const next = legacyApprovals ? legacyApprovalsParams(params) : new URLSearchParams(params);
    if (legacyPayment && !legacyApprovals) {
      next.delete('payment');
      if (section !== 'bills') next.set('section', section);
    }
    const query = next.toString();
    return <Navigate to={`${paths.bills}${query ? '?' + query : ''}${hash}`} replace />;
  }

  const pick = (key: BillsSection) => {
    if (key === section) return;
    const next = new URLSearchParams();
    if (key !== 'bills') next.set('section', key);
    setParams(next);
  };

  return (
    <div className={`${ui.page.manage} ${ui.stack}`}>
      {/* One row (Plan EA): the page's areas, and what is made here beside them from md. */}
      <div className="flex items-center justify-between gap-3">
        <Tabs<BillsSection> label="Thu/Chi" idPrefix="finance-tab-" value={section} onChange={pick} items={[
          { key: 'bills', label: 'Khoản' },
          { key: 'payments', label: 'Thanh toán' },
          { key: 'work', label: 'Xử lý', count: todoCount, alert: true },
        ]} />
        {!isAlumni && (
          <Link to={paths.create} className={`${ui.button.primary} hidden shrink-0 md:inline-flex`} data-testid="bills-new">
            <Plus size={16} aria-hidden /> Tạo khoản
          </Link>
        )}
      </div>
      <section role="tabpanel" aria-labelledby={`finance-tab-${section}`} className="min-w-0">
        {section === 'payments' ? <MyPayments /> : section === 'work' ? (
          <Suspense fallback={<p role="status">Đang tải…</p>}>
            <Approvals todoCount={todoCount} />
          </Suspense>
        ) : <BillsList />}
      </section>
    </div>
  );
}

function BillsList() {
  const { member, isAlumni, can } = useAuth();
  const me = member?.memberId ?? '';
  const [params, setParams] = useSearchParams();
  // Shown to the holder of bills.viewAll only, by permission and never by a role's name.
  const viewAll = can('bills.viewAll');
  const scope: 'mine' | 'club' = viewAll && params.get('scope') === 'club' ? 'club' : 'mine';
  const club = scope === 'club';
  const created = useMyCreatedBills(!club);
  const serverDraft = useBillDraft(!club && !isAlumni);
  const debts = useMyDebts(!club);
  const q = params.get('q') ?? '';
  const clubBills = useClubBills(club);
  // A link from a notification carries ?bill=<uuid>: open that khoản, or say why it cannot be (Plan CK).
  const { openId, setOpenId, gone: billGone, failure: billFailure, close: closeBill } = useBillLink();

  const source = club ? clubBills : created;
  const list: ListBill[] = useMemo(() => source.data ?? [], [source.data]);
  const viewCounts = useMemo(() => billViewCounts(list), [list]);

  // Parse URL params, supporting legacy ?stage= links seamlessly; no filter is applied by default.
  const askedStage = params.get('stage');
  const legacy = isStage(askedStage) ? legacyStageToFilters(askedStage, club) : null;

  const view: BillViewTab = isViewTab(params.get('view')) ? (params.get('view') as BillViewTab) : (legacy?.view ?? 'all');
  const refinement: BillRefinement = useMemo(
    () => ({
      kind: isKind(params.get('kind')) ? (params.get('kind') as BillKind) : (legacy?.refinement.kind ?? 'all'),
      status: isDetailStatus(params.get('status')) ? (params.get('status') as Exclude<BillDetailStatus, 'all'>) : (legacy?.refinement.status ?? 'all'),
      unpaid: params.get('unpaid') === '1' || Boolean(legacy?.refinement.unpaid),
      reported: club && (params.get('reported') === '1' || Boolean(legacy?.refinement.reported)),
    }),
    [params, legacy, club],
  );
  const refinedCount = billRefinementCount(refinement);

  const patchParams = (patch: Partial<{ scope: 'mine' | 'club'; view: BillViewTab; q: string } & BillRefinement>) => {
    const next = new URLSearchParams(params);
    next.delete('stage');
    if (patch.scope !== undefined) {
      for (const k of ['view', 'kind', 'status', 'unpaid', 'reported', 'q', 'page', 'size']) next.delete(k);
      if (patch.scope === 'club') next.set('scope', 'club');
      else next.delete('scope');
      setParams(next, { replace: true });
      return;
    }
    const nextView = patch.view ?? view;
    const nextRef: BillRefinement = {
      kind: patch.kind ?? refinement.kind,
      status: patch.status ?? refinement.status,
      unpaid: patch.unpaid ?? refinement.unpaid,
      reported: club ? (patch.reported ?? refinement.reported) : false,
    };
    const nextQ = patch.q ?? q;

    if (nextView === 'all') next.delete('view');
    else next.set('view', nextView);

    if (nextRef.kind === 'all') next.delete('kind');
    else next.set('kind', nextRef.kind);

    if (nextRef.status === 'all') next.delete('status');
    else next.set('status', nextRef.status);

    if (!nextRef.unpaid) next.delete('unpaid');
    else next.set('unpaid', '1');

    if (!nextRef.reported) next.delete('reported');
    else next.set('reported', '1');

    if (!nextQ) next.delete('q');
    else next.set('q', nextQ);

    next.delete('page');
    setParams(next, { replace: true });
  };

  const clearFilters = () => patchParams({ view: 'all', q: '', ...NO_BILL_REFINEMENT });

  const shown = useMemo(() => filterBills(list, view, refinement, q), [list, view, refinement, q]);
  const paged = usePaged(shown, {
    id: 'bills',
    rowEstimate: 84,
    resetKey: `${scope}|${view}|${refinement.kind}|${refinement.status}|${refinement.unpaid}|${refinement.reported}|${q}`,
  });
  // Chọn (Plan BW): remind the people who have not paid, on several khoản at once.
  const selection = useSelection<string>();
  const bulk = useBulkBills();
  // Choosing to remind is for one's own khoản; Toàn CLB is to read (Plan DK).
  const remindIds = club ? [] : paged.rows.filter(remindable).map((b) => b.billId);
  const remindKey = remindIds.join(',');
  useEffect(() => {
    selection.keepOnly(remindKey ? remindKey.split(',') : []);
  }, [remindKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const chosen = paged.rows.filter((b) => selection.has(b.billId));

  // What was left half written: the later of this tab's copy and the account's.
  const local = me ? readDraft(sessionStore(), me) : null;
  const pick = pickDraft({ draft: local, at: me ? readDraftAt(sessionStore(), me) : 0 }, serverDraft.data);
  const draft = isAlumni ? null : pick === 'server' ? serverDraft.data?.data ?? null : pick === 'local' ? local : null;

  if (!viewAll && params.get('scope') === 'club') {
    const next = new URLSearchParams(params);
    next.delete('scope');
    next.delete('reported');
    return <Navigate to={{ search: next.toString() }} replace />;
  }

  const scopeSelect = viewAll && (
    <Select
      aria-label="Phạm vi"
      data-testid="bills-scope"
      value={scope}
      onChange={(e) => patchParams({ scope: e.target.value as 'mine' | 'club' })}
      className={`${ui.fieldBox} h-8 w-full shrink-0 !py-0 pr-9 font-semibold sm:h-9 sm:w-36`}
    >
      <option value="mine">Của tôi</option>
      <option value="club">Toàn CLB</option>
    </Select>
  );

  if (source.isPending && !source.data) {
    return (
      <div className="animate-pulse space-y-3" aria-busy="true">
        <div className="h-16 rounded-2xl bg-slate-200 dark:bg-navy-800" />
        <div className="h-24 rounded-2xl bg-slate-200 dark:bg-navy-800" />
        <div className="h-24 rounded-2xl bg-slate-200 dark:bg-navy-800" />
      </div>
    );
  }

  const rows = withMonthHeaders(paged.rows);
  const shownTotal = shown.reduce((sum, b) => sum + b.total, 0);
  const filtered = view !== 'all' || refinedCount > 0 || q.trim() !== '';

  return (
    <div className={ui.stack} data-testid="bills-page">
      {scope === 'mine' && <OwedCard compact />}
      {scope === 'mine' && debts.isError && !debts.data && (
        <ErrorState detail="Chưa tải được thông tin thanh toán." retry={() => void debts.refetch()} />
      )}

      {scope === 'mine' && draft && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200" data-testid="bills-draft">
          <PencilLine size={16} aria-hidden className="shrink-0" />
          <span className="min-w-0 flex-1">
            Đang soạn dở: <b>{draft.desc.trim() || 'khoản chưa đặt tên'}</b>
            {draft.amount > 0 && `, ${formatCurrency(draft.amount)}`}
          </span>
          <Link to={paths.create} className="-my-2 py-2 font-bold hover:underline">
            Tiếp tục
          </Link>
        </p>
      )}

      {/* Without a list there is no head: the choice still has to be there, or an empty "Của tôi" holds the reader. */}
      {scopeSelect && !(source.data && list.length > 0) && <div>{scopeSelect}</div>}

      {source.isError && !source.data ? (
        <ErrorState detail={club ? 'Chưa tải được các khoản của CLB.' : 'Chưa tải được danh sách thu chi của bạn.'} retry={() => void source.refetch()} />
      ) : club && source.isPending ? (
        <div className="space-y-2" aria-busy="true">
          {[...Array(3)].map((_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-200 dark:bg-navy-700" />)}
        </div>
      ) : list.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500 dark:border-navy-700 dark:text-slate-400" data-testid="bills-empty">
          <p>{club ? 'CLB chưa có khoản nào.' : 'Bạn chưa tạo hay ứng tiền cho khoản nào.'}</p>
        </div>
      ) : (
        <div className={`${ui.card} !p-0 overflow-clip`} data-testid={club ? 'club-bills' : undefined}>
          {/* Single-row desktop header, simplified 1-row mobile header (Plan DM). */}
          {selection.active ? (
            <SelectionHeader
              className="border-b border-slate-100 px-3 py-2 sm:px-5 dark:border-navy-700"
              count={selection.count}
              noun="khoản"
              total={remindIds.length}
              checked={allIn(selection.selected, remindIds)}
              some={someIn(selection.selected, remindIds)}
              onToggleAll={() => selection.toggleEvery(remindIds)}
              busy={bulk.busy}
              hint="Chọn khoản cần nhắc"
              onCancel={selection.exit}
              primary={{ label: `Nhắc ${selection.count} khoản`, short: 'Nhắc', icon: Bell, onClick: () => void bulk.remindMany(chosen).then((ran) => ran && selection.exit()) }}
            />
          ) : (
            <div className="border-b border-slate-100 bg-white dark:border-navy-700 dark:bg-navy-800">
              <div className="flex flex-col gap-2 px-3 py-2 sm:px-5 sm:py-2.5 md:flex-row md:flex-wrap md:items-center md:justify-between">
                <div className={`min-w-0 items-center gap-2 ${scopeSelect ? 'flex' : 'hidden sm:flex'}`}>
                  {scopeSelect}
                  <ViewTabs
                    label="Nhóm trạng thái"
                    hideEmpty
                    className="hidden sm:flex"
                    value={view}
                    onChange={(k) => patchParams({ view: k, status: 'all' })}
                    items={BILL_VIEW_TABS.map((t) => ({
                      key: t.key,
                      label: t.label,
                      count: viewCounts[t.key],
                    }))}
                  />
                </div>
                <div className="flex items-center gap-2 md:shrink-0">
                  <div className="relative min-w-0 flex-1 md:w-60 md:flex-none lg:w-72">
                    <Search size={14} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 sm:left-3 dark:text-slate-400" />
                    <input
                      type="search"
                      value={q}
                      onChange={(e) => patchParams({ q: e.target.value })}
                      placeholder="Tìm tên, số khoản…"
                      aria-label={club ? 'Tìm trong các khoản của CLB' : 'Tìm trong các khoản của tôi'}
                      className={`${ui.field} h-8 !py-0 pl-8 sm:h-9 sm:pl-9`}
                    />
                  </div>
                  <FilterPopover
                    label="Lọc khoản thu chi"
                    count={refinedCount + (view !== 'all' ? 1 : 0)}
                    onClear={() => patchParams({ view: 'all', ...NO_BILL_REFINEMENT })}
                    testId="bills-filter-button"
                  >
                    <div className="space-y-2 sm:hidden">
                      <label htmlFor="bills-filter-view" className={ui.label}>Nhóm trạng thái</label>
                      <Select
                        id="bills-filter-view"
                        value={view}
                        onChange={(e) => patchParams({ view: e.target.value as BillViewTab, status: 'all' })}
                        className={`${ui.field} pr-9`}
                      >
                        {BILL_VIEW_TABS.filter((t, i) => i === 0 || t.key === view || viewCounts[t.key] > 0).map((t) => (
                          <option key={t.key} value={t.key}>{t.label}</option>
                        ))}
                      </Select>
                    </div>
                    <div>
                      <label htmlFor="bills-filter-kind" className={ui.label}>Loại khoản</label>
                      <Select
                        id="bills-filter-kind"
                        value={refinement.kind}
                        onChange={(e) => patchParams({ kind: e.target.value as 'all' | BillKind })}
                        className={`${ui.field} pr-9`}
                      >
                        <option value="all">Mọi loại</option>
                        <option value="split">{KIND_LABEL.split}</option>
                        <option value="reimburse">{KIND_LABEL.reimburse}</option>
                      </Select>
                    </div>
                    <div>
                      <label htmlFor="bills-filter-status" className={ui.label}>Trạng thái chi tiết</label>
                      <Select
                        id="bills-filter-status"
                        value={refinement.status}
                        onChange={(e) => patchParams({ status: e.target.value as BillDetailStatus })}
                        className={`${ui.field} pr-9`}
                      >
                        <option value="all">Mọi trạng thái</option>
                        {(Object.keys(BILL_DETAIL_STATUS_LABEL) as Array<Exclude<BillDetailStatus, 'all'>>).map((k) => (
                          <option key={k} value={k}>{BILL_DETAIL_STATUS_LABEL[k]}</option>
                        ))}
                      </Select>
                    </div>
                    <fieldset className="space-y-1">
                      <legend className={ui.label}>Cần chú ý</legend>
                      <FilterCheck
                        label="Còn người chưa thanh toán"
                        checked={refinement.unpaid}
                        onChange={(unpaid) => patchParams({ unpaid })}
                      />
                      {club && (
                        <FilterCheck
                          label="Chờ xác nhận"
                          checked={refinement.reported}
                          onChange={(reported) => patchParams({ reported })}
                        />
                      )}
                    </fieldset>
                  </FilterPopover>
                  {remindIds.length > 0 && <SelectToggle quiet active={false} onEnter={selection.enter} onExit={selection.exit} label="Chọn nhiều khoản để nhắc người chưa trả" />}
                </div>
              </div>
            </div>
          )}

          {shown.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">Không có khoản nào khớp.</p>
              {filtered && <button type="button" onClick={clearFilters} className={ui.button.secondarySm}>Bỏ lọc</button>}
            </div>
          ) : (
            <>
              <ul ref={paged.listRef as React.Ref<HTMLUListElement>} style={paged.minHeight ? { minHeight: paged.minHeight } : undefined} data-testid="bills-list">
                {rows.map((r) =>
                  'header' in r ? (
                    <li key={`m-${r.header}-${paged.page}`} className="border-t border-slate-100 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600 first:border-t-0 sm:px-5 sm:py-1.5 dark:border-navy-700 dark:bg-navy-900/60 dark:text-slate-300">
                      <h2 className="text-xs">{r.header}</h2>
                    </li>
                  ) : (
                    <BillRow
                      key={r.bill.billId}
                      bill={r.bill}
                      onOpen={() => setOpenId(Number(r.bill.billId))}
                      select={selection.active ? { open: remindable(r.bill), checked: selection.has(r.bill.billId), why: remindWhy(r.bill), onToggle: () => selection.toggle(r.bill.billId) } : undefined}
                    />
                  ),
                )}
              </ul>
              <div
                data-testid="bills-summary"
                className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-3 py-2 text-xs text-slate-600 sm:px-5 dark:border-navy-700 dark:bg-navy-900/40 dark:text-slate-300"
              >
                <span className="tabular-nums font-medium">
                  {filtered ? `${shown.length} / ${list.length} khoản` : `${list.length} khoản`}
                </span>
                <span className="tabular-nums font-semibold text-slate-800 dark:text-slate-100">
                  Tổng {formatCurrency(shownTotal)}
                </span>
              </div>
            </>
          )}
          <PageBar paged={paged} noun="khoản" />
        </div>
      )}

      {(openId !== null || billGone || billFailure) && <BillDetailModal billId={openId} failure={billFailure} onClose={closeBill} />}
    </div>
  );
}

/** One khoản: concise summary in the list (title, date, amount, status); details open in the dialog. */
function BillRow({ bill: b, onOpen, select }: { bill: ListBill; onOpen: () => void; select?: { open: boolean; checked: boolean; why: string; onToggle: () => void } }) {
  const st = stageBadge(b.kind, b.status);
  const fund = b.kind === 'reimburse';
  // While choosing, a row is ticked, not opened; one that cannot be chosen has no tick and says why.
  const act = select ? (select.open ? select.onToggle : undefined) : onOpen;
  return (
    <li className="border-t border-slate-100 first:border-t-0 dark:border-navy-700">
      <div
        // While choosing the tick is the one control (a button holding a checkbox is not valid); the row still takes a click.
        {...(select ? {} : { role: 'button', tabIndex: 0, onKeyDown: (e: React.KeyboardEvent) => e.key === 'Enter' && onOpen() })}
        onClick={act}
        className={`${select && !select.open ? 'cursor-not-allowed' : 'cursor-pointer'} ${select?.checked ? 'bg-brand-50 [&_.text-slate-500]:text-slate-600 dark:bg-brand-500/10 dark:[&_.text-slate-500]:text-slate-400' : ''} flex items-start gap-2.5 px-3 py-2 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600 sm:gap-3 sm:px-5 sm:py-3 dark:hover:bg-navy-700/40 dark:focus-visible:ring-brand-400`}
        data-testid="bill-row"
      >
        {select && (select.open ? <SelectBox compact checked={select.checked} onChange={select.onToggle} label={`Chọn khoản #${b.billId}`} /> : <span className="w-10 shrink-0" aria-hidden />)}
        <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2.5 sm:gap-3">
          <div className="min-w-0">
            <p className="line-clamp-2 break-words text-[13px] font-semibold text-slate-800 sm:truncate sm:text-sm dark:text-slate-100">
              #{b.billId}: {b.description}
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-slate-500 sm:gap-x-2.5 sm:text-xs dark:text-slate-400">
              <span>{dayVN(b.date)}</span>
              <span className="font-semibold tabular-nums text-brand-700 dark:text-brand-400">{formatCurrency(b.total)}</span>
              {fund && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 sm:px-2 sm:text-xs dark:bg-navy-700 dark:text-slate-300">
                  <HandCoins size={10} aria-hidden /> {KIND_LABEL.reimburse}
                </span>
              )}
            </p>
          </div>
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold sm:px-2.5 sm:py-1 sm:text-xs ${st.cls}`}>{st.label}</span>
        </div>

        {b.mailFailed ? (
          <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
            <MailWarning size={14} aria-hidden className="shrink-0" /> Mail chưa đến {b.mailFailed} người. Mở khoản để xem lý do và gửi lại.
          </p>
        ) : null}
        {b.rejectionReason && (
          <div className="mt-2 flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2 dark:bg-rose-500/10">
            <MessageSquareWarning size={14} aria-hidden className="mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-rose-700 dark:text-rose-400">Lý do từ chối</p>
              <p className="break-words text-xs text-slate-600 dark:text-slate-300">{b.rejectionReason}</p>
            </div>
          </div>
        )}
        {select && !select.open && <p className="mt-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">{select.why}</p>}
        </div>
      </div>
    </li>
  );
}
