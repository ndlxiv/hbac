import { friendlyError } from '@hbac/contract';
import { Calculator, Clock, Loader2, Search } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useAppData, useCreateBill } from '../../services/queries';
import { fold } from '../members/directory-filter';
import { initial } from '../tasks/task-board';
import { formatVnd, shares, summary, toAmount, type SplitMode } from './bill-form';
import { createBillSchema } from './schema';

/**
 * One page, in the order a bill is thought about (Plan Q): what was spent,
 * who shares it, then a bar pinned to the bottom that shows what each person
 * pays and holds the only button. The button says what is still missing
 * instead of letting a half-filled bill through.
 */
export function CreateBill() {
  const { member, can } = useAuth();
  // Bills from an approver open immediately; everyone else's queue for approval.
  const approver = can('bills.approve');
  const toast = useToast();
  const handleAuthError = useAuthGuard();

  const { data: appData } = useAppData();
  const createBillMut = useCreateBill();

  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0] ?? '');
  const [payer, setPayer] = useState(member?.memberId ?? ''); // default payer = creator
  // In the order they were ticked: the server gives any remainder to the first ones.
  const [selected, setSelected] = useState<string[]>([]);
  const [mode, setMode] = useState<SplitMode>(1);
  const [custom, setCustom] = useState<Record<string, number>>({});
  const [sendEmail, setSendEmail] = useState(true);
  const [q, setQ] = useState('');

  /** Only current members who can sign in go on a new bill: alumni and locked accounts are hidden from picker and payer alike. */
  const people = useMemo(() => (appData?.members ?? []).filter((m) => m.active && m.status === 'active'), [appData]);
  const shown = useMemo(() => {
    const needle = fold(q.trim());
    return needle ? people.filter((m) => fold(m.fullName).includes(needle)) : people;
  }, [people, q]);

  const allShown = shown.length > 0 && shown.every((m) => selected.includes(m.memberId));
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const toggleShown = () =>
    setSelected((s) =>
      allShown ? s.filter((id) => !shown.some((m) => m.memberId === id)) : [...s, ...shown.map((m) => m.memberId).filter((id) => !s.includes(id))],
    );

  const each = useMemo(() => shares(amount, selected, mode, custom), [amount, selected, mode, custom]);
  const form = {
    description: desc,
    totalAmount: String(amount || ''),
    date,
    paidByMemberId: payer,
    selectedMembers: selected,
    splitType: mode,
    sendEmail: approver && sendEmail,
    customAmounts: Object.fromEntries(Object.entries(custom).map(([k, v]) => [k, String(v)])),
  };
  const check = createBillSchema.safeParse(form);
  // The first thing still missing, in the order of the page.
  const missing = check.success ? null : (check.error.issues[0]?.message ?? 'Chưa đủ thông tin');
  const line = amount > 0 && selected.length > 0 ? summary(amount, selected, mode, custom) : null;

  const reset = () => {
    setDesc('');
    setAmount(0);
    setSelected([]);
    setCustom({});
    setQ('');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!check.success) return toast.error(missing ?? 'Chưa đủ thông tin');
    try {
      const res = await createBillMut.mutateAsync({
        ...check.data,
        customAmounts: Object.fromEntries(Object.entries(check.data.customAmounts).map(([k, v]) => [k, Number(v)])),
      });
      toast.success(res?.status === 'PENDING_APPROVAL' ? 'Đã gửi bill, chờ duyệt' : 'Đã tạo bill');
      reset();
    } catch (err) {
      if (!handleAuthError(err)) toast.error(friendlyError(err));
    }
  };

  return (
    // Room at the bottom for the pinned bar (above the phone's bottom menu and its "+").
    <form onSubmit={submit} className="mx-auto max-w-5xl space-y-4 pb-24 md:pb-0">
      <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
        <Calculator size={20} className="text-brand-600 dark:text-brand-400" /> Tạo bill
      </h2>

      {!approver && (
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-xs text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
          <Clock size={15} className="mt-px shrink-0" />
          Bill của bạn sẽ chờ duyệt, được duyệt thì mới chia tiền và báo cho mọi người.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        {/* 1. What was spent */}
        <section className={`${ui.card} space-y-4`}>
          <p className={ui.sectionTitle}>Khoản chi</p>
          <div>
            <label htmlFor="bill-amount" className={ui.label}>Số tiền</label>
            <div className="relative">
              <input
                id="bill-amount"
                inputMode="numeric"
                autoComplete="off"
                value={formatVnd(amount)}
                onChange={(e) => setAmount(toAmount(e.target.value))}
                placeholder="0"
                className={`${ui.field} pr-10 !text-2xl font-bold tabular-nums text-brand-700 dark:text-brand-300`}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-lg font-bold text-slate-400">đ</span>
            </div>
          </div>
          <div>
            <label htmlFor="bill-desc" className={ui.label}>Nội dung chi</label>
            <input id="bill-desc" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={200} placeholder="Tiền sân, ăn uống…" className={ui.field} />
          </div>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
            <div>
              <label htmlFor="bill-payer" className={ui.label}>Người ứng tiền</label>
              <select id="bill-payer" value={payer} onChange={(e) => setPayer(e.target.value)} className={`${ui.field} pr-9`}>
                <option value="">Chọn người ứng tiền</option>
                {people.map((m) => (
                  <option key={m.memberId} value={m.memberId}>
                    {m.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="bill-date" className={ui.label}>Ngày</label>
              <input id="bill-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={ui.field} />
            </div>
          </div>
        </section>

        {/* 2. Who shares it, and how much each */}
        <section className={`${ui.card} space-y-3`}>
          <div className="flex items-center justify-between gap-3">
            <p className={ui.sectionTitle}>Chia cho ai</p>
            <div role="radiogroup" aria-label="Cách chia" className="flex rounded-lg bg-slate-100 p-0.5 dark:bg-navy-900">
              {([
                [1, 'Chia đều'],
                [2, 'Tuỳ chỉnh'],
              ] as const).map(([k, text]) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={mode === k}
                  onClick={() => setMode(k)}
                  className={`min-h-8 rounded-md px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                    mode === k ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-brand-300' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {text}
                </button>
              ))}
            </div>
          </div>

          <label className="relative block">
            <span className="sr-only">Tìm thành viên</span>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm thành viên" className={`${ui.field} pl-9`} />
          </label>

          <div className="flex items-center justify-between px-1 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Đã chọn <strong className="tabular-nums text-slate-700 dark:text-slate-200">{selected.length}</strong>/{people.length}
            </span>
            <button type="button" onClick={toggleShown} disabled={shown.length === 0} className="-my-2 py-2 font-bold text-brand-600 hover:underline disabled:opacity-40 dark:text-brand-400">
              {allShown ? 'Bỏ chọn' : q.trim() ? 'Chọn tất cả kết quả' : 'Chọn tất cả'}
            </button>
          </div>

          <ul className="space-y-1" data-testid="bill-members">
            {shown.map((m) => {
              const on = selected.includes(m.memberId);
              const share = each.get(m.memberId) ?? 0;
              return (
                <li key={m.memberId}>
                  <label
                    className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-1.5 transition-colors ${
                      on ? 'bg-brand-50 dark:bg-brand-500/10' : 'hover:bg-slate-50 dark:hover:bg-navy-700/60'
                    }`}
                  >
                    <input type="checkbox" checked={on} onChange={() => toggle(m.memberId)} />
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-bold text-slate-600 dark:bg-navy-700 dark:text-slate-200">
                      {initial(m.fullName)}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-700 dark:text-slate-200">{m.fullName}</span>
                    {on && mode === 1 && amount > 0 && (
                      <span className="shrink-0 text-sm font-bold tabular-nums text-brand-700 dark:text-brand-300">{formatVnd(share)} đ</span>
                    )}
                    {on && mode === 2 && (
                      <span className="relative shrink-0" onClick={(e) => e.preventDefault()}>
                        <input
                          inputMode="numeric"
                          aria-label={`Số tiền của ${m.fullName}`}
                          value={formatVnd(custom[m.memberId] ?? 0)}
                          onChange={(e) => setCustom((c) => ({ ...c, [m.memberId]: toAmount(e.target.value) }))}
                          placeholder="0"
                          className={`${ui.fieldBox} h-9 w-32 py-1.5 pr-7 text-right font-bold tabular-nums`}
                        />
                        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">đ</span>
                      </span>
                    )}
                  </label>
                </li>
              );
            })}
            {shown.length === 0 && <li className="py-6 text-center text-sm text-slate-400">Không tìm thấy</li>}
          </ul>
        </section>
      </div>

      {/* The bar: fixed above the phone's bottom menu (clear of its raised "+"), pinned in the page from md. */}
      <div className="fixed inset-x-0 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-20 px-4 md:sticky md:inset-x-auto md:bottom-4 md:px-0">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white/95 p-3 shadow-xl backdrop-blur dark:border-navy-700 dark:bg-navy-800/95" data-testid="bill-bar">
          <div className="min-w-0 flex-1">
            {line ? (
              <p className={`truncate text-sm font-bold ${line.off ? 'text-rose-600 dark:text-rose-400' : 'text-slate-800 dark:text-slate-100'}`}>{line.text}</p>
            ) : (
              <p className="truncate text-sm text-slate-400">{missing}</p>
            )}
            {/* Second line: what still blocks the button, else the email choice. */}
            {line && missing ? (
              <p className="mt-1 truncate text-xs font-semibold text-amber-600 dark:text-amber-400">{missing}</p>
            ) : (
              approver && (
                <label className="mt-1 flex w-fit cursor-pointer items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} /> Gửi email cho mọi người
                </label>
              )
            )}
          </div>
          <button type="submit" disabled={!check.success || createBillMut.isPending} title={missing ?? undefined} className={`${ui.button.primary} shrink-0 px-5`}>
            {createBillMut.isPending && <Loader2 size={16} className="animate-spin" />}
            {approver ? 'Tạo bill' : 'Gửi duyệt'}
          </button>
        </div>
      </div>
    </form>
  );
}
