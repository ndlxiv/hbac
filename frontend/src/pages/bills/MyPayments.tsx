import { friendlyError, vnDate } from '@hbac/contract';
import { Modal } from '../../components/ui/Modal';
import type { DebtItem } from '@hbac/contract';
import { PayGroups } from '../portal/PayGroups';
import { groupQrUrl, groupTransferContent, payGroups, type PayGroup } from '../portal/pay-groups';
import { ArrowLeft, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams, Link } from 'react-router-dom';
import { paths } from '../../routes/paths';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { formatCurrency } from '../../lib/format';
import { useMediaQuery } from '../../hooks/use-media-query';
import { offersPageSize, pageWindow, pagingKeys, parseSize, writePaging } from '../../lib/paging';
import { PageBar } from '../../components/ui/PageBar';
import { Avatar } from '../../components/ui/Avatar';
import { BillDetailModal } from './BillDetailModal';
import { useAvatarOf, useConfirmPayment, useMyDebts, usePaymentHistory, useUnsettledShares } from '../../services/queries';
import { useBillLink } from './use-bill-link';
import { BankAppActions } from '../../components/BankAppActions';
import { CopyValue } from '../../components/CopyValue';
import * as ui from '../../components/ui/styles';
import { ViewTabs } from '../../components/ui/FilterBar';
import { PageHeader } from '../../components/ui/PageHeader';
import { useAuth } from '../../contexts/auth';
import { OwedCard } from './OwedCard';
import { PaymentHistoryList } from './PaymentHistoryList';

type View = 'unpaid' | 'history';

export function MyPayments() {
  const { isAlumni } = useAuth();
  const handleAuthError = useAuthGuard();
  const toast = useToast();
  const confirm = useConfirm();

  const debtQuery = useMyDebts();
  const { data: debts, isPending: loading } = debtQuery;
  const confirmPayment = useConfirmPayment();
  // Money others owe the member, on bills they fronted (the Approvals "Chưa thu" list).
  const unsettled = useUnsettledShares();
  const avatarOf = useAvatarOf();
  const [qrFor, setQrFor] = useState<Transfer | null>(null);
  // The khoản's page, with its whole history: every member on a khoản may open it (Plan BV).
  const [openBill, setOpenBill] = useState<number | null>(null);
  const [params, setSearchParams] = useSearchParams();
  const view: View = params.get('view') === 'history' ? 'history' : 'unpaid';
  const [busyPayer, setBusyPayer] = useState<string | null>(null);
  const { hash } = useLocation();
  const { ref: billRef, linked: dlBill, gone: billGone, failure: billFailure, close: closeBillLink } = useBillLink();
  const [handledBill, setHandledBill] = useState<number | null>(null);
  const [highlight, setHighlight] = useState<number | null>(null);
  const unpaidItems = debts?.debts ?? [];
  const groups = payGroups(unpaidItems);
  const unpaidLink = unpaidItems.some((item) => item.billId === dlBill);
  const navigating = Boolean(billRef && dlBill && handledBill !== dlBill);
  const { page: pageKey, size: sizeKey } = pagingKeys('debt');
  const phone = useMediaQuery('(max-width: 639px)');
  const defaultSize = phone ? 10 : 20;
  const picked = parseSize(params.get(sizeKey));
  const size = phone ? defaultSize : picked ?? defaultSize;
  const rawPage = Number(params.get(pageKey));
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const q = (params.get('q') ?? '').slice(0, 150);
  const history = usePaymentHistory(page, size, q, view === 'history' && !navigating);
  const focus = usePaymentHistory(1, size, '', navigating && !loading && !unpaidLink, dlBill ?? undefined);
  const data = history.data;
  const listHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!billRef) setHandledBill(null);
  }, [billRef]);

  useEffect(() => {
    if (!navigating || !dlBill || loading) return;
    if (!unpaidLink && !focus.data && !focus.isError) return;
    if (!unpaidLink && !focus.data?.focusFound) {
      setOpenBill(dlBill);
      setHandledBill(dlBill);
      return;
    }
    const nextView = unpaidLink ? 'unpaid' : 'history';
    const nextPage = unpaidLink ? 1 : focus.data?.page ?? 1;
    if (view !== nextView || (!unpaidLink && (page !== nextPage || q))) {
      setSearchParams((current) => {
        const next = new URLSearchParams(writePaging(current.toString(), 'debt', nextPage, picked));
        if (nextView === 'history') next.set('view', 'history');
        else next.delete('view');
        next.delete('q');
        return next;
      }, { replace: true });
      return;
    }
    const row = document.getElementById(`portal-bill-${dlBill}`);
    if (!row) {
      setOpenBill(dlBill);
    } else {
      row.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
      setHighlight(dlBill);
    }
    setHandledBill(dlBill);
  }, [dlBill, focus.data, focus.isError, loading, navigating, page, picked, q, setSearchParams, unpaidLink, view]);

  useEffect(() => {
    if (highlight === null) return;
    const timer = window.setTimeout(() => setHighlight(null), 2800);
    return () => window.clearTimeout(timer);
  }, [highlight]);

  useEffect(() => {
    if (view !== 'unpaid' || loading || !/^#pay-group(?:s|-\d+)$/.test(hash)) return;
    document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' });
  }, [hash, loading, view]);

  useEffect(() => {
    if (navigating || view !== 'history' || !data || (!params.has(pageKey) && data.page === 1)) return;
    if (params.get(pageKey) === String(data.page) && data.page > 1) return;
    setSearchParams((current) => new URLSearchParams(writePaging(current.toString(), 'debt', data.page, picked)), { replace: true });
  }, [data, navigating, pageKey, params, picked, setSearchParams, view]);

  const changeView = (nextView: View) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (nextView === 'history') next.set('view', 'history');
      else next.delete('view');
      return next;
    });
  };

  const changeSearch = (value: string) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(writePaging(current.toString(), 'debt', 1, picked));
      if (value) next.set('q', value);
      else next.delete('q');
      return next;
    }, { replace: true });
  };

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
  const owedPeople = new Set(owed.map((x) => x.memberId)).size;
  const visibleHistory = navigating ? focus.data : data;
  const total = visibleHistory?.totalCount ?? 0;
  const pageRange = pageWindow(total, visibleHistory?.page ?? page, size);
  const paged = {
    ...pageRange, size, total,
    picker: offersPageSize({ phone, pages: pageRange.pages, total, byWindow: defaultSize }),
    setPage: (next: number) => {
      if (next === pageRange.page) return;
      setSearchParams((current) => new URLSearchParams(writePaging(current.toString(), 'debt', next, picked)));
      listHeading.current?.focus({ preventScroll: true });
      listHeading.current?.scrollIntoView({ block: 'nearest' });
    },
    setSize: (next: typeof size) => setSearchParams((current) => new URLSearchParams(writePaging(current.toString(), 'debt', 1, next))),
  };

  return (
    <div className={`${ui.page.manage} ${ui.stack}`}>
      <Link to={paths.bills} className={`${ui.button.secondarySm} self-start`}><ArrowLeft size={16} aria-hidden /> Thu/Chi</Link>
      <PageHeader title="Thanh toán của tôi" actions={!isAlumni && (
        <Link to={paths.create} className={`${ui.button.primary} hidden md:inline-flex`}><Plus size={16} aria-hidden /> Tạo khoản</Link>
      )} />
      <OwedCard onPaymentsPage={view === 'unpaid'} history={view === 'history'} />
      {debtQuery.isError && !debts && (
        <p role="alert" className={ui.card}>Chưa tải được khoản cần trả. <button type="button" className="underline" onClick={() => void debtQuery.refetch()}>Thử lại</button></p>
      )}
      <section className={`${ui.card} !p-0`} aria-labelledby="payment-list-heading">
        <h2 id="payment-list-heading" ref={listHeading} tabIndex={-1} className="sr-only">
          {view === 'history' ? 'Lịch sử đã trả' : 'Khoản cần trả'}
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2 dark:border-navy-700">
          <ViewTabs<View> label="Khoản thanh toán" value={view} onChange={changeView} items={[
            { key: 'unpaid', label: 'Chưa xong' }, { key: 'history', label: 'Đã xong' },
          ]} />
          {view === 'history' && <HistorySearch q={q} onChange={changeSearch} />}
        </div>
        {view === 'unpaid' ? (
          <div id="pay-groups" className="scroll-mt-24" data-testid="outstanding-payments">
            {loading ? <p role="status" className="p-4">Đang tải…</p> : groups.length > 0 ? (
              <>
                <p className="px-4 pt-3 text-sm text-slate-600 dark:text-slate-400">Chuyển một lần cho mỗi người ứng. Sau khi chuyển, bấm Đã chuyển để họ xác nhận.</p>
                <PayGroups groups={groups} today={vnDate()} flat idPrefix="portal-bill-"
                  ring={(id) => highlight === id ? 'ring-2 ring-inset ring-brand-500' : ''}
                  busyPayer={busyPayer} avatarOf={avatarOf} onOpenBill={setOpenBill}
                  onPay={(g) => setQrFor(transferFor(g))} onReport={(g) => void handleReport(g)} />
              </>
            ) : <p className="p-4 text-sm text-slate-600 dark:text-slate-400" data-testid="portal-empty">Không có khoản nào cần trả.</p>}
          </div>
        ) : history.isError && !visibleHistory && !navigating ? (
          <p role="alert" className="p-4">Chưa tải được lịch sử thanh toán. <button type="button" className="underline" onClick={() => void history.refetch()}>Thử lại</button></p>
        ) : !visibleHistory ? (
          <p role="status" className="p-4">Đang tải…</p>
        ) : total === 0 ? (
          <p role="status" className="p-4 text-sm text-slate-600 dark:text-slate-400" data-testid="portal-empty">
            {q.trim() ? 'Không tìm thấy khoản phù hợp.' : 'Chưa trả khoản nào.'}
          </p>
        ) : (
          <>
            <PaymentHistoryList items={visibleHistory.items} highlight={highlight} onOpen={setOpenBill} />
            <PageBar paged={paged} noun="khoản" className="[&>div>label]:hidden sm:[&>div>label]:flex"
              note={`${paged.start + 1}–${paged.end} / ${total} khoản, tổng ${formatCurrency(visibleHistory.totalAmount)}`} />
          </>
        )}
      </section>
      {(unsettled.isPending || owed.length > 0) && (
        <section aria-labelledby="portal-owed" className={`${ui.card} !p-0 overflow-hidden`}>
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-navy-700">
            <h2 id="portal-owed" className="text-sm font-bold text-slate-800 dark:text-slate-100">Chưa thanh toán cho bạn</h2>
            {owedPeople > 0 && <span className={chip.warn}>{owedPeople} người</span>}
          </div>
          {unsettled.isPending ? (
            <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">Đang tải…</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-navy-700">
              {owed.slice(0, 5).map((x) => (
                <li key={`${x.billId}-${x.memberId}`}>
                  <Link to={`${paths.approvals}?tab=todo`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50 dark:hover:bg-navy-700/40">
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
      )}
      {qrFor && <QrDialog item={qrFor} onClose={() => setQrFor(null)} />}
      {openBill !== null && <BillDetailModal billId={openBill} onClose={() => { setOpenBill(null); closeBillLink(); }} />}
      {openBill === null && (billGone || billFailure) && <BillDetailModal billId={null} failure={billFailure} onClose={closeBillLink} />}
    </div>
  );
}

function HistorySearch({ q, onChange }: { q: string; onChange: (value: string) => void }) {
  const [draft, setDraft] = useState(q);
  const [composing, setComposing] = useState(false);
  const committed = useRef(q);
  const write = useRef(onChange);
  useEffect(() => { write.current = onChange; }, [onChange]);
  useEffect(() => {
    if (q !== committed.current) {
      committed.current = q;
      setDraft(q);
    }
  }, [q]);
  useEffect(() => {
    if (composing || draft === committed.current) return;
    const timer = setTimeout(() => {
      committed.current = draft;
      write.current(draft);
    }, 250);
    return () => clearTimeout(timer);
  }, [composing, draft, q]);
  return (
    <div role="search" className="w-full sm:w-64">
      <label>
        <span className="sr-only">Tìm trong lịch sử thanh toán</span>
        <input type="search" name="q" className={ui.field} placeholder="Tìm tên, số khoản…" value={draft} maxLength={150}
          onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)}
          onChange={(event) => setDraft(event.target.value)} />
      </label>
    </div>
  );
}

const CHIP = 'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold';
const chip = {
  warn: `${CHIP} bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300`,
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
  const bank = item.bank;
  return (
    <Modal open onClose={onClose} size="short" labelledBy="qr-title" testId="qr-dialog">
      <div className="min-h-0 flex-1 overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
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
            <BankAppActions transfer={{ ...bank, amount: item.amount, content: item.content }} qrUrl={item.qrUrl} backTo={`${paths.bills}?payment=1`} />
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
    </Modal>
  );
}
