import { bankComplete, friendlyError, type BillKind, type Member, vnNowString } from '@hbac/contract';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Clock, HandCoins, Landmark, Loader2, Paperclip, Plus, ReceiptText, Search, Users } from 'lucide-react';
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { paths } from '../../routes/paths';
import * as ui from '../../components/ui/styles';
import { PageHeader } from '../../components/ui/PageHeader';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useMediaQuery } from '../../hooks/use-media-query';
import { useAppData, useBillAction, useBillTags, useCreateBill, useUploadBillAttachment } from '../../services/queries';
import { Avatar } from '../../components/ui/Avatar';
import { fillRemainder, formatVnd, pickerLists, shares, summary, teamPicks, toAmount, toggleTeam, type SplitMode } from './bill-form';
import { clearDraft, hasContent, readDraft, sessionStore, writeDraft } from './bill-draft';
import { nextStep, reachableStep, stepProblem, stepsFor, type BillStep } from './bill-steps';
import { BillReview, BillReviewBody } from './BillReview';
import { PayerPicker } from './PayerPicker';
import { prepareReceipt, ReceiptPicker } from './Receipts';
import { billFormProblem, type CreateBillForm } from './schema';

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
            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 dark:text-slate-400">đ</span>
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

const STEP_TITLE: Record<BillStep, string> = { 1: 'Khoản chi', 2: 'Chia cho ai', 3: 'Xem lại' };

const KINDS: ReadonlyArray<{ key: BillKind; title: string; text: string; icon: typeof Users }> = [
  { key: 'split', title: 'Chia cho thành viên', text: 'Mọi người trên bill chuyển khoản cho người ứng', icon: Users },
  { key: 'reimburse', title: 'Quỹ CLB hoàn ứng', text: 'Bạn chi cho CLB, quỹ hoàn lại sau khi duyệt', icon: HandCoins },
];

/** The main area scrolls, not the window (AppLayout): a new step starts at its top. */
const toTop = () => document.querySelector('main')?.scrollTo({ top: 0 });

/**
 * Tạo bill (Plan AX, 02/10/2026). The kind first, since it changes the whole form.
 * On a computer one screen: what was spent, who shares it, and a summary with the
 * button (on the right from xl, a bar below under it); the button opens a read-back
 * before anything is created. On a phone or a tablet a step at a time, the step in
 * the address so the phone's Back goes back a step: what was spent, who shares it
 * (a reimbursement skips it), then the read-back itself. The bill being written is
 * kept for the tab's life (bill-draft.ts).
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
  const billAction = useBillAction();
  const uploadMut = useUploadBillAttachment();
  const wide = useMediaQuery('(min-width: 1024px)');
  const [params, setParams] = useSearchParams();

  const me = member?.memberId ?? '';
  // The bill left half-written in this tab, if any (read once).
  const [initial] = useState(() => (me ? readDraft(sessionStore(), me) : null));
  const [restored, setRestored] = useState(() => Boolean(initial && hasContent(initial)));

  const [desc, setDesc] = useState(initial?.desc ?? '');
  const [amount, setAmount] = useState(initial?.amount ?? 0);
  // Vietnam's today, not UTC's: before 07:00 the UTC date is still yesterday.
  const today = () => vnNowString().slice(0, 10);
  const [date, setDate] = useState(() => initial?.date ?? today());
  const [payer, setPayer] = useState(initial?.payer || me); // default payer = creator
  // In the order they were ticked: the server gives any remainder to the first ones.
  const [selected, setSelected] = useState<string[]>(initial?.selected ?? []);
  const [mode, setMode] = useState<SplitMode>(initial?.mode ?? 1);
  const [custom, setCustom] = useState<Record<string, number>>(initial?.custom ?? {});
  const [sendEmail, setSendEmail] = useState(initial?.sendEmail ?? true);
  const [q, setQ] = useState('');
  const query = useDeferredValue(q);
  // Who pays it back: the members on it (split), or the club fund (reimbursement, Plan R).
  const [kind, setKind] = useState<BillKind>(initial?.kind ?? 'split');
  const [tag, setTag] = useState(initial?.tag ?? ''); // '' | 'event:12' | 'project:4'
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [moreOpen, setMoreOpen] = useState(() => Boolean(initial?.tag));
  const [reviewing, setReviewing] = useState(false);

  /** Only current members who can sign in go on a new bill: alumni and locked accounts are hidden from picker and payer alike. */
  const people = useMemo(() => (appData?.members ?? []).filter((m) => m.active && m.status === 'active'), [appData]);
  // Everyone on the bill transfers to the payer, so creator and payer need a complete bank account.
  // Your own comes from the session, which Cài đặt updates the moment you save.
  const bankReady = bankComplete(member);
  const canPay = useCallback((m: Member) => (m.memberId === me ? bankReady : Boolean(m.bankReady)), [me, bankReady]);
  const payerMember = people.find((m) => m.memberId === payer && canPay(m));
  const { picked, rest } = useMemo(() => pickerLists(people, selected, query), [people, selected, query]);
  const teams = useMemo(() => teamPicks(people, appData?.teams ?? [], selected), [people, appData?.teams, selected]);

  // A restored draft may name someone who has since left or lost their bank account.
  useEffect(() => {
    if (!people.length) return;
    const ids = new Set(people.map((m) => m.memberId));
    setSelected((s) => (s.every((id) => ids.has(id)) ? s : s.filter((id) => ids.has(id))));
    if (payer && !people.some((m) => m.memberId === payer && canPay(m))) setPayer(canPay(people.find((m) => m.memberId === me) ?? ({} as Member)) ? me : '');
  }, [people]);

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
    if (box && box.scrollHeight > box.clientHeight) box.scrollTop = box.scrollHeight;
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
    paidByMemberId: payerMember ? payer : '',
    selectedMembers: kind === 'split' ? selected : [],
    splitType: mode,
    sendEmail: kind === 'split' && approver && sendEmail,
    customAmounts: Object.fromEntries(Object.entries(custom).map(([k, v]) => [k, String(v)])),
  };
  // The first thing still missing, in the order of the page.
  const missing = billFormProblem(form);
  const payerName = payerMember?.fullName ?? '';
  const line =
    kind === 'reimburse'
      ? amount > 0 && payerName
        ? { text: `Quỹ CLB hoàn ${formatVnd(amount)} đ cho ${payerName}`, off: false }
        : null
      : amount > 0 && selected.length > 0
        ? summary(amount, selected, mode, custom)
        : null;
  const allocated = selected.reduce((s, id) => s + (custom[id] ?? 0), 0);
  const canFill = mode === 2 && amount > allocated && selected.some((id) => !((custom[id] ?? 0) > 0));
  // A reimbursement always waits for someone else to approve it.
  const needsApproval = kind === 'reimburse' || !approver;
  const tagLabel = useMemo(() => {
    const [k, id] = tag.split(':');
    const t = tags?.find((x) => x.kind === k && String(x.id) === id);
    return t ? `${t.kind === 'event' ? 'Sự kiện' : 'Dự án'} · ${t.name}` : null;
  }, [tag, tags]);
  const moreText = [tagLabel ? '1 sự kiện/dự án' : '', files.length ? `${files.length} minh chứng` : ''].filter(Boolean).join(' · ');

  // Kept as it is written, for the tab's life; nothing once the bill is created.
  useEffect(() => {
    if (me) writeDraft(sessionStore(), me, { kind, desc, amount, date, payer, selected, mode, custom, tag, sendEmail });
  }, [me, kind, desc, amount, date, payer, selected, mode, custom, tag, sendEmail]);

  // --- Steps (below lg) ---------------------------------------------------
  const steps = stepsFor(kind);
  const asked = Number(params.get('step')) || 1;
  // Until the members are read, the payer cannot be checked: hold the asked step.
  const loaded = people.length > 0;
  // Before the members arrive, a bill without an amount or a description cannot be past step 1
  // whatever the address says: open there at once rather than on step 2 and then move (CLS 0.11).
  const surelyFirst = !form.totalAmount.trim() || !form.description.trim();
  const step: BillStep = wide ? 1 : loaded ? reachableStep(asked, form) : surelyFirst ? 1 : (stepsFor(kind).includes(asked as BillStep) ? (asked as BillStep) : 1);
  const pushed = useRef(0);
  // The address never shows a step that cannot open yet (a reload, a link, the kind changed).
  useEffect(() => {
    if (wide || !loaded || asked === step) return;
    // Said, not done silently: the page asked for opened on an earlier step (UX audit, 17/10/2026).
    if (asked > step) toast.info(`Bước ${step} chưa xong: ${stepProblem(step, form) ?? 'kiểm tra lại thông tin'}`);
    const next = new URLSearchParams(params);
    if (step === 1) next.delete('step');
    else next.set('step', String(step));
    setParams(next, { replace: true });
  }, [wide, loaded, asked, step]);
  const goTo = (s: BillStep) => {
    const next = new URLSearchParams(params);
    if (s === 1) next.delete('step');
    else next.set('step', String(s));
    if (s > step) pushed.current += 1;
    setParams(next, { replace: s < step });
    toTop();
  };
  const goNext = () => {
    const problem = stepProblem(step, form);
    if (problem) return toast.error(problem);
    const n = nextStep(step, kind);
    if (n) goTo(n);
  };
  const goBack = () => {
    const at = steps.indexOf(step);
    if (at <= 0) return;
    // Back through the history this page added, so the phone's Back button agrees.
    if (pushed.current > 0) {
      pushed.current -= 1;
      window.history.back();
      toTop();
    } else goTo(steps[at - 1]!);
  };

  const reset = () => {
    setDesc('');
    setAmount(0);
    setSelected([]);
    setCustom({});
    setQ('');
    setFiles([]);
    setTag('');
    setMode(1);
    setKind('split');
    setDate(today());
    setPayer(me);
    setMoreOpen(false);
    setRestored(false);
    if (me) clearDraft(sessionStore(), me);
  };

  const review = (e: FormEvent) => {
    e.preventDefault();
    if (!wide) return step === 3 ? void create() : goNext();
    if (missing) return toast.error(missing);
    setReviewing(true);
  };
  const closeReview = useCallback(() => setReviewing(false), []);

  const create = async () => {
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
      setReviewing(false);
      reset();
      pushed.current = 0;
      // The email notice goes after the bill is made (17/10/2026): the screen is free at once,
      // a note in the corner says the mail is on its way, and how it went replaces it.
      if (res.mailToSend) {
        const billId = res.billId;
        const note = toast.loading(`Đang gửi mail thông báo Bill #${billId}…`);
        billAction.mutateAsync({ billId, action: 'NOTIFY_NEW' }).then(
          (r) => {
            toast.dismiss(note);
            if (r.success) toast.success(r.message);
            else toast.error(r.message);
          },
          (e) => {
            toast.dismiss(note);
            toast.error(`Chưa gửi được mail thông báo Bill #${billId}: ${friendlyError(e)}. Người duyệt có thể gửi lại từ bill.`);
          },
        );
      }
      if (!wide) {
        setParams({}, { replace: true });
        toTop();
      }
    } catch (err) {
      if (!handleAuthError(err)) toast.error(friendlyError(err));
    }
  };

  if (!bankReady) return <NeedsBank />;

  const busy = createBillMut.isPending || uploading;
  const seg = (on: boolean) =>
    `rounded-lg px-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
      on ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-brand-300' : 'text-slate-600 hover:text-slate-800 dark:text-slate-300 dark:hover:text-slate-100'
    }`;
  const show = (s: BillStep) => wide || step === s;
  const reviewProps = {
    kind,
    amount,
    description: desc.trim(),
    date,
    payer: payerMember ? { fullName: payerMember.fullName, avatarUrl: payerMember.avatarUrl } : null,
    tagLabel,
    files,
    custom: mode === 2,
    people: picked.map((m) => ({ memberId: m.memberId, fullName: m.fullName, avatarUrl: m.avatarUrl, share: each.get(m.memberId) ?? 0 })),
    sendEmail: form.sendEmail,
    needsApproval,
  };
  const emailBox = kind === 'split' && approver && (
    <label className="flex w-fit cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
      <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} /> Gửi email thông báo
    </label>
  );
  const submitText = needsApproval ? 'Gửi duyệt' : 'Tạo bill';

  return (
    <form onSubmit={review} className={`${ui.page.manage} flex flex-col gap-4 ${wide ? '' : 'pb-28 md:pb-0'}`} data-testid="create-bill">
      <PageHeader
        icon={ReceiptText}
        title="Tạo bill"
        description={wide ? 'Ghi một khoản chi: chia cho các thành viên, hoặc để quỹ CLB hoàn lại cho người ứng.' : undefined}
      />

      {restored && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800 dark:bg-brand-500/10 dark:text-brand-200" data-testid="bill-restored">
          <span className="flex-1">Đang tiếp tục bill bạn soạn dở{files.length ? '' : ' (minh chứng cần chọn lại)'}.</span>
          <button type="button" onClick={() => { reset(); setParams({}, { replace: true }); }} className="-my-2 py-2 font-bold hover:underline">
            Làm lại từ đầu
          </button>
        </p>
      )}

      {!wide && (
        <ol aria-label="Các bước" className="flex items-start px-1" data-testid="bill-steps">
          {steps.map((s, i) => {
            const on = s === step;
            const done = steps.indexOf(step) > i;
            return (
              <li key={s} className={`flex items-start ${i ? 'flex-1' : ''}`}>
                {i > 0 && <span aria-hidden className={`mx-1 mt-3.5 h-0.5 flex-1 rounded-full ${done || on ? 'bg-brand-500' : 'bg-slate-200 dark:bg-navy-700'}`} />}
                <button
                  type="button"
                  disabled={!done}
                  onClick={() => goTo(s)}
                  aria-current={on ? 'step' : undefined}
                  className="flex w-16 shrink-0 flex-col items-center gap-1 rounded-xl text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400"
                >
                  <span className={`grid h-7 w-7 place-items-center rounded-full text-xs font-bold transition-colors ${
                    on ? 'bg-brand-700 text-white ring-4 ring-brand-100 dark:ring-brand-500/20' : done ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600 dark:bg-navy-800 dark:text-slate-400'
                  }`}>
                    {done ? <Check size={14} /> : i + 1}
                  </span>
                  <span className={`whitespace-nowrap text-xs font-bold ${on ? 'text-brand-700 dark:text-brand-300' : done ? 'text-slate-600 dark:text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>{STEP_TITLE[s]}</span>
                </button>
              </li>
            );
          })}
        </ol>
      )}

      {show(1) && (
        <div role="radiogroup" aria-label="Loại bill" className="grid grid-cols-2 gap-2 sm:gap-3">
          {KINDS.map(({ key, title, text, icon: Icon }) => {
            const on = kind === key;
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setKind(key)}
                className={`flex items-center gap-2.5 rounded-2xl border-2 p-3 text-left sm:items-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 sm:gap-3 sm:p-4 ${
                  on ? 'border-brand-500 bg-brand-50 dark:border-brand-400 dark:bg-brand-500/10' : 'border-slate-200 bg-white hover:border-slate-300 dark:border-navy-700 dark:bg-navy-800 dark:hover:border-navy-600'
                }`}
              >
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${on ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300'}`}>
                  <Icon size={18} />
                </span>
                <span className="min-w-0">
                  <span className={`block text-sm font-bold ${on ? 'text-brand-800 dark:text-brand-100' : 'text-slate-800 dark:text-slate-100'}`}>{title}</span>
                  <span className="mt-0.5 hidden text-xs text-slate-600 dark:text-slate-400 sm:block">{text}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className={`grid items-start gap-4 ${kind === 'split' ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] xl:grid-cols-[minmax(0,21rem)_minmax(0,1fr)_17rem]' : 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_17rem]'}`}>
        {/* 1. What was spent */}
        {show(1) && (
          <section aria-label="Khoản chi" className={`${ui.card} min-w-0 space-y-4`}>
            <h2 className={ui.sectionTitle}>Khoản chi</h2>
            <div>
              <label htmlFor="bill-amount" className={ui.label}>Số tiền</label>
              <div className="relative">
                <input
                  id="bill-amount"
                  inputMode="numeric"
                  autoComplete="off"
                  enterKeyHint="next"
                  value={formatVnd(amount)}
                  onChange={(e) => setAmount(toAmount(e.target.value))}
                  placeholder="0"
                  className={`${ui.field} pr-10 !text-2xl font-bold tabular-nums text-brand-700 placeholder:text-slate-300 dark:text-brand-300 dark:placeholder:text-slate-600`}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-lg font-bold text-slate-500 dark:text-slate-400">đ</span>
              </div>
            </div>
            <div>
              <label htmlFor="bill-desc" className={ui.label}>Nội dung chi</label>
              <input id="bill-desc" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={200} enterKeyHint="next" placeholder="Tiền sân, ăn uống, in ấn…" className={ui.field} />
            </div>
            <div>
              <label htmlFor="bill-payer" className={ui.label}>Người ứng tiền</label>
              <PayerPicker id="bill-payer" people={people} ready={canPay} value={payerMember ? payer : ''} me={me} onChange={setPayer} />
            </div>
            <div>
              <label htmlFor="bill-date" className={ui.label}>Ngày chi</label>
              <input id="bill-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={ui.field} />
            </div>

            {!wide && (
              <button
                type="button"
                onClick={() => setMoreOpen((v) => !v)}
                aria-expanded={moreOpen}
                aria-controls="bill-more"
                className="flex min-h-11 w-full items-center gap-2.5 rounded-xl border-t border-slate-100 pt-3 text-left text-sm font-semibold text-slate-700 dark:border-navy-700 dark:text-slate-200"
              >
                <Paperclip size={16} className="shrink-0 text-slate-500 dark:text-slate-400" />
                <span className="flex-1">Thêm chi tiết <span className="font-normal text-slate-500 dark:text-slate-400">(không bắt buộc)</span></span>
                <span className="truncate text-xs font-semibold text-brand-700 dark:text-brand-400">{moreText || 'Sự kiện, minh chứng'}</span>
                <ChevronDown size={16} className={`shrink-0 text-slate-500 dark:text-slate-400 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
              </button>
            )}
            <div id="bill-more" className={`space-y-4 ${wide || moreOpen ? '' : 'hidden'}`}>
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
        )}

        {/* 2. Who shares it, and how much each */}
        {kind === 'split' && show(2) && (
          <section aria-label="Chia cho ai" className={`${ui.card} flex min-w-0 flex-col gap-3`}>
            <div className="flex items-center justify-between gap-3">
              <h2 className={ui.sectionTitle}>Chia cho ai</h2>
              <div role="radiogroup" aria-label="Cách chia" className="flex shrink-0 rounded-lg bg-slate-100 p-0.5 dark:bg-navy-900">
                {([
                  [1, 'Chia đều'],
                  [2, 'Tuỳ chỉnh'],
                ] as const).map(([k, text]) => (
                  <button key={k} type="button" role="radio" aria-checked={mode === k} onClick={() => setMode(k)} className={`min-h-9 !px-3 text-xs ${seg(mode === k)}`}>
                    {text}
                  </button>
                ))}
              </div>
            </div>

            <label className="relative block">
              <span className="sr-only">Tìm thành viên</span>
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
                placeholder="Tìm thành viên"
                className={`${ui.field} pl-9`}
              />
            </label>

            {teams.length > 0 && (
              <div role="group" aria-label="Thêm cả ban" className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 sm:flex-wrap" data-testid="bill-teams">
                {teams.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={t.all}
                    onClick={() => setSelected((s) => toggleTeam(s, t))}
                    title={t.all ? `Bỏ cả ban ${t.name} khỏi bill` : `Thêm cả ban ${t.name}`}
                    className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                      t.all ? 'bg-brand-700 text-white hover:bg-brand-800' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-navy-800 dark:text-slate-300 dark:ring-navy-600 dark:hover:bg-navy-700'
                    }`}
                  >
                    {t.all ? <Check size={12} /> : <Plus size={12} />} Cả ban {t.name}
                    <span className="tabular-nums opacity-75">{t.ids.length}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-1">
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
              {mode === 2 && picked.length > 0 && amount > 0 && (
                <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${line?.off ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'}`} data-testid="bill-remainder">
                  <span>{line?.text}</span>
                  {canFill && (
                    <button type="button" onClick={() => setCustom((c) => fillRemainder(amount, selected, c))} className="-my-1 rounded-lg bg-white/70 px-2.5 py-1 font-bold hover:bg-white dark:bg-navy-900/60 dark:hover:bg-navy-900">
                      Chia nốt cho người chưa có số
                    </button>
                  )}
                </div>
              )}
              {picked.length === 0 ? (
                <p className="rounded-xl border-[1.5px] border-dashed border-slate-200 px-3 py-3 text-center text-xs text-slate-500 dark:text-slate-400 dark:border-navy-600">
                  Tích người ở danh sách dưới, hoặc thêm cả ban
                </p>
              ) : (
                <ul ref={pickedBox} className="space-y-1 lg:max-h-[22rem] lg:overflow-y-auto lg:overscroll-contain" data-testid="bill-picked">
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

            <div className="flex flex-col gap-1 border-t border-slate-100 pt-2 dark:border-navy-700">
              <div className="flex items-center justify-between px-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-bold">
                  Thành viên · <span className="tabular-nums">{rest.length}</span>
                </span>
                <button type="button" onClick={pickAllShown} disabled={allRestPicked} className="-my-2 py-2 font-bold text-brand-700 hover:underline disabled:opacity-40 dark:text-brand-400">
                  {q.trim() ? 'Chọn tất cả kết quả' : 'Chọn tất cả'}
                </button>
              </div>
              <ul className="space-y-0.5 lg:max-h-[24rem] lg:overflow-y-auto lg:overscroll-contain" data-testid="bill-members">
                {rest.map((m) => (
                  <MemberRow key={m.memberId} m={m} onToggle={toggle} />
                ))}
                {rest.length === 0 && (
                  <li className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">{q.trim() ? 'Không tìm thấy thành viên' : 'Đã chọn tất cả'}</li>
                )}
              </ul>
            </div>
          </section>
        )}

        {kind === 'reimburse' && wide && (
          <section aria-label="Hoàn ứng" className={`${ui.card} min-w-0 space-y-3`} data-testid="reimburse-note">
            <h2 className={ui.sectionTitle}>Ai trả</h2>
            <p className="flex items-start gap-2.5 rounded-xl bg-amber-50 px-3 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
              <HandCoins size={18} className="mt-px shrink-0" />
              <span>Quỹ CLB trả. Sau khi được duyệt, Thủ quỹ chuyển khoản hoàn lại toàn bộ số tiền cho người ứng. Không chia cho thành viên.</span>
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Nên kèm minh chứng (hoá đơn, ảnh chụp) để người duyệt đối chiếu.</p>
          </section>
        )}

        {/* The summary with the button, on the right from xl. */}
        {wide && (
          <aside className="sticky top-4 hidden xl:block" aria-label="Tóm tắt">
            <div className={`${ui.card} space-y-4`} data-testid="bill-summary">
              <h2 className={ui.sectionTitle}>Tóm tắt</h2>
              <div>
                <p className="text-2xl font-extrabold tabular-nums text-brand-700 dark:text-brand-300">{amount > 0 ? `${formatVnd(amount)} đ` : '0 đ'}</p>
                <p className="break-words text-sm text-slate-600 dark:text-slate-300">{desc.trim() || 'Chưa có nội dung'}</p>
              </div>
              <dl className="space-y-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Người ứng</dt>
                  <dd className="flex min-w-0 items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                    {payerMember && <Avatar name={payerMember.fullName} url={payerMember.avatarUrl} className="h-5 w-5 text-xs" />}
                    <span className="truncate">{payerName || '…'}</span>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">{kind === 'split' ? 'Chia cho' : 'Ai trả'}</dt>
                  <dd className="font-semibold text-slate-800 dark:text-slate-100">{kind === 'split' ? `${selected.length} người` : 'Quỹ CLB'}</dd>
                </div>
              </dl>
              {line && <p className={`text-sm font-bold ${line.off ? 'text-rose-600 dark:text-rose-400' : 'text-slate-800 dark:text-slate-100'}`}>{line.text}</p>}
              {missing ? (
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">Còn thiếu: {missing}</p>
              ) : (
                needsApproval && (
                  <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <Clock size={13} className="shrink-0" /> Chờ duyệt trước khi có hiệu lực
                  </p>
                )
              )}
              {emailBox}
              <button type="submit" disabled={missing !== null || busy} className={`${ui.button.primary} w-full`} data-testid="bill-submit">
                {submitText}
              </button>
            </div>
          </aside>
        )}
      </div>

      {/* 3. The read-back, as the last step on a phone */}
      {!wide && step === 3 && (
        <section aria-label="Xem lại" className={`${ui.card} min-w-0 space-y-4`} data-testid="bill-review-step">
          <BillReviewBody {...reviewProps} />
          {emailBox}
        </section>
      )}

      {/* Below xl on a computer: the bar with the button, a floating card. */}
      {wide && (
        <div className="sticky bottom-0 z-20 flex items-center gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-3 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.22)] dark:border-navy-600 dark:bg-navy-800 dark:shadow-[0_12px_32px_-8px_rgba(0,0,0,0.6)] xl:hidden" data-testid="bill-bar">
          <div className="min-w-0 flex-1">
            {line ? (
              <p className={`truncate text-sm font-bold ${line.off ? 'text-rose-600 dark:text-rose-400' : 'text-slate-800 dark:text-slate-100'}`}>{line.text}</p>
            ) : (
              <p className="truncate text-sm text-slate-500 dark:text-slate-400">{missing}</p>
            )}
            {line && missing ? <p className="mt-1 truncate text-xs font-semibold text-amber-700 dark:text-amber-400">{missing}</p> : <div className="mt-1">{emailBox}</div>}
          </div>
          <button type="submit" disabled={missing !== null || busy} title={missing ?? undefined} className={`${ui.button.primary} shrink-0 px-5`}>
            {submitText}
          </button>
        </div>
      )}

      {/* A phone: back and next, what still stops this step, flat on the bottom edge. */}
      {!wide && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-6px_16px_-8px_rgba(15,23,42,0.12)] dark:border-navy-700 dark:bg-navy-800 md:sticky md:rounded-2xl md:border" data-testid="bill-bar">
          {(() => {
            const problem = stepProblem(step, form);
            const text = step === 3 ? (needsApproval ? 'Bill sẽ chờ duyệt trước khi có hiệu lực' : 'Bấm xác nhận để tạo bill') : problem ?? line?.text ?? '';
            return (
              <p className={`mb-2 truncate text-xs font-semibold ${problem && step !== 3 ? 'text-slate-500 dark:text-slate-400' : line?.off ? 'text-rose-600 dark:text-rose-400' : 'text-slate-700 dark:text-slate-200'}`} data-testid="bill-bar-status">
                Bước {steps.indexOf(step) + 1}/{steps.length}{text ? ` · ${text}` : ''}
              </p>
            );
          })()}
          <div className="flex gap-3">
            {step !== 1 && (
              <button type="button" onClick={goBack} disabled={busy} className={`${ui.button.secondary} flex-1`}>
                <ChevronLeft size={16} /> Quay lại
              </button>
            )}
            {step === 3 ? (
              <button type="submit" disabled={missing !== null || busy} className={`${ui.button.primary} flex-[2]`} data-testid="bill-review-confirm">
                {busy && <Loader2 size={16} className="animate-spin" />}
                {needsApproval ? 'Xác nhận gửi duyệt' : 'Xác nhận tạo bill'}
              </button>
            ) : (
              <button type="submit" disabled={stepProblem(step, form) !== null} className={`${ui.button.primary} flex-[2]`} data-testid="bill-next">
                Tiếp: {STEP_TITLE[nextStep(step, kind) ?? 3]} <ChevronRight size={16} />
              </button>
            )}
          </div>
        </div>
      )}

      {reviewing && wide && <BillReview {...reviewProps} busy={busy} onCancel={closeReview} onConfirm={() => void create()} />}
    </form>
  );
}

/** Creating a bill is locked until your own bank account is complete. */
function NeedsBank() {
  return (
    <div className="mx-auto max-w-md pt-6" data-testid="create-bill-locked">
      <section className={`${ui.card} space-y-4 text-center`}>
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-400">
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
