import { friendlyError, vnDate } from '@hbac/contract';
import type { DebtItem } from '@hbac/contract';
import { PayGroups } from './PayGroups';
import { MyActions } from './MyActions';
import { debtSummary, groupQrUrl, groupTransferContent, payGroups, type PayGroup } from './pay-groups';
import { ChevronRight, GraduationCap, Landmark, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import type { MutableRefObject } from 'react';
import { paths } from '../../routes/paths';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAccountDialog } from '../../hooks/use-account-dialog';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { dayVN, formatCurrency } from '../../lib/format';
import { useModal } from '../../hooks/use-modal';
import { useMediaQuery } from '../../hooks/use-media-query';
import { usePaged } from '../../hooks/use-paged';
import { useTallest } from '../../hooks/use-tallest';
import { pagingKeys, parseSize, writePaging } from '../../lib/paging';
import { PageBar } from '../../components/ui/PageBar';
import { Avatar } from '../../components/ui/Avatar';
import { BillDetailModal } from '../bills/BillDetailModal';
import { useAvatarOf, useConfirmPayment, useMemberActivity, useMyDebts, useMyUpcoming, useUnsettledShares } from '../../services/queries';
import { useBillLink } from '../bills/use-bill-link';
import { BankAppActions } from '../../components/BankAppActions';
import { CopyValue } from '../../components/CopyValue';
import * as ui from '../../components/ui/styles';
import { Tabs } from '../../components/ui/Tabs';

type View = 'unpaid' | 'history';

export function Portal() {
  const { member, isAlumni } = useAuth();
  const accountDialog = useAccountDialog();
  const handleAuthError = useAuthGuard();
  const toast = useToast();
  const confirm = useConfirm();

  const { data: debts, isPending: loading } = useMyDebts();
  const confirmPayment = useConfirmPayment();
  // Money others owe the member, on bills they fronted (the Approvals "Chưa thu" list).
  const unsettled = useUnsettledShares();
  const avatarOf = useAvatarOf();
  const [qrFor, setQrFor] = useState<Transfer | null>(null);
  // The khoản's page, with its whole history: every member on a khoản may open it (Plan BV).
  const [openBill, setOpenBill] = useState<number | null>(null);
  // The band's attendance this gen (an existing read) and "Sắp tới" (the caller's own, Plan BF).
  const activity = useMemberActivity(member?.memberId, 'gen', !isAlumni);
  const upcoming = useMyUpcoming(!isAlumni);

  const [view, setView] = useState<View>('unpaid');
  // The payer whose shares are being reported as transferred (one "Đã chuyển" may cover several khoản).
  const [busyPayer, setBusyPayer] = useState<string | null>(null);


  /**
   * Deep link (?bill=<id>) from an email or a notification: once debts load,
   * switch to the view that actually contains the bill, then scroll to it and
   * flash a ring. One-shot per bill id — dlDoneRef stops it re-firing when the
   * user changes view, and resets when a new id arrives (a notification
   * clicked while already on this screen).
   */
  const [params, setSearchParams] = useSearchParams();
  const focus = params.get('focus');
  // The khoản a link names; one that is not this member's is ignored as before, one that could not be looked up
  // (a network blip) says so with Thử lại (Plan CK).
  const { ref: billRef, linked: dlBill, failure: billFailure, close: closeBillLink } = useBillLink();

  // "Khoản cần trả" in pages (Plan BK), one set for the phone's cards and the table, each with its
  // own row estimate. A new view (Chưa xong, Đã xong) starts at its first page.
  // What is still owed is shown by payer, all of it (a handful of people); only the history pages.
  const listItems = (view === 'history' ? debts?.paidHistory : undefined) ?? [];
  const unpaidItems = debts?.debts ?? [];
  const groups = payGroups(unpaidItems);
  const summary = debtSummary(unpaidItems);
  const today = vnDate();
  const wide = useMediaQuery('(min-width: 1024px)');
  useEffect(() => {
    const section = focus === 'payments' ? (wide ? 'portal-debts' : 'portal-debts-m')
      : focus === 'upcoming' ? 'portal-next' : null;
    if (!section || loading) return;
    if (focus === 'payments') setView('unpaid');
    const frame = requestAnimationFrame(() => {
      document.getElementById(section)?.scrollIntoView({ block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [focus, loading, wide]);
  const paged = usePaged(listItems, { id: 'portal-debts', prefix: 'debt', rowEstimate: wide ? 61 : 112, resetKey: view });
  const tallest = useTallest(paged.pages > 1 && !wide, `${paged.per}|${view}`);
  const cardsRef = (el: HTMLDivElement | null) => {
    tallest.ref.current = el;
    if (!wide) (paged.listRef as MutableRefObject<HTMLElement | null>).current = el;
  };
  const cardsMin = Math.max(paged.minHeight ?? 0, tallest.minHeight ?? 0) || undefined;
  const [dlHighlight, setDlHighlight] = useState<string | null>(null);
  const dlDoneRef = useRef(false);
  useEffect(() => {
    dlDoneRef.current = false;
  }, [billRef]);

  useEffect(() => {
    if (!dlBill || loading || !debts || dlDoneRef.current) return;
    const inUnpaid = debts.debts.some((d) => String(d.billId) === String(dlBill));
    const inPaid = debts.paidHistory.some((d) => String(d.billId) === String(dlBill));
    const targetView: View | null = inUnpaid ? 'unpaid' : inPaid ? 'history' : null;
    if (!targetView) {
      dlDoneRef.current = true; // bill is not this member's — ignore the link
      return;
    }
    if (view !== targetView) {
      setView(targetView); // switch first; the effect re-runs against the new view
      return;
    }
    // Then the page holding it (Plan BK), in place of the page shown, without a step in the history.
    const at = listItems.findIndex((d) => String(d.billId) === String(dlBill));
    const onPage = at < 0 ? paged.page : Math.floor(at / paged.per) + 1;
    if (onPage !== paged.page) {
      const keys = pagingKeys('debt');
      setSearchParams((prev) => new URLSearchParams(writePaging(`?${prev.toString()}`, 'debt', onPage, parseSize(prev.get(keys.size)))), { replace: true });
      return;
    }
    // The table from sm, a card on a phone: the one on screen.
    const el = [document.getElementById('portal-bill-' + dlBill), document.getElementById('portal-bill-m-' + dlBill)].find((x) => x?.offsetParent) ?? null;
    if (!el) return;
    dlDoneRef.current = true;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setDlHighlight(String(dlBill));
    setTimeout(() => setDlHighlight(null), 2800);
  }, [dlBill, loading, debts, view, paged.page, paged.per]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * One "Đã chuyển" for everything still owed to one person (Plan CE A2): each share is reported through the same
   * action as before, one at a time, and the payer still confirms each. What failed is said by name.
   */
  const handleReport = async (g: PayGroup) => {
    const one = g.open.length === 1 ? g.open[0]! : null;
    const ok = await confirm(
      one
        ? `Xác nhận đã chuyển ${formatCurrency(one.amount)} cho ${g.payerName} (Khoản #${one.billId})? ${g.payerName} sẽ xác nhận để hoàn tất.`
        : `Xác nhận đã chuyển ${formatCurrency(g.toPay)} cho ${g.payerName}, gồm ${g.open.length} khoản? ${g.payerName} sẽ xác nhận từng khoản.`,
      { title: 'Xác nhận chuyển khoản', confirmText: 'Đã chuyển khoản' },
    );
    if (!ok) return;
    setBusyPayer(g.payerId);
    const failed: string[] = [];
    try {
      for (const d of g.open) {
        try {
          await confirmPayment.mutateAsync(d.billId);
        } catch (e) {
          if (handleAuthError(e)) return;
          failed.push(`${d.description}: ${friendlyError(e)}`);
        }
      }
      const done = g.open.length - failed.length;
      if (failed.length === 0) toast.success(done === 1 ? `Đã báo, chờ ${g.payerName} xác nhận` : `Đã báo ${done} khoản, chờ ${g.payerName} xác nhận`);
      else toast.error(`${done > 0 ? `Đã báo ${done} khoản. ` : ''}Chưa báo được: ${failed.join('; ')}`);
    } finally {
      setBusyPayer(null);
    }
  };

  /** The QR for everything still owed to one person: the server's own for one share, one built for several. */
  const transferFor = (g: PayGroup): Transfer => {
    const one = g.open.length === 1 ? g.open[0]! : null;
    const content = groupTransferContent(g.open);
    return {
      amount: g.toPay,
      payerName: g.payerName,
      what: one ? one.description : `${g.open.length} khoản: ${g.open.map((d) => d.description).join(', ')}`,
      bank: g.payerBank,
      qrUrl: one ? one.qrUrl : groupQrUrl(g.payerBank, g.toPay, content),
      content,
    };
  };

  const owed = unsettled.data ?? [];
  const owedTotal = owed.reduce((sum, x) => sum + x.amount, 0);
  const owedPeople = new Set(owed.map((x) => x.memberId)).size;
  const lateText = summary.late === 1 ? `, quá hạn ${summary.mostDaysLate} ngày` : summary.late > 1 ? `, ${summary.late} khoản quá hạn` : '';
  const rate = activity.data?.attendance?.rate;
  const rateText = rate === null || rate === undefined ? null : `${Math.round(rate * 100)}%`;

  // The navy band, as drawn (Plan BF): what you owe; what others owe you and your attendance this
  // gen, divided; Tạo bill. On a phone the two figures sit under a line and the button is the bar's.
  const hero = (
    <section aria-label="Tóm tắt" className="flex flex-col gap-3 rounded-2xl bg-navy-900 p-5 text-white md:flex-row md:items-center md:justify-between md:gap-6 md:px-6">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-brand-200">Bạn cần trả</p>
        <p className="mt-1 text-[30px] font-extrabold leading-[38px] tabular-nums md:text-[32px] md:leading-10" data-testid="portal-to-pay">{formatCurrency(summary.toPay)}</p>
        <p className="mt-0.5 text-xs text-slate-300 md:text-sm">
          {summary.toPayCount === 0 ? 'Không còn khoản nào cần chuyển' : `${summary.toPayCount} khoản, cho ${summary.people} người${lateText}`}
        </p>
        {summary.reported > 0 && (
          <p className="mt-0.5 text-xs text-brand-200 md:text-sm" data-testid="portal-reported">
            Đã báo chuyển {formatCurrency(summary.reported)}, chờ xác nhận
          </p>
        )}
      </div>
      <div className="flex items-center justify-between border-t border-white/15 pt-3 md:gap-8 md:border-0 md:pt-0">
        <div>
          <p className="text-xs text-slate-300">Chưa thanh toán cho bạn</p>
          <p className="font-bold tabular-nums md:text-xl">{unsettled.isPending ? '…' : formatCurrency(owedTotal)}</p>
        </div>
        <span aria-hidden className="hidden h-10 w-px bg-white/15 md:block" />
        <div className="text-right md:text-left">
          <p className="text-xs text-slate-300">Tỷ lệ điểm danh</p>
          <p className="font-bold tabular-nums md:text-xl">{activity.isPending ? '…' : rateText ?? <span className="text-sm font-normal text-slate-300">Chưa có buổi nào</span>}</p>
        </div>
        {!isAlumni && (
          <Link to={paths.create} className="hidden min-h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-bold text-navy-900 transition-colors hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 md:inline-flex dark:bg-brand-700 dark:text-white dark:hover:bg-brand-800">
            <Plus size={16} aria-hidden /> Tạo khoản
          </Link>
        )}
      </div>
    </section>
  );

  if (loading) {
    return (
      <div className={`${ui.page.manage} animate-pulse space-y-5`}>
        <div className="h-32 w-full rounded-2xl bg-slate-200 dark:bg-navy-800" />
        <div className="grid gap-5 min-[1400px]:grid-cols-[minmax(0,1fr)_22.5rem]">
          <div className="h-72 rounded-2xl bg-slate-200 dark:bg-navy-800" />
          <div className="h-56 rounded-2xl bg-slate-200 dark:bg-navy-800" />
        </div>
      </div>
    );
  }

  /** A settled share's chip (the history; what is still owed reads by payer, `PayGroups`). */
  const stateChip = (item: (typeof listItems)[number]) => <span className={chip.ok}>Đã trả{item.paidDate ? ` ${item.paidDate}` : ''}</span>;
  const actions = (_item: (typeof listItems)[number]) => null;
  const who = (item: (typeof listItems)[number], short = false) => `Người ứng ${item.payerName}, ${short ? dayVN(item.date).slice(0, 5) : dayVN(item.date)}`;

  // One line, no picture: what stands next to it on this screen matters more than an empty list, and "Tạo khoản" is in the band above.
  const empty = (
    <div className="px-5 py-4" data-testid="portal-empty">
      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
        {view === 'unpaid' ? 'Không có khoản cần thanh toán nào' : 'Chưa có lịch sử thanh toán'}
      </p>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        {view === 'unpaid' ? 'Khi bạn ứng tiền cho một khoản chung, tạo khoản để mọi người chuyển trả.' : 'Các khoản bạn đã trả sẽ hiện ở đây.'}
      </p>
    </div>
  );

  const ring = (id: number) => (dlHighlight === String(id) ? 'ring-2 ring-inset ring-brand-500' : '');
  const groupList = (flat: boolean) => (
    <PayGroups
      groups={groups}
      today={today}
      flat={flat}
      idPrefix={flat ? 'portal-bill-' : 'portal-bill-m-'}
      ring={ring}
      busyPayer={busyPayer}
      avatarOf={avatarOf}
      onOpenBill={setOpenBill}
      onPay={(g) => setQrFor(transferFor(g))}
      onReport={(g) => void handleReport(g)}
    />
  );
  const shown = view === 'unpaid' ? unpaidItems : listItems;
  const viewTabs = (phone = false) => (
    <Tabs
      className={phone ? '!inline-flex !w-auto' : ''}
      label="Khoản của tôi"
      items={[
        { key: 'unpaid', label: 'Chưa xong' },
        { key: 'history', label: 'Đã xong' },
      ]}
      value={view}
      onChange={setView}
    />
  );
  const upcomingEvents = upcoming.data?.events ?? [];
  const upcomingTasks = upcoming.data?.tasks ?? [];

  return (
    <div className={`${ui.page.manage} space-y-4 md:space-y-5`}>
      {hero}

      <MyActions />

      {member?.status === 'alumni' && (
        <div data-testid="alumni-banner" className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <GraduationCap size={20} className="mt-0.5 shrink-0" />
          <p>
            Bạn là cựu thành viên. Bạn vẫn trả được các khoản cần thanh toán và xác nhận tiền người khác trả cho bạn, nhưng không tạo hoặc tham gia khoản mới.
            {(debts?.totalDebt ?? 0) === 0 ? ' Bạn không còn khoản cần thanh toán.' : ''}
          </p>
        </div>
      )}

      {member?.status === 'active' && !member.bankNumber && (
        <Link
          {...accountDialog.link('bank')}
          data-testid="onboarding-bank"
          className="flex items-center gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-4 text-sm text-brand-800 transition-colors hover:bg-brand-100 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200"
        >
          <Landmark size={20} className="shrink-0" />
          <span className="flex-1">
            <strong>Hoàn thiện hồ sơ:</strong> thêm số tài khoản ngân hàng để mọi người chuyển trả tiền cho bạn khi bạn ứng trước.
          </span>
          <ChevronRight size={18} className="shrink-0" />
        </Link>
      )}

      <div className="grid items-start gap-5 min-[1400px]:grid-cols-[minmax(0,1fr)_22.5rem]">
        {/* A phone: the title and the tabs on one line, then a card per share (as drawn). */}
        <section aria-labelledby="portal-debts-m" className="min-w-0 space-y-3 lg:hidden">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <h2 id="portal-debts-m" className="whitespace-nowrap text-sm font-bold text-slate-800 dark:text-slate-100">Khoản cần trả</h2>
            {viewTabs(true)}
          </div>
          {shown.length === 0 ? <div className={`${ui.card} !p-0`}>{empty}</div> : view === 'unpaid' ? groupList(false) : (
          <>
          {/* Each card carries its gap below it, so the row estimate is a whole step. */}
          <div ref={cardsRef} style={cardsMin ? { minHeight: cardsMin } : undefined}>
          {paged.rows.map((item) => (
            <div key={item.billId} className="pb-3">
            <article id={'portal-bill-m-' + item.billId} className={`${ui.card} space-y-2.5 !px-4 !py-3.5 ${ring(item.billId)}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <button type="button" onClick={() => setOpenBill(item.billId)} aria-label={`Xem chi tiết và lịch sử khoản #${item.billId}`} className="break-words text-left font-semibold text-slate-800 hover:text-brand-700 hover:underline dark:text-slate-100 dark:hover:text-brand-300">{item.description}</button>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{who(item, true)}</p>
                </div>
                <p className="shrink-0 font-bold tabular-nums text-slate-800 dark:text-slate-100">{formatCurrency(item.amount)}</p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                {stateChip(item)}
                {actions(item)}
              </div>
            </article>
            </div>
          ))}
          </div>
          <PageBar paged={paged} noun="khoản" className="!mt-0 !border-t-0 !px-0 !pt-0" />
          </>
          )}
        </section>

        <section aria-labelledby="portal-debts" className={`${ui.card} hidden !p-0 overflow-hidden lg:block`}>
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-navy-700">
            <div>
              <h2 id="portal-debts" className="text-sm font-bold text-slate-800 dark:text-slate-100">Khoản cần trả</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Mỗi người ứng một lần chuyển: chuyển xong thì bấm Đã chuyển, họ sẽ xác nhận</p>
            </div>
            {viewTabs()}
          </div>
          {shown.length === 0 ? empty : view === 'unpaid' ? (
            <>
              {groupList(true)}
              <div className="flex min-h-11 items-center justify-end border-t border-slate-100 px-5 text-xs dark:border-navy-700">
                <Link to={paths.bills} className="font-semibold text-brand-700 hover:underline dark:text-brand-300">Xem tất cả khoản của tôi</Link>
              </div>
            </>
          ) : (
            <>
              <div style={paged.minHeight ? { minHeight: paged.minHeight + 37 } : undefined}>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold text-slate-500 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-400">
                    <th scope="col" className="px-4 py-2.5">Khoản</th>
                    <th scope="col" className="px-4 py-2.5">Trạng thái</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Số tiền</th>
                    <th scope="col" className="px-4 py-2.5"><span className="sr-only">Thao tác</span></th>
                  </tr>
                </thead>
                <tbody ref={wide ? paged.listRef : undefined} className="divide-y divide-slate-100 dark:divide-navy-700">
                  {paged.rows.map((item) => (
                    <tr key={item.billId} id={'portal-bill-' + item.billId} className={ring(item.billId)}>
                      <td className="px-4 py-3">
                        <button type="button" onClick={() => setOpenBill(item.billId)} aria-label={`Xem chi tiết và lịch sử khoản #${item.billId}`} className="text-left font-semibold text-slate-800 hover:text-brand-700 hover:underline dark:text-slate-100 dark:hover:text-brand-300">{item.description}</button>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{who(item)}</p>
                      </td>
                      <td className="px-4 py-3">{stateChip(item)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums text-slate-800 dark:text-slate-100">{formatCurrency(item.amount)}</td>
                      <td className="px-4 py-3 text-right">{actions(item)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
              {/* The pages (Plan BK), then the way to every bill of mine, which stands alone when one page has no bar (Plan BX). */}
              <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 border-t border-slate-100 pr-5 text-xs text-slate-500 dark:border-navy-700 dark:text-slate-400">
                <PageBar paged={paged} noun="khoản" className="min-w-0 flex-1 !border-t-0 !pl-5" />
                <Link to={`${paths.approvals}?tab=mine`} className="ml-auto font-semibold text-brand-700 hover:underline dark:text-brand-300">Xem tất cả khoản của tôi</Link>
              </div>
            </>
          )}
        </section>

        <div className="flex flex-col gap-5">
          <section aria-labelledby="portal-owed" className={`${ui.card} !p-0 overflow-hidden`}>
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-navy-700">
              <h2 id="portal-owed" className="text-sm font-bold text-slate-800 dark:text-slate-100">Chưa thanh toán cho bạn</h2>
              {owedPeople > 0 && <span className={chip.warn}>{owedPeople} người</span>}
            </div>
            {unsettled.isPending ? (
              <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">Đang tải…</p>
            ) : owed.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">Không có khoản chưa thanh toán.</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-navy-700">
                {owed.slice(0, 5).map((x) => (
                  <li key={`${x.billId}-${x.memberId}`}>
                    <Link to={`${paths.approvals}?tab=unsettled`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50 dark:hover:bg-navy-700/40">
                      <span className="flex min-w-0 items-center gap-3">
                        <Avatar name={x.memberName} url={avatarOf(x.memberId)} className="h-7 w-7 text-xs" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{x.memberName}</span>
                          <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{x.description}</span>
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-bold tabular-nums text-slate-800 dark:text-slate-100">{formatCurrency(x.amount)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="portal-next" className={`${ui.card} !p-0 overflow-hidden`}>
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-navy-700">
              <h2 id="portal-next" className="text-sm font-bold text-slate-800 dark:text-slate-100">Sắp tới</h2>
              <Link to={paths.tasks} className="text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300">Lịch</Link>
            </div>
            {upcoming.isPending ? (
              <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">Đang tải…</p>
            ) : upcomingEvents.length + upcomingTasks.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">Chưa có sự kiện hay việc nào sắp tới.</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-navy-700">
                {upcomingEvents.map((e) => (
                  <li key={`e${e.eventId}`} className="flex items-start gap-3 px-5 py-3">
                    <DateBlock top={`TH ${Number(e.startsAt.slice(5, 7))}`} day={e.startsAt.slice(8, 10)} />
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 dark:text-slate-100">{e.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{e.startsAt.slice(11, 16)}{e.location ? `, ${e.location}` : ''}, điểm danh bằng mã QR</p>
                    </div>
                  </li>
                ))}
                {upcomingTasks.map((t) => (
                  <li key={`t${t.taskId}`}>
                    <Link to={`${paths.tasks}?task=${t.publicId}`} className="flex items-start gap-3 px-5 py-3 hover:bg-slate-50 dark:hover:bg-navy-700/40">
                      <DateBlock top="HẠN" day={t.dueDate.slice(8, 10)} warn />
                      <span className="min-w-0">
                        <span className="block font-semibold text-slate-800 dark:text-slate-100">{t.title}</span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">Công việc: {t.projectName}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {qrFor && <QrDialog item={qrFor} onClose={() => setQrFor(null)} />}
      {openBill !== null && <BillDetailModal billId={openBill} onClose={() => setOpenBill(null)} />}
      {openBill === null && billFailure && <BillDetailModal billId={null} failure={billFailure} onClose={closeBillLink} />}
    </div>
  );
}

/** A day in a small block (as drawn): what it is above (the month, or "HẠN"), the day large. */
function DateBlock({ top, day, warn = false }: { top: string; day: string; warn?: boolean }) {
  return (
    <span aria-hidden className="w-11 shrink-0 text-center">
      <span className={`block text-xs font-bold ${warn ? 'text-amber-700 dark:text-amber-300' : 'text-brand-700 dark:text-brand-300'}`}>{top}</span>
      <span className="block text-xl font-extrabold leading-6 tabular-nums text-slate-800 dark:text-white">{day}</span>
    </span>
  );
}

/** Chips for a share's state, from the shared look (light tint, coloured text, 12px). */
const CHIP = 'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold';
const chip = {
  ok: `${CHIP} bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300`,
  info: `${CHIP} bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-200`,
  warn: `${CHIP} bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300`,
  err: `${CHIP} bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300`,
};

/**
 * How to pay one share: the QR to scan from another screen; on a phone also the bank's app and the QR as
 * a picture (`BankAppActions`, Plan BZ), since it cannot scan its own screen; and every detail to copy.
 * Someone who fronted a khoản may have taken their account away since: it says so, never a broken picture.
 */
interface Transfer {
  amount: number;
  payerName: string;
  /** The khoản's name, or "2 khoản: A, B" for one transfer covering several (Plan CE A2). */
  what: string;
  bank: DebtItem['payerBank'];
  qrUrl: string;
  content: string;
}

function QrDialog({ item, onClose }: { item: Transfer; onClose: () => void }) {
  const ref = useModal<HTMLDivElement>(onClose);
  const bank = item.bank;
  return (
    <div className="overlay-in fixed inset-0 z-[160] flex items-end justify-center bg-navy-950/60 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="qr-title"
        onClick={(e) => e.stopPropagation()}
        className="modal-in max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 pb-safe shadow-2xl sm:max-w-sm sm:rounded-3xl dark:bg-navy-800"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="qr-title" className="text-lg font-bold text-slate-800 dark:text-slate-100">Chuyển {formatCurrency(item.amount)}</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">cho {item.payerName}, {item.what}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className={ui.iconButton}>
            <X size={18} aria-hidden />
          </button>
        </div>
        {bank && item.qrUrl ? (
          <>
            <img src={item.qrUrl} alt={`Mã VietQR chuyển cho ${item.payerName}`} className="mx-auto mt-3 aspect-[27/32] w-full max-w-[11rem] rounded-xl bg-white object-contain p-1 md:max-w-[16rem]" />
            <p className="mt-1 hidden text-center text-xs text-slate-500 md:block dark:text-slate-400">Quét bằng app ngân hàng để chuyển</p>
            <BankAppActions transfer={{ ...bank, amount: item.amount, content: item.content }} qrUrl={item.qrUrl} backTo={paths.portal} />
            <div className="mt-3 space-y-0.5 rounded-xl bg-slate-50 px-3 py-1 dark:bg-navy-900" data-testid="transfer-details">
              <CopyValue label="Ngân hàng" value={bank.bankCode} />
              <CopyValue label="Số tài khoản" value={bank.bankNumber} />
              <CopyValue label="Số tiền" value={String(item.amount)} />
              <CopyValue label="Nội dung chuyển khoản" value={item.content} />
            </div>
          </>
        ) : (
          <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200" data-testid="transfer-no-bank">
            {item.payerName} chưa có tài khoản ngân hàng trên hệ thống. Nhờ họ thêm ở Cài đặt, Ngân hàng nhận tiền, rồi quay lại đây.
          </p>
        )}
      </div>
    </div>
  );
}
