import { bankComplete, friendlyError, type BillKind, type Member, vnNowString } from '@hbac/contract';
import { ChevronDown, Clock, HandCoins, Landmark, Paperclip, Search } from 'lucide-react';
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { paths } from '../../routes/paths';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useFitHeight } from '../../hooks/use-fit-height';
import { useAppData, useBillTags, useCreateBill, useUploadBillAttachment } from '../../services/queries';
import { Avatar } from '../../components/ui/Avatar';
import { formatVnd, pickerLists, shares, summary, toAmount, type SplitMode } from './bill-form';
import { BillReview } from './BillReview';
import { prepareReceipt, ReceiptPicker } from './Receipts';
import { billFormProblem, type CreateBillForm } from './schema';

const MIN_FIT = 520;
const finePointer = () => typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches;

const PickedRow = memo(function PickedRow({
  m,
  share,
  custom,
  amount,
  onToggle,
  onAmount,
  inputRef,
}: {
  m: Member;
  share: number;
  custom: boolean;
  amount: number;
  onToggle: (id: string) => void;
  onAmount: (id: string, value: number) => void;
  inputRef: (id: string, el: HTMLInputElement | null) => void;
}) {
  return (
    <li>
      <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl bg-brand-50 px-3 py-1.5 dark:bg-brand-500/10">
        <input type="checkbox" checked onChange={() => onToggle(m.memberId)} aria-label={`Bỏ chọn ${m.fullName}`} />
        <Avatar name={m.fullName} url={m.avatarUrl} tint="bg-brand-200 text-brand-800 dark:bg-brand-500/30 dark:text-brand-100" />
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{m.fullName}</span>
        {custom ? (
          <span className="relative shrink-0" onClick={(e) => e.preventDefault()}>
            <input
              ref={(el) => inputRef(m.memberId, el)}
              inputMode="numeric"
              enterKeyHint="next"
              aria-label={`Số tiền của ${m.fullName}`}
              value={formatVnd(amount)}
              onChange={(e) => onAmount(m.memberId, toAmount(e.target.value))}
              placeholder="0"
              className={`${ui.fieldBox} h-9 w-28 py-1.5 pr-7 text-right font-bold tabular-nums sm:w-36`}
            />
            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">đ</span>
          </span>
        ) : (
          share > 0 && <span className="shrink-0 text-sm font-bold tabular-nums text-brand-700 dark:text-brand-300">{formatVnd(share)} đ</span>
        )}
      </label>
    </li>
  );
});

const MemberRow = memo(function MemberRow({ m, onToggle }: { m: Member; onToggle: (id: string) => void }) {
  return (
    <li>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-1 transition-colors hover:bg-slate-50 dark:hover:bg-navy-700/60">
        <input type="checkbox" checked={false} onChange={() => onToggle(m.memberId)} aria-label={`Chọn ${m.fullName}`} />
        <Avatar name={m.fullName} url={m.avatarUrl} tint="bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-200" />
        <span className="min-w-0 flex-1 truncate text-sm text-slate-700 dark:text-slate-200">{m.fullName}</span>
      </label>
    </li>
  );
});

/**
 * One screen (Plan AI): what was spent on the left, who pays it back on the
 * right, the bar with the only button below. The page itself does not scroll;
 * the member list does. Those ticked sit above everyone else, each with their
 * share, and the button opens a read-back of the whole bill before anything
 * is created.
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
  const [formRef, fitHeight] = useFitHeight<HTMLFormElement>(MIN_FIT);
  const fit = fitHeight !== null;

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
  const query = useDeferredValue(q);
  // Who pays it back: the members on it (split), or the club fund (reimbursement, Plan R).
  const [kind, setKind] = useState<BillKind>('split');
  const [tag, setTag] = useState(''); // '' | 'event:12' | 'project:4'
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [reviewing, setReviewing] = useState(false);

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
  const { picked, rest } = useMemo(() => pickerLists(people, selected, query), [people, selected, query]);

  const pickedBox = useRef<HTMLUListElement>(null);
  const amountInputs = useRef(new Map<string, HTMLInputElement>());
  const focusNext = useRef<string | null>(null);
  const lastCount = useRef(0);

  const toggle = useCallback((id: string) => {
    setSelected((s) => {
      if (s.includes(id)) return s.filter((x) => x !== id);
      focusNext.current = id;
      return [...s, id];
    });
  }, []);
  const setShare = useCallback((id: string, value: number) => setCustom((c) => ({ ...c, [id]: value })), []);
  const inputRef = useCallback((id: string, el: HTMLInputElement | null) => {
    if (el) amountInputs.current.set(id, el);
    else amountInputs.current.delete(id);
  }, []);

  // Someone just ticked shows at the end of the picked list, scrolled into view; with a custom
  // split and a mouse, the cursor goes to their amount (a phone keyboard would cover the list).
  useEffect(() => {
    const grew = selected.length > lastCount.current;
    lastCount.current = selected.length;
    const id = focusNext.current;
    focusNext.current = null;
    if (!grew) return;
    const box = pickedBox.current;
    if (box) box.scrollTop = box.scrollHeight;
    if (id && mode === 2 && finePointer()) amountInputs.current.get(id)?.focus();
  }, [selected, mode]);

  const allRestPicked = rest.length === 0;
  const pickAllShown = () => setSelected((s) => [...s, ...rest.map((m) => m.memberId)]);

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
  const tagLabel = useMemo(() => {
    const [k, id] = tag.split(':');
    const t = tags?.find((x) => x.kind === k && String(x.id) === id);
    return t ? `${t.kind === 'event' ? 'Sự kiện' : 'Dự án'} · ${t.name}` : null;
  }, [tag, tags]);
  const moreText = [tagLabel ? '1 sự kiện/dự án' : '', files.length ? `${files.length} minh chứng` : ''].filter(Boolean).join(' · ');

  const reset = () => {
    setDesc('');
    setAmount(0);
    setSelected([]);
    setCustom({});
    setQ('');
    setFiles([]);
    setTag('');
    setMoreOpen(false);
  };

  const review = (e: FormEvent) => {
    e.preventDefault();
    if (missing) return toast.error(missing);
    setReviewing(true);
  };
  const closeReview = useCallback(() => setReviewing(false), []);

  const create = async () => {
    if (missing) return;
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
      setReviewing(false);
      reset();
    } catch (err) {
      if (!handleAuthError(err)) toast.error(friendlyError(err));
    }
  };

  if (!bankReady) return <NeedsBank />;

  const busy = createBillMut.isPending || uploading;
  const seg = (on: boolean) =>
    `rounded-lg px-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
      on ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-brand-300' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
    }`;

  return (
    <form
      ref={formRef}
      onSubmit={review}
      style={fitHeight ? { height: fitHeight } : undefined}
      className={`${ui.page.manage} flex flex-col gap-3 md:gap-4`}
      data-testid="create-bill"
    >
      <div className={`grid gap-3 md:gap-4 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] ${fit ? 'min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)] lg:grid-rows-1' : ''}`}>
        {/* 1. What was spent */}
        <div className={`flex flex-col ${fit ? 'max-h-[60dvh] min-h-0 overflow-y-auto lg:max-h-none' : ''}`}>
          <section aria-label="Khoản chi" className={`${ui.card} space-y-3 !p-3 sm:!p-4 lg:!p-5`}>
            <div>
              <label htmlFor="bill-amount" className={`${ui.label} sr-only lg:not-sr-only lg:mb-1 lg:block`}>Số tiền</label>
              <div className="relative">
                <input
                  id="bill-amount"
                  inputMode="numeric"
                  autoComplete="off"
                  value={formatVnd(amount)}
                  onChange={(e) => setAmount(toAmount(e.target.value))}
                  placeholder="Số tiền"
                  className={`${ui.field} pr-10 !text-2xl placeholder:text-base placeholder:font-semibold font-bold tabular-nums text-brand-700 dark:text-brand-300`}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-lg font-bold text-slate-400">đ</span>
              </div>
            </div>
            <div>
              <label htmlFor="bill-desc" className={`${ui.label} sr-only lg:not-sr-only lg:mb-1 lg:block`}>Nội dung chi</label>
              <input id="bill-desc" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={200} placeholder="Nội dung chi: tiền sân, ăn uống…" className={ui.field} />
            </div>
            {/* The payer gets a row of its own where the card is narrow (a phone, the
                24rem column from lg), so a full name is never cut (02/10/2026). */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_10rem] lg:grid-cols-1 lg:gap-3">
              <div>
                <label htmlFor="bill-payer" className={`${ui.label} sr-only lg:not-sr-only lg:mb-1 lg:block`}>Người ứng tiền</label>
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
                <label htmlFor="bill-date" className={`${ui.label} sr-only lg:not-sr-only lg:mb-1 lg:block`}>Ngày</label>
                <input id="bill-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={ui.field} />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              aria-controls="bill-more"
              className="-mx-1 -mb-1 flex min-h-10 w-[calc(100%+0.5rem)] items-center gap-2.5 rounded-xl border-t border-slate-100 px-1 pt-2 text-left text-sm font-semibold text-slate-700 dark:border-navy-700 dark:text-slate-200 lg:hidden"
            >
              <Paperclip size={16} className="shrink-0 text-slate-400" />
              <span className="flex-1">Thêm chi tiết</span>
              <span className="truncate text-xs font-semibold text-brand-600 dark:text-brand-400">{moreText || 'Sự kiện, minh chứng'}</span>
              <ChevronDown size={16} className={`shrink-0 text-slate-400 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
            </button>

            <div id="bill-more" className={`space-y-3 ${moreOpen ? '' : 'hidden lg:block'}`}>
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
            </div>
          </section>
        </div>

        {/* 2. Who pays it back, and how much each */}
        <section className={`${ui.card} flex flex-col gap-3 !p-3 sm:!p-4 lg:!p-5 ${fit ? 'min-h-0' : ''}`}>
          <div role="radiogroup" aria-label="Loại bill" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-navy-900">
            {([
              ['split', 'Các thành viên'],
              ['reimburse', 'Quỹ CLB hoàn ứng'],
            ] as const).map(([k, text]) => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={`min-h-9 ${seg(kind === k)}`}>
                {text}
              </button>
            ))}
          </div>

          {kind === 'reimburse' ? (
            <p className="flex items-start gap-2.5 rounded-xl bg-amber-50 px-3 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200" data-testid="reimburse-note">
              <HandCoins size={18} className="mt-px shrink-0" />
              <span>Người ứng tiền đã chi cho CLB. Sau khi được duyệt, Thủ quỹ chuyển khoản hoàn lại toàn bộ số tiền từ quỹ CLB. Không chia cho thành viên.</span>
            </p>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <label className="relative block min-w-0 flex-1">
                  <span className="sr-only">Tìm thành viên</span>
                  <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
                    placeholder="Tìm thành viên"
                    className={`${ui.field} pl-9`}
                  />
                </label>
                <div role="radiogroup" aria-label="Cách chia" className="flex shrink-0 rounded-lg bg-slate-100 p-0.5 dark:bg-navy-900">
                  {([
                    [1, 'Chia đều'],
                    [2, 'Tuỳ chỉnh'],
                  ] as const).map(([k, text]) => (
                    <button key={k} type="button" role="radio" aria-checked={mode === k} onClick={() => setMode(k)} className={`min-h-9 !px-2.5 text-xs sm:!px-3 ${seg(mode === k)}`}>
                      {text}
                    </button>
                  ))}
                </div>
              </div>

              <div className={`flex flex-col gap-1 ${fit ? `shrink ${picked.length > 1 ? 'min-h-[8.5rem]' : 'min-h-0'}` : ''}`}>
                <div className="flex items-center justify-between px-1 text-xs">
                  <span className="font-bold text-brand-700 dark:text-brand-300">
                    Đã chọn · <span className="tabular-nums">{picked.length}</span>
                  </span>
                  {picked.length > 0 && (
                    <button type="button" onClick={() => setSelected([])} className="-my-2 py-2 font-bold text-slate-500 hover:underline dark:text-slate-400">
                      Bỏ chọn tất cả
                    </button>
                  )}
                </div>
                {picked.length === 0 ? (
                  <p className="rounded-xl border-[1.5px] border-dashed border-slate-200 px-3 py-3 text-center text-xs text-slate-400 dark:border-navy-600">
                    Tích người ở danh sách dưới để thêm vào bill
                  </p>
                ) : (
                  <ul ref={pickedBox} className={`space-y-1 ${fit ? 'min-h-0 overflow-y-auto overscroll-contain' : 'max-h-[26rem] overflow-y-auto'}`} data-testid="bill-picked">
                    {picked.map((m) => (
                      <PickedRow
                        key={m.memberId}
                        m={m}
                        share={each.get(m.memberId) ?? 0}
                        custom={mode === 2}
                        amount={custom[m.memberId] ?? 0}
                        onToggle={toggle}
                        onAmount={setShare}
                        inputRef={inputRef}
                      />
                    ))}
                  </ul>
                )}
              </div>

              <div className={`flex flex-col gap-1 border-t border-slate-100 pt-2 dark:border-navy-700 ${fit ? 'min-h-32 flex-[1_1_0] lg:min-h-36' : ''}`}>
                <div className="flex items-center justify-between px-1 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-bold">
                    Thành viên · <span className="tabular-nums">{rest.length}</span>
                  </span>
                  <button type="button" onClick={pickAllShown} disabled={allRestPicked} className="-my-2 py-2 font-bold text-brand-600 hover:underline disabled:opacity-40 dark:text-brand-400">
                    {q.trim() ? 'Chọn tất cả kết quả' : 'Chọn tất cả'}
                  </button>
                </div>
                <ul className={`space-y-0.5 ${fit ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain' : 'max-h-[26rem] overflow-y-auto'}`} data-testid="bill-members">
                  {rest.map((m) => (
                    <MemberRow key={m.memberId} m={m} onToggle={toggle} />
                  ))}
                  {rest.length === 0 && (
                    <li className="py-6 text-center text-sm text-slate-400">{q.trim() ? 'Không tìm thấy thành viên' : 'Đã chọn tất cả'}</li>
                  )}
                </ul>
              </div>
            </>
          )}
        </section>
      </div>

      {/* The bar with the only button: flat on the bottom edge of a phone, a floating card from md. */}
      <div
        className={`${fit ? '' : 'sticky bottom-0 z-20'} -mx-4 -mb-4 flex shrink-0 items-center gap-3 border-t border-slate-200 bg-white px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-6px_16px_-8px_rgba(15,23,42,0.12)] dark:border-navy-700 dark:bg-navy-800 md:mx-0 md:mb-0 md:gap-4 md:rounded-2xl md:border md:px-5 md:py-3 md:shadow-[0_12px_32px_-8px_rgba(15,23,42,0.22)] md:dark:border-navy-600 md:dark:shadow-[0_12px_32px_-8px_rgba(0,0,0,0.6)]`}
        data-testid="bill-bar"
      >
        <div className="min-w-0 flex-1">
          {line ? (
            <p className={`truncate text-sm font-bold ${line.off ? 'text-rose-600 dark:text-rose-400' : 'text-slate-800 dark:text-slate-100'}`}>{line.text}</p>
          ) : (
            <p className="truncate text-sm text-slate-400">{missing}</p>
          )}
          {line && missing ? (
            <p className="mt-1 truncate text-xs font-semibold text-amber-600 dark:text-amber-400">{missing}</p>
          ) : kind === 'split' && approver ? (
            <label className="mt-1 flex w-fit cursor-pointer items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} /> Gửi email thông báo
            </label>
          ) : (
            needsApproval && (
              <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-slate-500 dark:text-slate-400">
                <Clock size={13} className="shrink-0" /> Chờ duyệt trước khi có hiệu lực
              </p>
            )
          )}
        </div>
        <button type="submit" disabled={missing !== null || busy} title={missing ?? undefined} className={`${ui.button.primary} shrink-0 px-5`}>
          {needsApproval ? 'Gửi duyệt' : 'Tạo bill'}
        </button>
      </div>

      {reviewing && (
        <BillReview
          kind={kind}
          amount={amount}
          description={desc.trim()}
          date={date}
          payer={payerMember ? { fullName: payerMember.fullName, avatarUrl: payerMember.avatarUrl } : null}
          tagLabel={tagLabel}
          files={files}
          custom={mode === 2}
          people={picked.map((m) => ({ memberId: m.memberId, fullName: m.fullName, avatarUrl: m.avatarUrl, share: each.get(m.memberId) ?? 0 }))}
          sendEmail={form.sendEmail}
          needsApproval={needsApproval}
          busy={busy}
          onCancel={closeReview}
          onConfirm={() => void create()}
        />
      )}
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
