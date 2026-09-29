import { bankComplete, friendlyError, type BillKind, vnNowString } from '@hbac/contract';
import { Calculator, Clock, HandCoins, Landmark, Loader2, Search } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { paths } from '../../routes/paths';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useAppData, useBillTags, useCreateBill, useUploadBillAttachment } from '../../services/queries';
import { fold } from '../members/directory-filter';
import { Avatar } from '../../components/ui/Avatar';
import { formatVnd, shares, summary, toAmount, type SplitMode } from './bill-form';
import { prepareReceipt, ReceiptPicker } from './Receipts';
import { billFormProblem, type CreateBillForm } from './schema';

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
  const { data: tags } = useBillTags();
  const createBillMut = useCreateBill();
  const uploadMut = useUploadBillAttachment();

  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState(0);
  // Vietnam's today, not UTC's: before 07:00 the UTC date is still yesterday.
  const [date, setDate] = useState(() => vnNowString().slice(0, 10));
  const [payer, setPayer] = useState(member?.memberId ?? ''); // default payer = creator
  // In the order they were ticked: the server gives any remainder to the first ones.
  const [selected, setSelected] = useState<string[]>([]);
  const [mode, setMode] = useState<SplitMode>(1);
  const [custom, setCustom] = useState<Record<string, number>>({});
  const [sendEmail, setSendEmail] = useState(true);
  const [q, setQ] = useState('');
  // Who pays it back: the members on it (split), or the club fund (reimbursement, Plan R).
  const [kind, setKind] = useState<BillKind>('split');
  const [tag, setTag] = useState(''); // '' | 'event:12' | 'project:4'
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);

  /** Only current members who can sign in go on a new bill: alumni and locked accounts are hidden from picker and payer alike. */
  const people = useMemo(() => (appData?.members ?? []).filter((m) => m.active && m.status === 'active'), [appData]);
  // Everyone on the bill transfers to the payer, so creator and payer need a complete bank account.
  // Your own comes from the session, which Cài đặt updates the moment you save.
  const bankReady = bankComplete(member);
  const payers = useMemo(
    () => people.filter((m) => (m.memberId === member?.memberId ? bankReady : m.bankReady)),
    [people, member?.memberId, bankReady],
  );
  const payerMember = payers.find((m) => m.memberId === payer);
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
  const form: CreateBillForm = {
    kind,
    description: desc,
    totalAmount: String(amount || ''),
    date,
    paidByMemberId: payer,
    selectedMembers: kind === 'split' ? selected : [],
    splitType: mode,
    sendEmail: kind === 'split' && approver && sendEmail,
    customAmounts: Object.fromEntries(Object.entries(custom).map(([k, v]) => [k, String(v)])),
  };
  // The first thing still missing, in the order of the page.
  const missing = billFormProblem(form);
  const payerName = people.find((m) => m.memberId === payer)?.fullName ?? '';
  const line =
    kind === 'reimburse'
      ? amount > 0 && payerName
        ? { text: `Quỹ CLB hoàn ${formatVnd(amount)} đ cho ${payerName}`, off: false }
        : null
      : amount > 0 && selected.length > 0
        ? summary(amount, selected, mode, custom)
        : null;
  // A reimbursement always waits for someone else to approve it.
  const needsApproval = kind === 'reimburse' || !approver;

  const reset = () => {
    setDesc('');
    setAmount(0);
    setSelected([]);
    setCustom({});
    setQ('');
    setFiles([]);
    setTag('');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (missing) return toast.error(missing);
    try {
      const [tagKind, tagId] = tag.split(':');
      const res = await createBillMut.mutateAsync({
        ...form,
        // What the schema's coercion and trim used to hand over.
        totalAmount: Number(form.totalAmount),
        description: form.description.trim(),
        customAmounts: Object.fromEntries(Object.entries(form.customAmounts).map(([k, v]) => [k, Number(v)])),
        eventId: tagKind === 'event' ? Number(tagId) : null,
        projectId: tagKind === 'project' ? Number(tagId) : null,
      });
      // Receipts go up once the bill exists; one that fails leaves the bill, and it can be added from the bill later.
      if (files.length) {
        setUploading(true);
        try {
          for (const f of files) await uploadMut.mutateAsync({ billId: res.billId, data: await prepareReceipt(f) });
        } catch (err) {
          toast.error(`Bill đã tạo nhưng chưa tải được minh chứng: ${friendlyError(err)}. Mở bill để thêm lại.`);
        } finally {
          setUploading(false);
        }
      }
      toast.success(kind === 'reimburse' ? 'Đã gửi đề nghị hoàn ứng' : res?.status === 'PENDING_APPROVAL' ? 'Đã gửi bill, chờ duyệt' : 'Đã tạo bill');
      reset();
    } catch (err) {
      if (!handleAuthError(err)) toast.error(friendlyError(err));
    }
  };

  if (!bankReady) return <NeedsBank />;

  return (
    <form onSubmit={submit} className="mx-auto max-w-5xl space-y-4">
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
              <div className="relative">
              {payerMember && (
                <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2">
                  <Avatar name={payerMember.fullName} url={payerMember.avatarUrl} className="h-6 w-6 text-[11px]" />
                </span>
              )}
              <select id="bill-payer" value={payer} onChange={(e) => setPayer(e.target.value)} className={`${ui.field} pr-9 ${payerMember ? 'pl-11' : ''}`}>
                <option value="">Chọn người ứng tiền</option>
                {payers.map((m) => (
                  <option key={m.memberId} value={m.memberId}>
                    {m.fullName}
                  </option>
                ))}
              </select>
              </div>
            </div>
            <div>
              <label htmlFor="bill-date" className={ui.label}>Ngày</label>
              <input id="bill-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={ui.field} />
            </div>
          </div>
          {(tags?.length ?? 0) > 0 && (
            <div>
              <label htmlFor="bill-tag" className={ui.label}>Gắn với sự kiện hoặc dự án</label>
              <select id="bill-tag" value={tag} onChange={(e) => setTag(e.target.value)} className={`${ui.field} pr-9`}>
                <option value="">Không gắn</option>
                <optgroup label="Sự kiện">
                  {tags!.filter((t) => t.kind === 'event').map((t) => (
                    <option key={`e${t.id}`} value={`event:${t.id}`}>{t.name}</option>
                  ))}
                </optgroup>
                <optgroup label="Dự án">
                  {tags!.filter((t) => t.kind === 'project').map((t) => (
                    <option key={`p${t.id}`} value={`project:${t.id}`}>{t.name}</option>
                  ))}
                </optgroup>
              </select>
            </div>
          )}
          <div>
            <p className={ui.label}>Minh chứng (hoá đơn, ảnh, PDF)</p>
            <ReceiptPicker files={files} onChange={setFiles} />
          </div>
        </section>

        {/* 2. Who shares it, and how much each */}
        <section className={`${ui.card} space-y-3`}>
          <p className={ui.sectionTitle}>Ai trả lại</p>
          <div role="radiogroup" aria-label="Ai trả lại" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-navy-900">
            {([
              ['split', 'Các thành viên'],
              ['reimburse', 'Quỹ CLB hoàn ứng'],
            ] as const).map(([k, text]) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => setKind(k)}
                className={`min-h-10 rounded-lg px-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                  kind === k ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-brand-300' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {text}
              </button>
            ))}
          </div>

          {kind === 'reimburse' ? (
            <p className="flex items-start gap-2.5 rounded-xl bg-amber-50 px-3 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200" data-testid="reimburse-note">
              <HandCoins size={18} className="mt-px shrink-0" />
              <span>
                Người ứng tiền đã chi cho CLB. Sau khi được duyệt, Thủ quỹ chuyển khoản hoàn lại toàn bộ số tiền từ quỹ CLB. Không chia cho thành viên.
              </span>
            </p>
          ) : (
          <>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Cách chia</p>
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
                    <Avatar name={m.fullName} url={m.avatarUrl} tint="bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-200" />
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
          </>
          )}
        </section>
      </div>

      {/* The bar that shows what each person pays and holds the only button. Sticky, not fixed: the page's
          fade-in uses a transform, which made a fixed bar jump on open. On phones it is a flat bar on the
          bottom edge (the notch's safe area below it), cancelling the page padding (important: space-y-4
          zeroes the margin). From md it floats: a full card 24px above the edge, the same gap as the page
          padding, so it does not move when the page is scrolled to the end. Solid, not see-through: text
          sliding under a blurred bar read as smudge. */}
      <div className="sticky bottom-0 z-20 -mx-4 !-mb-4 md:bottom-6 md:mx-0 md:!mb-0">
        {/* Fades out what scrolls through the gap under the floating bar, so it does not peek out below it. */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 -bottom-6 top-1/2 -z-10 hidden bg-gradient-to-b from-slate-50/0 to-slate-50 to-50% dark:from-navy-950/0 dark:to-navy-950 md:block" />
        <div
          className="flex items-center gap-3 border-t border-slate-200 bg-white px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-6px_16px_-8px_rgba(15,23,42,0.12)] dark:border-navy-700 dark:bg-navy-800 md:gap-4 md:rounded-2xl md:border md:px-5 md:py-3 md:shadow-[0_12px_32px_-8px_rgba(15,23,42,0.28)] md:dark:border-navy-600 md:dark:shadow-[0_12px_32px_-8px_rgba(0,0,0,0.6)]"
          data-testid="bill-bar"
        >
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
              kind === 'split' && approver && (
                <label className="mt-1 flex w-fit cursor-pointer items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} /> Gửi email cho mọi người
                </label>
              )
            )}
          </div>
          <button type="submit" disabled={missing !== null || createBillMut.isPending || uploading} title={missing ?? undefined} className={`${ui.button.primary} shrink-0 px-5`}>
            {(createBillMut.isPending || uploading) && <Loader2 size={16} className="animate-spin" />}
            {needsApproval ? 'Gửi duyệt' : 'Tạo bill'}
          </button>
        </div>
      </div>
    </form>
  );
}

/** Creating a bill is locked until your own bank account is complete. */
function NeedsBank() {
  return (
    <div className="mx-auto max-w-md pt-6" data-testid="create-bill-locked">
      <section className={`${ui.card} space-y-4 text-center`}>
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400">
          <Landmark size={22} />
        </span>
        <div className="space-y-1">
          <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">Cần tài khoản ngân hàng để tạo bill</h2>
          <p className="text-sm text-slate-500 [text-wrap:balance] dark:text-slate-400">Mọi người chuyển tiền vào tài khoản của người ứng tiền qua mã QR.</p>
        </div>
        <Link to={paths.settings} className={`${ui.button.primary} w-full`}>
          Cập nhật tài khoản
        </Link>
      </section>
    </div>
  );
}
