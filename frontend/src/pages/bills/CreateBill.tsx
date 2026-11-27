import { bankComplete, errorCodeOf, fieldOf, foldText, friendlyError, type BillDraftData, type BillKind, type Member, vnNowString, formatMoney } from '@hbac/contract';
import { ArrowLeft, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Clock, HandCoins, Landmark, Loader2, Pencil, Search, Users } from 'lucide-react';
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { paths } from '../../routes/paths';
import { dayVN } from '../../lib/format';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useConfirm } from '../../contexts/confirm';
import { useAccountDialog } from '../../hooks/use-account-dialog';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useFieldErrors } from '../../hooks/use-field-errors';
import { FieldError, FormError } from '../../components/ui/FieldError';
import { useAppData, useBillDraft, useBillMailSender, useBillTags, useCreateBill, useDeleteBillDraft, useMyCreatedBills, useSaveBillDraft, useUploadBillAttachment } from '../../services/queries';
import { qk } from '../../services/keys';
import { Avatar } from '../../components/ui/Avatar';
import { equalNote, fillRemainder, formatVnd, pickerLists, shares, summary, teamPicks, toAmount, toggleTeam, type SplitMode } from './bill-form';
import { clearDraft, hasContent, pickDraft, readDraft, readDraftAt, sessionStore, writeDraft } from './bill-draft';
import { addressOfStep, nextStep, OPENING_STEP, prevStep, reachableStep, STEP_TITLE, stepInAddress, stepProblem, stepsFor, type BillStep } from './bill-steps';
import { BillReviewBody } from './BillReview';
import { PayerPicker } from './PayerPicker';
import { prepareReceipt, ReceiptPicker } from './Receipts';
import { billFormProblem, type CreateBillForm } from './schema';

const finePointer = () => typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches;

/**
 * One person in the split's list, as drawn (Plan BF): a tick, the face, the name and their Ban (or
 * that it is you, the payer), and their share on the right: the amount, a field for a custom
 * split, a dash when they are not on the bill.
 */
const PersonRow = memo(function PersonRow({
  m,
  on,
  sub,
  share,
  custom,
  amount,
  onToggle,
  onAmount,
  inputRef,
}: {
  m: Member;
  on: boolean;
  sub: string;
  share: number;
  custom: boolean;
  amount: number;
  onToggle: (id: string) => void;
  onAmount: (id: string, value: number) => void;
  inputRef: (id: string, el: HTMLInputElement | null) => void;
}) {
  return (
    <li>
      <label className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 transition-colors ${on ? 'bg-brand-50 dark:bg-brand-500/10' : 'hover:bg-slate-50 dark:hover:bg-navy-700/60'}`}>
        <input type="checkbox" checked={on} onChange={() => onToggle(m.memberId)} aria-label={`${on ? 'Bỏ chọn' : 'Chọn'} ${m.fullName}`} />
        <Avatar name={m.fullName} url={m.avatarUrl} tint={on ? 'bg-brand-200 text-brand-800 dark:bg-brand-500/30 dark:text-brand-100' : 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-200'} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{m.fullName}</span>
          {sub && <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{sub}</span>}
        </span>
        {on && custom ? (
          <span className="relative shrink-0" onClick={(e) => e.preventDefault()}>
            <input
              ref={(el) => inputRef(m.memberId, el)}
              inputMode="numeric"
              enterKeyHint="next"
              aria-label={`Số tiền của ${m.fullName}`}
              value={formatVnd(amount)}
              onChange={(e) => onAmount(m.memberId, toAmount(e.target.value))}
              placeholder="0"
              className={`${ui.fieldBox} h-9 w-28 py-1.5 pr-7 text-right font-bold tabular-nums`}
            />
            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 dark:text-slate-400">đ</span>
          </span>
        ) : (
          <span className={`shrink-0 text-sm font-bold tabular-nums ${on ? 'text-slate-800 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400'}`}>
            {on && share > 0 ? `${formatMoney(share)}` : '–'}
          </span>
        )}
      </label>
    </li>
  );
});

/** How many of the list show before "Xem thêm" (everyone ticked always shows). */
const FIRST_SHOWN = 12;

const KINDS: ReadonlyArray<{ key: BillKind; title: string; text: string; icon: typeof Users }> = [
  { key: 'split', title: 'Chia cho thành viên', text: 'Mọi người trên khoản chuyển khoản cho người ứng', icon: Users },
  { key: 'reimburse', title: 'Quỹ CLB hoàn ứng', text: 'Bạn chi cho CLB, quỹ hoàn lại sau khi duyệt', icon: HandCoins },
];

/** The main area scrolls, not the window (AppLayout): a new step starts at its top. */
const toTop = () => document.querySelector('main')?.scrollTo({ top: 0 });

/**
 * Tạo bill a step at a time on every screen (Plan BD, 17/10/2026, as drawn on the canvas): the
 * kind, what was spent, who fronted it, who shares it (not for a reimbursement), the receipts,
 * then the read-back with the button that creates it. A step done folds into one line with Sửa;
 * the ones ahead are named, greyed, from lg; the summary sits on the right from xl. The step is
 * in the address, so the browser's Back goes back a step. The bill being written is kept for the
 * tab's life (bill-draft.ts).
 */
/** The step each field the server can name is on, and the input's id there. */
const BILL_FIELD_STEP: Record<string, BillStep> = { amount: 2, date: 2, description: 2, tag: 2, payer: 3, members: 4 };
const BILL_FIELD_IDS: Record<string, string> = { amount: 'bill-amount', date: 'bill-date', description: 'bill-desc', tag: 'bill-tag', payer: 'bill-payer', members: 'bill-members' };

export function CreateBill() {
  const { member, can } = useAuth();
  // Bills from an approver open immediately; everyone else's queue for approval.
  const approver = can('bills.approve');
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  // The server names the input a refusal is about (Plan CN 3); the ids are the ones the step's fields already have.
  const fe = useFieldErrors({ prefix: 'bill', ids: BILL_FIELD_IDS });

  const { data: appData } = useAppData();
  const { data: tags } = useBillTags();
  const createBillMut = useCreateBill();
  const sendMail = useBillMailSender();
  const uploadMut = useUploadBillAttachment();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // The way back to the list shows once there is something in it (or a draft to find there); before, the list would only send you here again.
  const hasBills = (useMyCreatedBills().data?.length ?? 0) > 0;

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
  const [showAll, setShowAll] = useState(false);
  const query = useDeferredValue(q);
  // Who pays it back: the members on it (split), or the club fund (reimbursement, Plan R).
  const [kind, setKind] = useState<BillKind>(initial?.kind ?? 'split');
  const [tag, setTag] = useState(initial?.tag ?? ''); // '' | 'event:12' | 'project:4'
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);

  /** Only current members who can sign in go on a new bill: alumni and locked accounts are hidden from picker and payer alike. */
  const people = useMemo(() => (appData?.members ?? []).filter((m) => m.active && m.status === 'active'), [appData]);
  // Everyone on the bill transfers to the payer, so creator and payer need a complete bank account.
  // Your own comes from the session, which Cài đặt updates the moment you save.
  const bankReady = bankComplete(member);
  const canPay = useCallback((m: Member) => (m.memberId === me ? bankReady : Boolean(m.bankReady)), [me, bankReady]);
  const payerMember = people.find((m) => m.memberId === payer && canPay(m));
  const { picked, rest } = useMemo(() => pickerLists(people, selected, query), [people, selected, query]);
  const teams = useMemo(() => teamPicks(people, appData?.teams ?? [], selected), [people, appData?.teams, selected]);
  const teamName = useMemo(() => new Map((appData?.teams ?? []).map((t) => [t.id, t.name])), [appData?.teams]);

  // A restored draft may name someone who has since left or lost their bank account.
  useEffect(() => {
    if (!people.length) return;
    const ids = new Set(people.map((m) => m.memberId));
    setSelected((s) => (s.every((id) => ids.has(id)) ? s : s.filter((id) => ids.has(id))));
    if (payer && !people.some((m) => m.memberId === payer && canPay(m))) setPayer(canPay(people.find((m) => m.memberId === me) ?? ({} as Member)) ? me : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the members list arrives or changes: re-checking on each pick would undo it
  }, [people]);

  const amountInputs = useRef(new Map<string, HTMLInputElement>());
  const focusNext = useRef<string | null>(null);
  const lastCount = useRef(0);

  const touchField = fe.touch;
  const toggle = useCallback((id: string) => {
    touchField('members');
    setSelected((s) => {
      if (s.includes(id)) return s.filter((x) => x !== id);
      focusNext.current = id;
      return [...s, id];
    });
  }, [touchField]);
  const setShare = useCallback((id: string, value: number) => setCustom((c) => ({ ...c, [id]: value })), []);
  const inputRef = useCallback((id: string, el: HTMLInputElement | null) => {
    if (el) amountInputs.current.set(id, el);
    else amountInputs.current.delete(id);
  }, []);

  // With a custom split and a mouse, the cursor goes to the amount of someone just ticked (a
  // phone keyboard would cover the list).
  useEffect(() => {
    const grew = selected.length > lastCount.current;
    lastCount.current = selected.length;
    const id = focusNext.current;
    focusNext.current = null;
    if (grew && id && mode === 2 && finePointer()) amountInputs.current.get(id)?.focus();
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
        ? { text: `Quỹ CLB hoàn ${formatMoney(amount)} cho ${payerName}`, off: false }
        : null
      : amount > 0 && selected.length > 0
        ? summary(amount, selected, mode, custom)
        : null;
  const even = kind === 'split' && mode === 1 ? equalNote(amount, selected.length) : null;
  const allocated = selected.reduce((s, id) => s + (custom[id] ?? 0), 0);
  const canFill = mode === 2 && amount > allocated && selected.some((id) => !((custom[id] ?? 0) > 0));
  // A reimbursement always waits for someone else to approve it.
  const needsApproval = kind === 'reimburse' || !approver;
  const tagLabel = useMemo(() => {
    const [k, id] = tag.split(':');
    const t = tags?.find((x) => x.kind === k && String(x.id) === id);
    return t ? `${t.kind === 'event' ? 'Sự kiện' : 'Dự án'}: ${t.name}` : null;
  }, [tag, tags]);

  // --- Steps (every screen, Plan BD) --------------------------------------
  const steps = stepsFor(kind);
  const asked = stepInAddress(params.get('step'));
  // Until the members are read, the payer cannot be checked: hold the asked step.
  const loaded = people.length > 0;
  // Before the members arrive, a bill without an amount or a description cannot be past step 2
  // whatever the address says: open there at once rather than further on and then move (CLS).
  const surelyEarly = !form.totalAmount.trim() || !form.description.trim();
  const guess: BillStep = steps.includes(asked as BillStep) ? (asked as BillStep) : OPENING_STEP;
  const step: BillStep = loaded ? reachableStep(asked, form) : surelyEarly && guess > 2 ? 2 : guess;
  const at = steps.indexOf(step);

  // --- The draft on the account (Plan BM) ---------------------------------
  // Kept as it is written: in the tab at once, on the account 3 s after the last change (and when the
  // tab is hidden or left). Emptied, or the bill created, it is deleted. The later of the two copies
  // is where a visit starts; whatever was left half done, the step included, comes back.
  const serverDraft = useBillDraft();
  const saveDraft = useSaveBillDraft();
  const deleteDraft = useDeleteBillDraft();
  const [draftReady, setDraftReady] = useState(false);
  const [draftSaved, setDraftSaved] = useState<string | 'failed' | null>(null);
  /** What the account holds, as JSON; null = nothing. */
  const sent = useRef<string | null>(null);
  const pendingDraft = useRef<BillDraftData | null>(null);
  const resumeStep = useRef<number | null>(null);
  const retry = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (draftReady || serverDraft.isPending) return;
    const server = serverDraft.data ?? null;
    if (server) sent.current = JSON.stringify(server.data);
    const chosen = me ? pickDraft({ draft: initial, at: readDraftAt(sessionStore(), me) }, server) : 'none';
    if (chosen === 'server' && server) {
      const d = server.data;
      setKind(d.kind);
      setDesc(d.desc);
      setAmount(d.amount);
      if (d.date) setDate(d.date);
      setPayer(d.payer || me);
      setSelected(d.selected);
      setMode(d.mode);
      setCustom(d.custom);
      setTag(d.tag);
      setSendEmail(d.sendEmail);
      setRestored(true);
    }
    const resumeAt = chosen === 'server' ? server?.data.step : chosen === 'local' ? initial?.step : undefined;
    if (resumeAt && resumeAt > 1 && !params.get('step')) resumeStep.current = resumeAt;
    setDraftReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the server copy has been read: later renders must not restore it again
  }, [serverDraft.isPending]);

  // Back to the step left on, or the first one not done yet when that one cannot open (no toast: nothing went wrong).
  useEffect(() => {
    const want = resumeStep.current;
    if (!want || !loaded || !draftReady) return;
    resumeStep.current = null;
    const s = reachableStep(want, form);
    if (s > 1) {
      const next = new URLSearchParams(params);
      next.set('step', String(s));
      setParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once both are ready: the step resumed is a one-time move
  }, [loaded, draftReady]);

  const flushDraft = useCallback(async () => {
    window.clearTimeout(retry.current);
    const d = pendingDraft.current;
    if (!d) return;
    const json = JSON.stringify(d);
    if (json === sent.current) {
      pendingDraft.current = null;
      return;
    }
    try {
      if (hasContent(d)) {
        const r = await saveDraft.mutateAsync(d);
        // The list on Thu/Chi reads this copy when it opens: keep it as the account holds it.
        queryClient.setQueryData(qk.billDraft, { data: d, savedAt: r.savedAt });
        sent.current = json;
        setDraftSaved(r.savedAt);
      } else if (sent.current !== null) {
        await deleteDraft.mutateAsync();
        queryClient.setQueryData(qk.billDraft, null);
        sent.current = null;
        setDraftSaved(null);
      }
      if (pendingDraft.current === d) pendingDraft.current = null;
    } catch {
      // Still in the tab; tried again shortly and with the next change.
      setDraftSaved('failed');
      retry.current = window.setTimeout(() => void flushDraft(), 15_000);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one function for the tab's life: it reads the latest draft from a ref
  }, []);

  const draftNow: BillDraftData = { kind, desc, amount, date, payer, selected, mode, custom, tag, sendEmail, step };
  const draftJson = JSON.stringify(draftNow);
  useEffect(() => {
    if (!me || !draftReady) return;
    writeDraft(sessionStore(), me, draftNow);
    pendingDraft.current = draftNow;
    const t = window.setTimeout(() => void flushDraft(), 3000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- draftJson stands for the draft itself; flushDraft is stable
  }, [me, draftReady, draftJson]);

  useEffect(() => {
    const hide = () => {
      if (document.visibilityState === 'hidden') void flushDraft();
    };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', hide);
      void flushDraft();
    };
  }, [flushDraft]);
  const pushed = useRef(0);
  // The address never shows a step that cannot open yet (a reload, a link, the kind changed).
  useEffect(() => {
    if (!loaded || asked === step) return;
    // The address moved on since this render (a bill just created went back to step 1 while the
    // emptied form still saw the old step): this render's step is stale, leave the address alone.
    if (stepInAddress(new URLSearchParams(window.location.search).get('step')) !== asked) return;
    // Said, not done silently: the page asked for opened on an earlier step (UX audit, 17/10/2026).
    if (asked > step) toast.info(`Bước ${at + 1} chưa xong: ${stepProblem(step, form) ?? 'kiểm tra lại thông tin'}`);
    const next = new URLSearchParams(params);
    const inAddress = addressOfStep(step);
    if (inAddress === null) next.delete('step');
    else next.set('step', inAddress);
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the address follows the step, not every render of the params it writes
  }, [loaded, asked, step]);

  // A step that opens takes the focus: its first field with a mouse, else its title (a phone's
  // keyboard would cover the step). Not on the first paint: the page itself is being opened.
  const stepCard = useRef<HTMLElement>(null);
  const firstPaint = useRef(true);
  useEffect(() => {
    if (firstPaint.current) {
      firstPaint.current = false;
      return;
    }
    const card = stepCard.current;
    if (!card) return;
    const field = finePointer() ? card.querySelector<HTMLElement>('input:not([type=checkbox]):not([type=file]), select, button[role=radio][aria-checked=true]') : null;
    // The step's title: inside the card from md, above the steps on a phone (as drawn).
    const title = [...document.querySelectorAll<HTMLElement>('[data-step-title]')].find((el) => el.offsetParent !== null);
    (field ?? title)?.focus({ preventScroll: true });
  }, [step]);

  const goTo = (s: BillStep) => {
    const next = new URLSearchParams(params);
    const inAddress = addressOfStep(s);
    if (inAddress === null) next.delete('step');
    else next.set('step', inAddress);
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
    const prev = prevStep(step, kind);
    if (!prev) return;
    // Back through the history this page added, so the browser's Back button agrees.
    if (pushed.current > 0) {
      pushed.current -= 1;
      window.history.back();
      toTop();
    } else goTo(prev);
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
    setRestored(false);
    if (me) clearDraft(sessionStore(), me);
    // Started over, or created: the draft on the account goes too.
    pendingDraft.current = null;
    window.clearTimeout(retry.current);
    setDraftSaved(null);
    // The list reads this copy at once, so it must already say there is none.
    queryClient.setQueryData(qk.billDraft, null);
    if (sent.current !== null) {
      sent.current = null;
      deleteDraft.mutateAsync().catch(() => undefined);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (step === 6) void create();
    else goNext();
  };

  const create = async (allowDuplicate = false) => {
    if (missing) return toast.error(missing);
    fe.clear();
    try {
      const [tagKind, tagId] = tag.split(':');
      const res = await createBillMut.mutateAsync({
        ...form,
        ...(allowDuplicate ? { allowDuplicate: true } : {}),
        // What the schema's coercion and trim used to hand over.
        totalAmount: Number(form.totalAmount),
        description: form.description.trim(),
        customAmounts: Object.fromEntries(Object.entries(form.customAmounts).map(([k, v]) => [k, Number(v)])),
        eventId: tagKind === 'event' ? Number(tagId) : null,
        projectId: tagKind === 'project' ? Number(tagId) : null,
      });
      toast.success(kind === 'reimburse' ? 'Đã gửi đề nghị hoàn ứng' : res?.status === 'PENDING_APPROVAL' ? 'Đã gửi khoản, chờ duyệt' : 'Đã tạo khoản');
      // The mail was queued with the bill (Plan BM): sending starts at once, a note in the corner says
      // how far it has got, and nothing waits for it. If the tab closes, the system sends the rest.
      if (res.mailToSend) void sendMail(res.billId, 'notice');
      // Receipts go up once the bill exists; one that fails leaves the bill, and it can be added from the bill later.
      if (files.length) {
        setUploading(true);
        try {
          for (const f of files) await uploadMut.mutateAsync({ billId: res.billId, data: await prepareReceipt(f) });
        } catch (err) {
          toast.error(`Khoản đã tạo nhưng chưa tải được minh chứng: ${friendlyError(err)}. Mở khoản để thêm lại.`);
        } finally {
          setUploading(false);
        }
      }
      reset();
      pushed.current = 0;
      // Back to the list, the new khoản at its head (Plan BT).
      navigate(paths.bills);
    } catch (err) {
      // The same khoản a moment ago (Plan AR): asked once, created if the person means it.
      if (errorCodeOf(err) === 'DUPLICATE_BILL') {
        const again = await confirm(`${friendlyError(err)} Có thể bạn vừa bấm tạo hai lần. Vẫn tạo thêm khoản này?`, { title: 'Khoản giống hệt vừa tạo', confirmText: 'Vẫn tạo' });
        if (again) await create(true);
        return;
      }
      if (handleAuthError(err)) return;
      // Show the wrong input: its step opens first when the error is about an earlier one.
      const at = BILL_FIELD_STEP[fieldOf(err) ?? ''];
      if (at !== undefined && at !== step) {
        goTo(at);
        window.setTimeout(() => fe.fail(err), 80);
      } else fe.fail(err);
    }
  };

  if (!bankReady) return <NeedsBank />;

  const busy = createBillMut.isPending || uploading;
  const seg = (on: boolean) =>
    `rounded-lg px-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
      on ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-brand-300' : 'text-slate-600 hover:text-slate-800 dark:text-slate-300 dark:hover:text-slate-100'
    }`;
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
  const submitText = needsApproval ? 'Gửi duyệt' : 'Tạo khoản';
  const problem = stepProblem(step, form);
  const next = nextStep(step, kind);

  /** What a step done says in its one line. */
  const doneText = (s: BillStep): string => {
    switch (s) {
      case 1: return KINDS.find((k) => k.key === kind)!.title;
      case 2: return [desc.trim(), `${formatMoney(amount)}`, dayVN(date), tagLabel].filter(Boolean).join(', ');
      case 3: {
        // Your own account is in the session; nobody else's number reaches this screen (bankReady only).
        if (!payerMember) return 'Chưa chọn';
        if (payer !== me || !member?.bankNumber) return payerName;
        const bank = appData?.banks.find((b) => b.code === member.bankCode)?.name ?? member.bankCode;
        return `${payerName} (bạn), ${bank} ••• ${member.bankNumber.replace(/\s/g, '').slice(-4)}`;
      }
      case 4: return `${selected.length} người, ${mode === 1 ? 'chia đều' : 'tuỳ chỉnh'}`;
      case 5: return files.length ? `${files.length} tệp` : 'Không kèm';
      default: return '';
    }
  };
  /** A step done, on a phone: "Loại: Chia cho thành viên" (as drawn). */
  const SHORT: Record<BillStep, string> = { 1: 'Loại', 2: 'Khoản chi', 3: 'Người ứng', 4: 'Chia cho', 5: 'Hoá đơn', 6: '' };
  const HINT: Record<BillStep, string> = {
    1: 'Chia cho thành viên, hay quỹ CLB hoàn lại cho người ứng',
    2: 'Khoản gì, bao nhiêu, ngày nào',
    3: 'Mọi người chuyển tiền vào tài khoản của người này',
    4: 'Chọn người cùng trả; người ứng có thể ở trong danh sách',
    5: 'Ảnh hoặc PDF, không bắt buộc',
    6: needsApproval ? 'Đọc lại trước khi gửi; khoản chờ duyệt rồi mới có hiệu lực' : 'Đọc lại trước khi tạo',
  };

  /** The open step's own fields. */
  const body = (s: BillStep) => {
    switch (s) {
      case 1:
        return (
          <div role="radiogroup" aria-label="Loại khoản" className="grid gap-2 sm:grid-cols-2 sm:gap-3">
            {KINDS.map(({ key, title, text, icon: Icon }) => {
              const on = kind === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setKind(key)}
                  className={`flex items-start gap-3 rounded-2xl border-2 p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
                    on ? 'border-brand-600 bg-brand-50 dark:border-brand-400 dark:bg-brand-500/10' : 'border-slate-200 bg-white hover:border-slate-300 dark:border-navy-700 dark:bg-navy-800 dark:hover:border-navy-600'
                  }`}
                >
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${on ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300'}`}>
                    <Icon size={18} />
                  </span>
                  <span className="min-w-0">
                    <span className={`block text-sm font-bold ${on ? 'text-brand-800 dark:text-brand-100' : 'text-slate-800 dark:text-slate-100'}`}>{title}</span>
                    <span className="mt-0.5 block text-xs text-slate-600 dark:text-slate-400">{text}</span>
                  </span>
                </button>
              );
            })}
          </div>
        );
      case 2:
        return (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="bill-amount" className={ui.label}>Số tiền <span aria-hidden className="text-rose-700 dark:text-rose-400">*</span></label>
              <div className="relative">
                <input
                  {...fe.props('amount')}
                  onInput={() => fe.touch('amount')}
                  inputMode="numeric"
                  autoComplete="off"
                  enterKeyHint="next"
                  value={formatVnd(amount)}
                  onChange={(e) => setAmount(toAmount(e.target.value))}
                  placeholder="0"
                  className={`${ui.field} pr-10 !text-xl font-bold tabular-nums text-brand-700 placeholder:text-slate-300 dark:text-brand-300 dark:placeholder:text-slate-600`}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-base font-bold text-slate-500 dark:text-slate-400">đ</span>
              </div>
              <FieldError {...fe.slot('amount')} />
            </div>
            <div>
              <label htmlFor="bill-date" className={ui.label}>Ngày chi</label>
              <input {...fe.props('date')} type="date" value={date} onChange={(e) => { setDate(e.target.value); fe.touch('date'); }} className={ui.field} />
              <FieldError {...fe.slot('date')} />
            </div>
            <div className="max-sm:order-first sm:col-span-2">
              <label htmlFor="bill-desc" className={ui.label}>Nội dung chi <span aria-hidden className="text-rose-700 dark:text-rose-400">*</span></label>
              <input {...fe.props('description')} value={desc} onChange={(e) => { setDesc(e.target.value); fe.touch('description'); }} maxLength={200} enterKeyHint="next" placeholder="Tiền sân, ăn uống, in ấn…" className={ui.field} />
              <FieldError {...fe.slot('description')} />
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Ai đọc cũng biết khoản này là gì</p>
            </div>
            {(tags?.length ?? 0) > 0 && (
              <div className="sm:col-span-2">
                <label htmlFor="bill-tag" className={ui.label}>Gắn với <span className="font-normal text-slate-500 dark:text-slate-400">(không bắt buộc)</span></label>
                <select {...fe.props('tag')} value={tag} onChange={(e) => { setTag(e.target.value); fe.touch('tag'); }} className={`${ui.field} pr-9`}>
                  <option value="">Sự kiện hoặc dự án</option>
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
                <FieldError {...fe.slot('tag')} />
              </div>
            )}
          </div>
        );
      case 3:
        return (
          <div className="max-w-md">
            <label htmlFor="bill-payer" className={ui.label}>Người ứng tiền</label>
            <PayerPicker id="bill-payer" people={people} ready={canPay} value={payerMember ? payer : ''} me={me} onChange={(v) => { setPayer(v); fe.touch('payer'); }} />
            <FieldError {...fe.slot('payer')} />
          </div>
        );
      case 4: {
        // One list, as drawn: whoever is on the bill first (in the order ticked, the order the
        // server splits in), then everyone else; the first few, then "Xem thêm". A search shows all
        // it finds.
        const searching = q.trim() !== '';
        const shownPicked = searching ? picked.filter((m) => foldText(m.fullName).includes(foldText(q.trim()))) : picked;
        const restShown = searching || showAll ? rest : rest.slice(0, Math.max(0, FIRST_SHOWN - picked.length));
        const hidden = rest.length - restShown.length;
        const subOf = (m: Member) =>
          m.memberId === me ? (m.memberId === payer ? 'Bạn, người ứng' : 'Bạn') : m.memberId === payer ? 'Người ứng' : (m.teamId ? teamName.get(m.teamId) : '') ?? '';
        return (
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              {teams.length > 0 ? (
                <div role="group" aria-labelledby="bill-teams-label" className="no-scrollbar -mx-1 flex min-w-0 items-center gap-2 overflow-x-auto px-1 pb-0.5" data-testid="bill-teams">
                  <span id="bill-teams-label" className="shrink-0 whitespace-nowrap text-xs font-semibold text-slate-600 dark:text-slate-300">Thêm cả ban</span>
                  {teams.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={t.all}
                      onClick={() => setSelected((s) => toggleTeam(s, t))}
                      title={t.all ? `Bỏ cả ban ${t.name} khỏi khoản` : `Thêm cả ban ${t.name}`}
                      className={`flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
                        t.all
                          ? 'border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-200'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-navy-600 dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-navy-700'
                      }`}
                    >
                      {t.all && <Check size={14} aria-hidden />} {t.name}
                      <span className="tabular-nums text-slate-500 dark:text-slate-400">{t.ids.length}</span>
                    </button>
                  ))}
                </div>
              ) : <span />}
              <div role="radiogroup" aria-label="Cách chia" className="flex shrink-0 rounded-xl bg-slate-100 p-1 dark:bg-navy-900">
                {([
                  [1, 'Chia đều'],
                  [2, 'Tuỳ chỉnh'],
                ] as const).map(([k, text]) => (
                  <button key={k} type="button" role="radio" aria-checked={mode === k} onClick={() => setMode(k)} className={`min-h-9 flex-1 whitespace-nowrap !px-4 ${seg(mode === k)}`}>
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
                placeholder="Tìm thành viên (gõ không dấu cũng được)"
                className={`${ui.field} pl-9`}
              />
            </label>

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

            <ul id="bill-members" tabIndex={-1} aria-describedby={fe.props('members')['aria-describedby']} className={`grid gap-x-3 gap-y-1 outline-none sm:grid-cols-2 ${fe.slot('members').message ? 'rounded-xl ring-2 ring-rose-600 dark:ring-rose-400' : ''}`} data-testid="bill-members">
              {shownPicked.map((m) => (
                <PersonRow key={m.memberId} m={m} on sub={subOf(m)} share={each.get(m.memberId) ?? 0} custom={mode === 2} amount={custom[m.memberId] ?? 0} onToggle={toggle} onAmount={setShare} inputRef={inputRef} />
              ))}
              {restShown.map((m) => (
                <PersonRow key={m.memberId} m={m} on={false} sub={subOf(m)} share={0} custom={false} amount={0} onToggle={toggle} onAmount={setShare} inputRef={inputRef} />
              ))}
              {searching && shownPicked.length + restShown.length === 0 && (
                <li className="py-6 text-center text-sm text-slate-500 sm:col-span-2 dark:text-slate-400">Không tìm thấy thành viên</li>
              )}
            </ul>
            <FieldError {...fe.slot('members')} />

            <div className="flex flex-wrap items-center justify-between gap-2">
              {hidden > 0 ? (
                <button type="button" onClick={() => setShowAll(true)} className="-ml-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-bold text-brand-700 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:text-brand-300 dark:hover:bg-brand-500/10 dark:focus-visible:ring-brand-400">
                  <ChevronDown size={16} aria-hidden /> Xem thêm {hidden} thành viên
                </button>
              ) : <span />}
              <span className="flex gap-4 text-xs font-bold">
                {!allRestPicked && (searching || rest.length <= restShown.length) && (
                  <button type="button" onClick={pickAllShown} className="-my-2 py-2 text-brand-700 hover:underline dark:text-brand-300">
                    {searching ? 'Chọn tất cả kết quả' : 'Chọn tất cả'}
                  </button>
                )}
                {picked.length > 0 && (
                  <button type="button" onClick={() => setSelected([])} className="-my-2 py-2 text-slate-500 hover:underline dark:text-slate-400">
                    Bỏ chọn tất cả
                  </button>
                )}
              </span>
            </div>
          </div>
        );
      }
      case 5:
        return (
          <div className="space-y-3">
            {kind === 'reimburse' && (
              <p className="flex items-start gap-2.5 rounded-xl bg-amber-50 px-3 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200" data-testid="reimburse-note">
                <HandCoins size={18} className="mt-px shrink-0" />
                <span>Quỹ CLB trả: sau khi được duyệt, Thủ quỹ chuyển khoản hoàn lại toàn bộ số tiền cho người ứng. Nên kèm minh chứng để người duyệt đối chiếu.</span>
              </p>
            )}
            <ReceiptPicker files={files} onChange={setFiles} />
          </div>
        );
      default:
        return (
          <div className="space-y-4" data-testid="bill-review-step">
            <BillReviewBody {...reviewProps} />
            {emailBox}
          </div>
        );
    }
  };

  return (
    <form onSubmit={submit} className={`${ui.page.manage} flex flex-col gap-4 pb-32 md:pb-0 [&_:is(input,select,textarea,button)]:scroll-mb-28`} data-testid="create-bill">
      <FormError id={fe.formErrorId} message={fe.formError} />
      {(hasBills || hasContent(draftNow)) && (
        <Link to={paths.bills} className="-my-2 inline-flex w-fit items-center gap-1.5 py-2 text-sm font-semibold text-brand-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:text-brand-400 dark:focus-visible:ring-brand-400" data-testid="bill-back-to-list">
          <ArrowLeft size={15} aria-hidden /> Về danh sách khoản
        </Link>
      )}
      {restored && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800 dark:bg-brand-500/10 dark:text-brand-200" data-testid="bill-restored">
          <span className="flex-1">Đang tiếp tục khoản bạn soạn dở{files.length ? '' : ' (minh chứng cần chọn lại)'}.</span>
          <button type="button" onClick={() => { reset(); setParams({}, { replace: true }); }} className="-my-2 py-2 font-bold hover:underline">
            Làm lại từ đầu
          </button>
        </p>
      )}

      {/* Said once the account holds a copy; the line keeps its height so nothing moves when it fills. */}
      <p role="status" aria-live="polite" data-testid="bill-draft-state" className={`-mb-2 h-4 text-xs ${draftSaved === 'failed' ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}`}>
        {draftSaved === 'failed' ? 'Chưa lưu được nháp, sẽ thử lại' : draftSaved ? `Đã lưu nháp lúc ${draftSaved.slice(11, 16)}` : ''}
      </p>

      {/* Where one is, once: on a phone a bar per step, the done ones green, with the count. From md the numbered steps below say it. */}
      <div className="flex items-center gap-2 md:hidden" data-testid="bill-steps">
        <ol aria-label={`Bước ${at + 1} trên ${steps.length}`} className="flex flex-1 items-center gap-1.5">
          {steps.map((s, i) => (
            <li key={s} aria-current={s === step ? 'step' : undefined} className={`h-1 flex-1 rounded-full ${i < at ? 'bg-emerald-500' : i === at ? 'bg-brand-600' : 'bg-slate-200 dark:bg-navy-700'}`}>
              <span className="sr-only">{STEP_TITLE[s]}{i < at ? ', xong' : i === at ? ', đang làm' : ''}</span>
            </li>
          ))}
        </ol>
        <span className="whitespace-nowrap text-xs font-semibold text-slate-600 dark:text-slate-300" aria-hidden data-testid="bill-count">Bước {at + 1}/{steps.length}</span>
      </div>

      {/* A phone: the step's name first, then what is done, then the fields. */}
      <div className="md:hidden">
        <h2 data-step-title tabIndex={-1} className="text-lg font-bold text-slate-800 focus:outline-none dark:text-slate-100">{STEP_TITLE[step]}</h2>
      </div>

      {/* The summary beside the steps from lg (Plan CN 5): from xl only, a laptop showed the form alone in a wide empty page. */}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_17rem] xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-2.5">
          {steps.map((s, i) => {
            if (i < at) {
              // Done: one line, with Sửa (the read-back step lists everything, so these fold away there on a phone).
              return [
                <div key={`${s}m`} className={`${step === 6 ? 'hidden' : 'flex'} items-center gap-2.5 rounded-2xl border border-slate-100 bg-white px-3.5 py-2.5 md:hidden dark:border-navy-700 dark:bg-navy-800`}>
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-emerald-700 text-white"><Check size={14} aria-hidden /></span>
                  <p className="min-w-0 flex-1 truncate text-sm"><span className="text-slate-500 dark:text-slate-400">{SHORT[s]}:</span> <b className="text-slate-800 dark:text-slate-100">{doneText(s)}</b></p>
                  <button type="button" onClick={() => goTo(s)} disabled={busy} aria-label={`Sửa ${STEP_TITLE[s].toLowerCase()}`} className="-my-2 py-2 text-sm font-bold text-brand-700 hover:underline dark:text-brand-300">Sửa</button>
                </div>,
                <div key={s} className={`${step === 6 ? 'hidden lg:flex' : 'hidden md:flex'} items-center gap-3 rounded-2xl border border-slate-100 bg-white px-4 py-3 dark:border-navy-700 dark:bg-navy-800`} data-testid={`bill-done-${s}`}>
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-emerald-700 text-white"><Check size={14} aria-hidden /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Bước {i + 1}: {STEP_TITLE[s]}</p>
                    <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{doneText(s)}</p>
                  </div>
                  <button type="button" onClick={() => goTo(s)} disabled={busy} aria-label={`Sửa ${STEP_TITLE[s].toLowerCase()}`} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-bold text-brand-700 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 sm:min-h-9 dark:text-brand-300 dark:hover:bg-brand-500/10 dark:focus-visible:ring-brand-400">
                    <Pencil size={14} aria-hidden /> Sửa
                  </button>
                </div>,
              ];
            }
            if (i > at) {
              // Still ahead: named, greyed, from lg only (a phone shows the step it is on).
              return (
                <div key={s} className="hidden items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-slate-500 lg:flex dark:border-navy-800 dark:bg-navy-900/40 dark:text-slate-400">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-200 text-xs font-bold text-slate-600 dark:bg-navy-700 dark:text-slate-300">{i + 1}</span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{STEP_TITLE[s]}</p>
                    <p className="text-xs">{HINT[s]}</p>
                  </div>
                </div>
              );
            }
            return (
              <section
                key={s}
                ref={stepCard}
                aria-labelledby="bill-step-title"
                className="max-md:order-last md:rounded-2xl md:border md:border-brand-200 md:bg-white md:shadow-[0_0_0_3px_theme(colors.brand.50)] dark:md:border-brand-500/40 dark:md:bg-navy-800 dark:md:shadow-none"
                data-testid={`bill-step-${s}`}
              >
                <div className="hidden items-start gap-3 px-5 pb-3 pt-4 md:flex">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-700 text-xs font-bold text-white">{i + 1}</span>
                  <div className="min-w-0">
                    <h2 id="bill-step-title" data-step-title tabIndex={-1} className="text-base font-bold text-slate-800 focus:outline-none dark:text-slate-100">{STEP_TITLE[s]}</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{HINT[s]}</p>
                  </div>
                </div>
                <div className="pt-1 md:px-5 md:pb-5 md:pl-14 md:pt-0">{body(s)}</div>
              </section>
            );
          })}
        </div>

        {/* The summary, on the right from xl. */}
        <aside className="sticky top-4 hidden lg:block" aria-label="Tóm tắt">
          <div className={`${ui.card} space-y-4`} data-testid="bill-summary">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">Tóm tắt</h2>
              <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-700 dark:bg-brand-500/15 dark:text-brand-200">Nháp</span>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Tổng</p>
              <p className="text-3xl font-extrabold tabular-nums text-slate-900 dark:text-white">{amount > 0 ? `${formatMoney(amount)}` : formatMoney(0)}</p>
            </div>
            <dl className="space-y-2 text-sm">
              {[
                ['Khoản chi', desc.trim() || '…'],
                ['Người ứng', payerName || '…'],
                [kind === 'split' ? 'Chia cho' : 'Ai trả', kind === 'split' ? `${selected.length} người` : 'Quỹ CLB'],
                ...(even ? [['Mỗi người', even.each]] : []),
              ].map(([k, v]) => (
                <div key={k} className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-slate-500 dark:text-slate-400">{k}</dt>
                  <dd className="min-w-0 break-words text-right font-semibold text-slate-800 dark:text-slate-100">{v}</dd>
                </div>
              ))}
            </dl>
            {(even ?? line) && (
              <p className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm ${line?.off ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300' : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200'}`}>
                <CheckCircle2 size={16} aria-hidden className="mt-0.5 shrink-0" /> {even?.text ?? line?.text}
              </p>
            )}
            {missing ? (
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">Còn thiếu: {missing}</p>
            ) : (
              needsApproval && (
                <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Clock size={13} className="shrink-0" /> Chờ duyệt trước khi có hiệu lực
                </p>
              )
            )}
          </div>
        </aside>
      </div>

      {/* Back and next, and what still stops this step: on the bottom edge of a phone, a pinned bar on a computer. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-6px_16px_-8px_rgba(15,23,42,0.12)] md:sticky md:-mx-1 md:rounded-2xl md:border md:pb-3 md:shadow-[0_12px_32px_-8px_rgba(15,23,42,0.22)] dark:border-navy-700 dark:bg-navy-800" data-testid="bill-bar">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-4">
          <p className={`${problem ? '' : 'max-md:hidden'} min-w-0 flex-1 truncate text-xs font-semibold md:text-sm ${problem ? 'text-slate-500 dark:text-slate-400' : line?.off ? 'text-rose-700 dark:text-rose-400' : 'text-slate-700 dark:text-slate-200'}`} data-testid="bill-bar-status">
            {step === 6 ? (needsApproval ? 'Khoản sẽ chờ duyệt trước khi có hiệu lực.' : 'Bản nháp được giữ đến khi đóng tab.') : problem ?? 'Bản nháp được giữ đến khi đóng tab.'}
          </p>
          <div className="flex gap-3">
            {at > 0 && (
              <button type="button" onClick={goBack} disabled={busy} aria-label="Quay lại" className={`${ui.button.secondary} w-[3.25rem] shrink-0 !px-0 md:w-auto md:!px-4`}>
                <ChevronLeft size={16} aria-hidden /> <span className="hidden md:inline">Quay lại</span>
              </button>
            )}
            {step === 6 ? (
              <button type="submit" disabled={missing !== null || busy} className={`${ui.button.primary} flex-1 md:flex-none md:px-6`} data-testid="bill-submit">
                {busy && <Loader2 size={16} className="animate-spin" />}
                {submitText}
              </button>
            ) : (
              <button type="submit" disabled={problem !== null} title={problem ?? undefined} className={`${ui.button.primary} flex-1 md:flex-none md:px-5`} data-testid="bill-next">
                <span><span className="md:hidden">Tiếp:</span><span className="hidden md:inline">Tiếp tục:</span> {STEP_TITLE[next ?? 6]}</span> <ChevronRight size={16} aria-hidden />
              </button>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}

/** Creating a bill is locked until your own bank account is complete. */
function NeedsBank() {
  const accountDialog = useAccountDialog();
  return (
    <div className="mx-auto max-w-md pt-6" data-testid="create-bill-locked">
      <section className={`${ui.card} space-y-4 text-center`}>
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-400">
          <Landmark size={22} />
        </span>
        <div className="space-y-1">
          <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">Cần tài khoản ngân hàng để tạo khoản</h2>
          <p className="text-sm text-slate-500 [text-wrap:balance] dark:text-slate-400">Mọi người chuyển tiền vào tài khoản của người ứng tiền qua mã QR.</p>
        </div>
        <Link {...accountDialog.link('bank')} className={`${ui.button.primary} w-full`}>
          Cập nhật tài khoản
        </Link>
      </section>
    </div>
  );
}
