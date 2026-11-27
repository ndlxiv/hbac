import { EmptyState, ErrorState } from '../../components/ui/StatePanel';
import { RangeFilter, readDateRange } from '../../components/ui/RangeFilter';
import type { MyCreatedBill } from '@hbac/contract';
import { Bell, HandCoins, MailWarning, MessageSquareWarning, PencilLine, Plus, Search, Users } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { FilterPills } from '../../components/ui/FilterPills';
import { PageBar } from '../../components/ui/PageBar';
import { AppliedFilter, FilterButton } from '../../components/ui/PhoneFilter';
import { PageHeader } from '../../components/ui/PageHeader';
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
import { useAllPendingPayments, useBillDraft, useMyCreatedBills, useMyDebts } from '../../services/queries';
import { useBillLink } from './use-bill-link';
import { OwedCard } from './OwedCard';
import { groupByBill, matchShares } from '../approvals/approval-groups';
import { pickDraft, readDraft, readDraftAt, sessionStore } from './bill-draft';
import { filterList, KIND_LABEL, STAGE_FILTERS, stageBadge, stageCounts, withMonthHeaders, type StageFilter } from './bill-stage';
import { BillDetailModal } from './BillDetailModal';
import { landing } from './bill-landing';
import { remindable, remindWhy } from './bill-bulk';
import { useBulkBills } from './use-bulk-bills';

/**
 * Thu/Chi, the list (Plan BT, widened by Plan BV): every khoản the member created or fronted, to follow
 * and to look back on, with the ones still waiting for someone to pay one chip away; and for a holder of
 * bills.viewAll a second view, Toàn CLB, the club's khoản waiting on a payer's confirmation, to watch.
 * It is also the way into writing a new one. A member who has created nothing and has nothing half written goes
 * straight to the form instead, as the menu always did. A former member (alumnus) only follows what
 * they created before: no button, no form.
 */
const isStage = (v: string | null): v is StageFilter => STAGE_FILTERS.some((f) => f.key === v);

export function BillsPage() {
  const { member, isAlumni, can } = useAuth();
  const me = member?.memberId ?? '';
  const created = useMyCreatedBills();
  const serverDraft = useBillDraft();
  const debts = useMyDebts();
  const [params, setParams] = useSearchParams();
  const asked = params.get('stage');
  const stage: StageFilter = isStage(asked) ? asked : 'all';
  const q = params.get('q') ?? '';
  // Shown to the holder of bills.viewAll only, by permission and never by a role's name.
  const viewAll = can('bills.viewAll');
  const scope: 'mine' | 'club' = viewAll && params.get('scope') === 'club' ? 'club' : 'mine';
  // A link from a notification carries ?bill=<uuid>: open that khoản, or say why it cannot be (Plan CK).
  const { openId, setOpenId, gone: billGone, failure: billFailure, close: closeBill } = useBillLink();

  const setFilter = (key: 'stage' | 'q' | 'scope', value: string) => {
    const next = new URLSearchParams(params);
    if (key === 'scope') for (const k of ['stage', 'q', 'page', 'size', 'clubPage', 'clubSize']) next.delete(k);
    if (!value || value === 'all' || value === 'mine') next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  const clearFilters = () => setParams((current) => {
    const next = new URLSearchParams(current);
    for (const key of ['stage', 'q', 'range', 'group', 'page', 'clubPage']) next.delete(key);
    return next;
  }, { replace: true });

  const list = useMemo(() => created.data ?? [], [created.data]);
  const range = params.get('range');
  const dated = useMemo(() => {
    const days = readDateRange(range);
    return days ? list.filter((bill) => bill.date >= days.from && bill.date <= days.to) : list;
  }, [list, range]);
  const counts = useMemo(() => stageCounts(dated), [dated]);
  const shown = useMemo(() => filterList(dated, stage, q), [dated, stage, q]);
  const paged = usePaged(shown, { id: 'bills', rowEstimate: 84, resetKey: `${stage}|${q}|${range}` });
  // Chọn (Plan BW): remind the people who have not paid, on several khoản at once.
  const selection = useSelection<string>();
  const bulk = useBulkBills();
  const remindIds = paged.rows.filter(remindable).map((b) => b.billId);
  const remindKey = remindIds.join(',');
  useEffect(() => {
    selection.keepOnly(remindKey ? remindKey.split(',') : []);
  }, [remindKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const chosen = paged.rows.filter((b) => selection.has(b.billId));

  // What was left half written: the later of this tab's copy and the account's.
  const local = me ? readDraft(sessionStore(), me) : null;
  const pick = pickDraft({ draft: local, at: me ? readDraftAt(sessionStore(), me) : 0 }, serverDraft.data);
  const draft = isAlumni ? null : pick === 'server' ? serverDraft.data?.data ?? null : pick === 'local' ? local : null;

  // Nothing created and nothing begun: the form, as the menu used to open. Replace, so Back does not bounce.
  const where = landing({
    alumni: isAlumni, listPending: created.isPending, listFetching: created.isFetching, draftPending: serverDraft.isPending,
    created: list.length, hasDraft: draft !== null, opensBill: Boolean(params.get('bill')) || scope === 'club',
    debtsPending: debts.isPending, owes: (debts.data?.debts.length ?? 0) > 0,
  });
  if (where === 'form' && !created.isError) return <Navigate to={paths.create} replace />;

  if (where === 'wait') {
    return (
      <div className={`${ui.page.manage} animate-pulse space-y-3`} aria-busy="true">
        <div className="h-16 rounded-2xl bg-slate-200 dark:bg-navy-800" />
        <div className="h-24 rounded-2xl bg-slate-200 dark:bg-navy-800" />
        <div className="h-24 rounded-2xl bg-slate-200 dark:bg-navy-800" />
      </div>
    );
  }

  const rows = withMonthHeaders(paged.rows);
  const stageFilter = {
    label: 'Lọc theo trạng thái',
    value: stage,
    onChange: (k: typeof stage) => setFilter('stage', k),
    items: STAGE_FILTERS.map((f) => ({ key: f.key, label: f.label, short: f.short, count: counts[f.key] })),
  };
  const filtered = stage !== 'all' || q.trim() !== '';

  return (
    <div className={`${ui.page.manage} ${ui.stack}`} data-testid="bills-page">
      {/* On a phone the tab says the same, and the bar's "+" starts a khoản: the list stands first (Plan BY). */}
      <PageHeader
        className={scope === 'mine' ? 'hidden md:flex' : ''}
        title="Khoản của tôi"
        description={scope === 'club' ? 'Các khoản có người báo đã thanh toán, đang chờ người ứng xác nhận. Chỉ để xem.' : 'Mọi khoản bạn đã tạo hoặc ứng tiền, ở mọi trạng thái.'}
        actions={
          !isAlumni && (
            <Link to={paths.create} className={`${ui.button.primary} hidden md:inline-flex`} data-testid="bills-new">
              <Plus size={16} aria-hidden /> Tạo khoản
            </Link>
          )
        }
      />

      {viewAll && (
        <Tabs
          label="Phạm vi"
          value={scope}
          onChange={(k) => setFilter('scope', k)}
          items={[{ key: 'mine' as const, label: 'Của tôi' }, { key: 'club' as const, label: 'Toàn CLB' }]}
        />
      )}

      {scope === 'club' && <ClubKhoan q={q} range={range} onClearFilters={clearFilters} onQuery={(v) => setFilter('q', v)} onOpen={setOpenId} />}

      {scope === 'mine' && <OwedCard />}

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

      {scope === 'club' ? null : created.isError && !created.data ? (
        <ErrorState detail="Chưa tải được danh sách thu chi của bạn." retry={() => void created.refetch()} />
      ) : list.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500 dark:border-navy-700 dark:text-slate-400" data-testid="bills-empty">
          Bạn chưa tạo hay ứng tiền cho khoản nào.
        </p>
      ) : (
        <div className={`${ui.card} !p-0 overflow-clip`}>
          {/* The state pills and the search in the list's head, as every list on the screens (Plan BD); while choosing, the bar of Chọn takes its place. */}
          {selection.active ? (
            <SelectionHeader
              className="border-b border-slate-100 px-3 py-2 sm:px-4 dark:border-navy-700"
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
          <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:px-5 2xl:flex-row 2xl:items-center dark:border-navy-700">
            {/* One row only where the pills and the search both fit; at 1280 px the search hid the last pills. */}
            <RangeFilter />
            <FilterPills className="hidden sm:flex" {...stageFilter} />
            <div className="flex items-center gap-2 2xl:ml-auto">
              <div className="relative min-w-0 flex-1 2xl:w-72 2xl:flex-none">
                <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
                <input value={q} onChange={(e) => setFilter('q', e.target.value)} placeholder="Tìm theo tên, số khoản…" aria-label="Tìm trong các khoản của tôi" className={`${ui.field} pl-9`} />
              </div>
              <FilterButton allKey={'all' as const} {...stageFilter} />
              {remindIds.length > 0 && <SelectToggle quiet active={false} onEnter={selection.enter} onExit={selection.exit} label="Chọn nhiều khoản để nhắc người chưa trả" />}
            </div>
            <AppliedFilter allKey={'all' as const} items={stageFilter.items} value={stageFilter.value} onChange={stageFilter.onChange} />
          </div>
          )}

          {shown.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">Không có khoản nào khớp.</p>
              {(filtered || range) && <button type="button" onClick={clearFilters} className={ui.button.secondarySm}>Bỏ lọc</button>}
            </div>
          ) : (
            <ul ref={paged.listRef as React.Ref<HTMLUListElement>} style={paged.minHeight ? { minHeight: paged.minHeight } : undefined} data-testid="bills-list">
              {rows.map((r) =>
                'header' in r ? (
                  <li key={`m-${r.header}-${paged.page}`} className="border-t border-slate-100 bg-slate-50 px-4 py-1.5 text-xs font-semibold text-slate-600 first:border-t-0 sm:px-5 dark:border-navy-700 dark:bg-navy-900/60 dark:text-slate-300">
                    <h2 className="text-xs">{r.header}</h2>
                  </li>
                ) : (
                  <BillRow
                    key={r.bill.billId}
                    bill={r.bill}
                    me={member?.fullName ?? ''}
                    onOpen={() => setOpenId(Number(r.bill.billId))}
                    select={selection.active ? { open: remindable(r.bill), checked: selection.has(r.bill.billId), why: remindWhy(r.bill), onToggle: () => selection.toggle(r.bill.billId) } : undefined}
                  />
                ),
              )}
            </ul>
          )}
          <PageBar paged={paged} noun="khoản" />
        </div>
      )}

      {(openId !== null || billGone || billFailure) && <BillDetailModal billId={openId} failure={billFailure} onClose={closeBill} />}
    </div>
  );
}

/** One khoản: what it was, the day and the sum, where it stands, and a fund payment told by its name. */
function BillRow({ bill: b, me, onOpen, select }: { bill: MyCreatedBill; me: string; onOpen: () => void; select?: { open: boolean; checked: boolean; why: string; onToggle: () => void } }) {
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
        className={`${select && !select.open ? 'cursor-not-allowed' : 'cursor-pointer'} ${select?.checked ? 'bg-brand-50 [&_.text-slate-500]:text-slate-600 dark:bg-brand-500/10 dark:[&_.text-slate-500]:text-slate-400' : ''} flex items-start gap-3 px-4 py-3 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600 sm:px-5 dark:hover:bg-navy-700/40 dark:focus-visible:ring-brand-400`}
        data-testid="bill-row"
      >
        {select && (select.open ? <SelectBox compact checked={select.checked} onChange={select.onToggle} label={`Chọn khoản #${b.billId}`} /> : <span className="w-10 shrink-0" aria-hidden />)}
        <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
              #{b.billId}: {b.description}
            </p>
            {/* What waits on the viewer comes first (Plan CE A5): the one who fronted it confirms what was reported. */}
            {(b.toConfirm ?? 0) > 0 && (
              <p className="mt-0.5 text-xs font-bold text-brand-700 dark:text-brand-300" data-testid="bill-row-confirm">
                {b.toConfirm} người chờ bạn xác nhận đã nhận tiền
              </p>
            )}
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>{dayVN(b.date)}</span>
              <span className="font-semibold tabular-nums text-brand-700 dark:text-brand-400">{formatCurrency(b.total)}</span>
              {b.payerName !== me && <span>Người ứng: {b.payerName}</span>}
              {b.createdByName !== me && <span>Người tạo: {b.createdByName}</span>}
              {b.unpaid - (b.toConfirm ?? 0) > 0 && <span className="font-semibold text-amber-700 dark:text-amber-300">Còn {b.unpaid - (b.toConfirm ?? 0)} người chưa thanh toán</span>}
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 font-bold text-slate-600 dark:bg-navy-700 dark:text-slate-300">
                {fund ? <HandCoins size={11} aria-hidden /> : <Users size={11} aria-hidden />} {KIND_LABEL[b.kind]}
              </span>
            </p>
          </div>
          <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${st.cls}`}>{st.label}</span>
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

/** Toàn CLB (bills.viewAll): the khoản with shares reported as paid and waiting for their payer, one row each, to read. */
function ClubKhoan({ q, range, onClearFilters, onQuery, onOpen }: { q: string; range: string | null; onClearFilters: () => void; onQuery: (v: string) => void; onOpen: (id: number) => void }) {
  const all = useAllPendingPayments();
  const groups = useMemo(() => {
    const dates = readDateRange(range);
    const shares = all.data ?? [];
    const inRange = dates ? shares.filter(({ billDate }) => billDate >= dates.from && billDate <= dates.to) : shares;
    return groupByBill(matchShares(inRange, q));
  }, [all.data, range, q]);
  const filtered = Boolean(q.trim() || readDateRange(range));
  const paged = usePaged(groups, { id: 'club-bills', prefix: 'club', rowEstimate: 76, resetKey: `${q}|${range}` });
  return (
    <div className={`${ui.card} !p-0 overflow-hidden`} data-testid="club-bills">
      <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:px-5 lg:flex-row dark:border-navy-700">
        <RangeFilter />
        <div className="relative lg:ml-auto lg:w-72">
          <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
          <input value={q} onChange={(e) => onQuery(e.target.value)} placeholder="Tìm theo tên, số khoản…" aria-label="Tìm trong các khoản của CLB" className={`${ui.field} pl-9`} />
        </div>
      </div>
      {all.isPending ? (
        <div className="space-y-2 p-4" aria-busy="true">
          {[...Array(3)].map((_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-200 dark:bg-navy-700" />)}
        </div>
      ) : all.isError && !all.data ? (
        <ErrorState detail="Chưa tải được các khoản của CLB." retry={() => void all.refetch()} />
      ) : groups.length === 0 ? (
        <EmptyState title={filtered ? 'Không có khoản nào khớp.' : 'Không có khoản nào đang chờ xác nhận.'}
          detail={filtered ? 'Bỏ lọc để xem các khoản khác.' : 'Khoản sẽ hiện ở đây khi thành viên báo đã chuyển tiền.'}
          action={filtered && <button type="button" className={ui.button.secondarySm} onClick={onClearFilters}>Bỏ lọc</button>} />
      ) : (
        <ul ref={paged.listRef as React.Ref<HTMLUListElement>} style={paged.minHeight ? { minHeight: paged.minHeight } : undefined}>
          {paged.rows.map((g) => (
            <li key={g.billId} className="border-t border-slate-100 first:border-t-0 dark:border-navy-700">
              <div
                role="button"
                tabIndex={0}
                onClick={() => onOpen(g.billId)}
                onKeyDown={(e) => e.key === 'Enter' && onOpen(g.billId)}
                className="cursor-pointer px-4 py-3 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600 sm:px-5 dark:hover:bg-navy-700/40 dark:focus-visible:ring-brand-400"
              >
                <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">#{g.billId}: {g.description}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span>{dayVN(g.rows[0]?.billDate)}</span>
                  <span>Người ứng: {g.rows[0]?.payerName}</span>
                  <span className="font-semibold text-brand-700 dark:text-brand-400">{g.rows.length} phần chờ xác nhận, {formatCurrency(g.total)}</span>
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <PageBar paged={paged} noun="khoản" />
    </div>
  );
}
