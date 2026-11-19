import {
  friendlyError, parseMemberList, vnNowString, type HandoverPreview, type HandoverResult, type RoleSummary,
} from '@hbac/contract';
import { AlertTriangle, CheckCircle2, GitBranch, Loader2, LogOut, Plus, ShieldCheck, Trash2, UserPlus, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { paths } from '../../routes/paths';
import { useAppData, useHandoverContext, usePreviewHandover, useRoles, useStartNewGeneration } from '../../services/queries';
import { buildPlan, initialRoles, keyOfEmail, peopleInNewGen, type PersonKey, type WizardState } from './wizard-plan';
import * as ui from '../../components/ui/styles';
import { Spinner } from '../../components/ui/Spinner';

const STEPS = ['Gen mới', 'Thành viên mới', 'Ở lại / rời đi', 'Chuyển giao vai trò', 'Xem lại'] as const;

const INPUT = ui.field;
const CARD = ui.card;
const vnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')}đ`;

/**
 * Moving the club to its next gen, in five steps. Nothing is written until
 * the last one: the server re-checks the whole plan and applies it in a single
 * batch, so a half-done handover cannot exist.
 */
export function HandoverWizard() {
  const { data: ctx, isPending } = useHandoverContext();
  const { data: roles } = useRoles();
  const { data: appData } = useAppData();
  const [step, setStep] = useState(0);
  const [result, setResult] = useState<HandoverResult | null>(null);
  const [state, setState] = useState<WizardState>({
    gen: { name: '', term: '', startedAt: vnNowString().slice(0, 10) },
    newMembers: [],
    leaving: {},
    roles: {},
    sendInvites: true,
    welcome: '',
  });
  const [rolesSeeded, setRolesSeeded] = useState(false);

  if (isPending || !ctx || !roles) return <Spinner area="page" />;
  if (result) return <Done result={result} />;

  const set = (patch: Partial<WizardState>) => setState((s) => ({ ...s, ...patch }));

  // Step 4 starts from today's holders, minus whoever step 3 marked as leaving.
  // Seeded in the same update that moves to step 4, never in an effect after
  // it: a click landing between the two renders would otherwise edit an
  // unseeded copy and silently drop everyone's current roles.
  const next = () => {
    if (step === 2 && !rolesSeeded) {
      setState((s) => ({ ...s, roles: { ...initialRoles(ctx.members, s.leaving), ...pickNew(s.roles, s.newMembers) } }));
      setRolesSeeded(true);
    }
    setStep((x) => x + 1);
  };
  const canNext = step !== 0 || (state.gen.name.trim() !== '' && /^\d{4}-\d{2}-\d{2}$/.test(state.gen.startedAt));
  // At the roles step, the bar says how many roles nobody will hold (as drawn, Plan BF).
  const unheld = step === 3 && roles
    ? (() => {
        const keys = peopleInNewGen(ctx.members, state.leaving, state.newMembers).map((p) => p.key);
        return roles.filter((r) => !keys.some((k) => (state.roles[k] ?? []).includes(r.id))).length;
      })()
    : 0;

  return (
    // As drawn (Plan BF): a list's width, the steps as bars with their names under them, and the
    // way on in a bar pinned to the bottom.
    <div className={`${ui.page.feed} space-y-4 pb-28 md:pb-4`}>
      <Link to={paths.generations} className="-my-2 inline-flex items-center gap-1 py-2 text-sm font-semibold text-slate-600 hover:text-brand-700 dark:text-slate-300">
        <ChevronLeft size={16} aria-hidden /> Gen & bàn giao
      </Link>
      <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">Chuyển từ {ctx.current.name} sang gen mới</h2>

      <ol className="grid grid-cols-5 gap-2" aria-label="Các bước">
        {STEPS.map((label, i) => (
          <li key={label}>
            <button
              onClick={() => i < step && setStep(i)}
              disabled={i > step}
              aria-current={i === step ? 'step' : undefined}
              className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400"
            >
              <span aria-hidden className={`block h-1 rounded-full ${i < step ? 'bg-emerald-500' : i === step ? 'bg-brand-600' : 'bg-slate-200 dark:bg-navy-700'}`} />
              <span className={`mt-1.5 hidden text-xs sm:block ${i === step ? 'font-bold text-brand-700 dark:text-brand-300' : 'font-medium text-slate-500 dark:text-slate-400'}`}>
                {i + 1}. {label}
              </span>
              <span className="sr-only sm:hidden">{i + 1}. {label}</span>
            </button>
          </li>
        ))}
      </ol>
      {/* A phone has room for the bars only: the step's name is said under them. */}
      <p className="text-sm font-bold text-slate-700 dark:text-slate-200 sm:hidden">
        Bước {step + 1}/{STEPS.length}: {STEPS[step]}
      </p>

      {step === 0 && <StepGen state={state} set={set} current={ctx.current.name} />}
      {step === 1 && <StepNewMembers state={state} set={set} existing={(appData?.members ?? []).map((m) => ({ email: m.email.toLowerCase(), alumni: m.status === 'alumni' }))} />}
      {step === 2 && <StepLeaving state={state} set={(p) => { set(p); setRolesSeeded(false); }} members={ctx.members} />}
      {step === 3 && <StepRoles state={state} update={setState} members={ctx.members} roles={roles} />}
      {step === 4 && <StepReview state={state} set={set} members={ctx.members} roles={roles} onDone={setResult} />}

      {step < 4 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-6px_16px_-8px_rgba(15,23,42,0.12)] md:sticky md:-mx-1 md:rounded-2xl md:border md:pb-3 md:shadow-[0_12px_32px_-8px_rgba(15,23,42,0.22)] dark:border-navy-700 dark:bg-navy-800">
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-4">
            <p className="min-w-0 flex-1 truncate text-sm text-slate-600 dark:text-slate-300" id="wizard-next-why">
              Bước {step + 1}/{STEPS.length}: {STEPS[step]}
              {!canNext && '. Nhập tên gen mới và ngày bắt đầu để sang bước tiếp'}
              {unheld > 0 && `. ${unheld} vai trò chưa có người`}
            </p>
            <div className="flex gap-2">
              <button onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0} className={`${ui.button.secondary} flex-1 md:flex-none`}>
                <ChevronLeft size={16} aria-hidden /> Quay lại
              </button>
              <button onClick={next} disabled={!canNext} aria-describedby={canNext ? undefined : 'wizard-next-why'} className={`${ui.button.primary} flex-[2] md:flex-none`}>
                Tiếp: {STEPS[step + 1]} <ChevronRight size={16} aria-hidden />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Newcomers' role sets survive a re-seed of step 4. */
function pickNew(roles: Record<PersonKey, number[]>, newMembers: WizardState['newMembers']): Record<PersonKey, number[]> {
  const out: Record<PersonKey, number[]> = {};
  for (const n of newMembers) {
    const k = keyOfEmail(n.email);
    if (roles[k]) out[k] = roles[k];
  }
  return out;
}

type StepProps = { state: WizardState; set: (p: Partial<WizardState>) => void };

function StepGen({ state, set, current }: StepProps & { current: string }) {
  const g = state.gen;
  return (
    <div className={CARD}>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        {current} sẽ được lưu trữ. Thành viên của {current} vẫn giữ gen gia nhập của mình.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className={ui.label}>Tên gen mới</span>
          <input value={g.name} onChange={(e) => set({ gen: { ...g, name: e.target.value } })} maxLength={40} className={INPUT} />
        </label>
        <label className="block">
          <span className={ui.label}>Nhiệm kỳ</span>
          <input value={g.term} onChange={(e) => set({ gen: { ...g, term: e.target.value } })} maxLength={40} placeholder="Ví dụ: 2027-2028" className={INPUT} />
        </label>
        <label className="block">
          <span className={ui.label}>Ngày bắt đầu</span>
          <input type="date" value={g.startedAt} onChange={(e) => set({ gen: { ...g, startedAt: e.target.value } })} className={INPUT} />
        </label>
      </div>
    </div>
  );
}

function StepNewMembers({ state, set, existing }: StepProps & { existing: Array<{ email: string; alumni: boolean }> }) {
  const [paste, setPaste] = useState('');
  const [invalid, setInvalid] = useState<string[]>([]);
  const [one, setOne] = useState({ fullName: '', email: '' });

  const add = (list: WizardState['newMembers']) => {
    const seen = new Set(state.newMembers.map((n) => n.email.toLowerCase()));
    const fresh = list.filter((n) => !seen.has(n.email.toLowerCase()) && seen.add(n.email.toLowerCase()));
    set({ newMembers: [...state.newMembers, ...fresh] });
  };

  const importPaste = () => {
    const r = parseMemberList(paste);
    add(r.members);
    setInvalid(r.invalid);
    setPaste(r.invalid.join('\n'));
  };

  return (
    <div className="space-y-4">
      <div className={CARD}>
        <label htmlFor="paste-members" className="block text-sm font-bold text-slate-700 dark:text-slate-200">
          Dán danh sách
        </label>
        <p className="text-xs text-slate-500 dark:text-slate-400">Mỗi dòng một người: "Họ tên, email". Copy thẳng từ Google Sheets cũng được.</p>
        <textarea id="paste-members" value={paste} onChange={(e) => setPaste(e.target.value)} rows={5} className={INPUT} placeholder={'Nguyễn Văn A, a@gmail.com\nTrần Thị B, b@gmail.com'} />
        {invalid.length > 0 && (
          <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
            {invalid.length} dòng chưa đọc được (còn lại trong ô trên để sửa).
          </p>
        )}
        <button onClick={importPaste} disabled={!paste.trim()} className="flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 text-xs font-bold text-white hover:bg-brand-800 disabled:opacity-40">
          <UserPlus size={14} /> Thêm vào danh sách
        </button>
      </div>

      <div className={CARD}>
        <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Thành viên mới ({state.newMembers.length})</p>
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <label>
            <span className="sr-only">Họ tên</span>
            <input value={one.fullName} onChange={(e) => setOne({ ...one, fullName: e.target.value })} placeholder="Họ tên" className={INPUT} />
          </label>
          <label>
            <span className="sr-only">Email</span>
            <input value={one.email} onChange={(e) => setOne({ ...one, email: e.target.value })} placeholder="Email" className={INPUT} />
          </label>
          <button
            onClick={() => {
              const r = parseMemberList(`${one.fullName}, ${one.email}`);
              if (r.members.length) {
                add(r.members);
                setOne({ fullName: '', email: '' });
              }
            }}
            aria-label="Thêm một người"
            className="flex items-center justify-center rounded-xl bg-slate-100 px-3 text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200"
          >
            <Plus size={16} />
          </button>
        </div>
        <ul className="divide-y divide-slate-100 dark:divide-navy-700/60">
          {state.newMembers.map((n, i) => {
            const clash = existing.find((e) => e.email === n.email.toLowerCase());
            return (
              <li key={n.email} className="flex items-center justify-between gap-2 py-2" data-testid="new-member-row">
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-700 dark:text-slate-100">{n.fullName}</span>
                  <span className={`block text-xs ${clash ? 'text-rose-600' : 'text-slate-500 dark:text-slate-400'}`}>
                    {n.email}
                    {clash ? (clash.alumni ? ' (là cựu thành viên: kích hoạt lại thay vì thêm mới)' : ' (đã là thành viên)') : ''}
                  </span>
                </span>
                <button onClick={() => set({ newMembers: state.newMembers.filter((_, k) => k !== i) })} aria-label={`Bỏ ${n.fullName}`} className="rounded-lg p-2 text-slate-500 dark:text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
                  <Trash2 size={15} />
                </button>
              </li>
            );
          })}
          {state.newMembers.length === 0 && <li className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">Chưa có ai. Có thể bỏ qua nếu gen này không tuyển.</li>}
        </ul>
      </div>
    </div>
  );
}

function StepLeaving({ state, set, members }: StepProps & { members: NonNullable<ReturnType<typeof useHandoverContext>['data']>['members'] }) {
  const toggle = (id: string) => {
    const next = { ...state.leaving };
    if (id in next) delete next[id];
    else next[id] = '';
    set({ leaving: next });
  };
  const leavingCount = Object.keys(state.leaving).length;
  return (
    <div className={CARD}>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Mặc định mọi người ở lại. Đánh dấu người rời CLB: họ thành <strong>cựu thành viên</strong>, mất mọi vai trò, nhưng vẫn đăng nhập được để thanh toán và nhận tiền còn dở.
      </p>
      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
        {members.length - leavingCount} ở lại, {leavingCount} rời đi
      </p>
      <ul className="space-y-2">
        {members.map((m) => {
          const leaving = m.memberId in state.leaving;
          const s = m.standing;
          return (
            <li key={m.memberId} data-testid="stay-row" className={`rounded-xl border p-3 ${leaving ? 'border-amber-300 bg-amber-50/60 dark:border-amber-500/40 dark:bg-amber-500/10' : 'border-slate-200 dark:border-navy-700'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-700 dark:text-slate-100">{m.fullName}</span>
                  <span className="flex flex-wrap gap-x-3 text-xs text-slate-500 dark:text-slate-400">
                    {m.genName && <span>{m.genName}</span>}
                    {s.owes > 0 && <span className="text-rose-600 dark:text-rose-400">cần thanh toán {vnd(s.owes)}</span>}
                    {s.owed > 0 && <span className="text-emerald-700 dark:text-emerald-400">chưa được thanh toán {vnd(s.owed)}</span>}
                  </span>
                </span>
                <button
                  onClick={() => toggle(m.memberId)}
                  aria-pressed={leaving}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${leaving ? 'bg-amber-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200'}`}
                >
                  <LogOut size={13} /> {leaving ? 'Rời đi' : 'Ở lại'}
                </button>
              </div>
              {leaving && (
                <label className="mt-2 block">
                  <span className="sr-only">Lý do rời của {m.fullName}</span>
                  <input
                    value={state.leaving[m.memberId]}
                    onChange={(e) => set({ leaving: { ...state.leaving, [m.memberId]: e.target.value } })}
                    maxLength={200}
                    placeholder="Lý do (không bắt buộc): tốt nghiệp, du học…"
                    className={INPUT}
                  />
                </label>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function StepRoles({
  state, update, members, roles,
}: {
  state: WizardState;
  update: (fn: (s: WizardState) => WizardState) => void;
  members: NonNullable<ReturnType<typeof useHandoverContext>['data']>['members'];
  roles: RoleSummary[];
}) {
  const people = useMemo(() => peopleInNewGen(members, state.leaving, state.newMembers), [members, state.leaving, state.newMembers]);
  const nameOf = new Map(people.map((p) => [p.key, p.name]));
  const holdersOf = (roleId: number) => people.filter((p) => (state.roles[p.key] ?? []).includes(roleId));
  // Always from the latest state, never from this render's copy.
  const setHolder = (key: PersonKey, roleId: number, on: boolean) =>
    update((s) => {
      const cur = s.roles[key] ?? [];
      return { ...s, roles: { ...s.roles, [key]: on ? [...new Set([...cur, roleId])] : cur.filter((r) => r !== roleId) } };
    });

  return (
    // One card, as drawn (Plan BF): its title and rule over a line, then a tile per role with who
    // held it, who will, and adding someone at its right.
    <section aria-labelledby="roles-step" className="overflow-hidden rounded-2xl border border-slate-100 bg-white dark:border-navy-700 dark:bg-navy-800">
      <div className="border-b border-slate-100 px-5 py-4 dark:border-navy-700">
        <h3 id="roles-step" className="text-sm font-bold text-slate-800 dark:text-slate-100">Chuyển giao vai trò</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">Người mới (chưa có mật khẩu) giữ vai trò được, nhưng phải còn ít nhất một người cũ giữ Quản trị viên.</p>
      </div>
      <div className="space-y-3 p-5">
      {roles.map((r) => {
        const holders = holdersOf(r.id);
        const candidates = people.filter((p) => !holders.some((h) => h.key === p.key));
        const previous = members.filter((m) => m.roleIds.includes(r.id)).map((m) => m.fullName);
        return (
          <div key={r.id} className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-navy-700" data-testid={`role-step-${r.name}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-sm font-bold text-slate-800 dark:text-slate-100">
                  {r.isSystem && <ShieldCheck size={15} className="text-amber-600" aria-hidden />} {r.name}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{previous.length ? `Gen hiện tại: ${previous.join(', ')}` : 'Gen hiện tại: chưa ai giữ'}</p>
              </div>
              {candidates.length > 0 && (
                <label className="relative block">
                  <span className="sr-only">Thêm người giữ {r.name}</span>
                  <Plus size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-600 dark:text-slate-300" />
                  <select value="" onChange={(e) => e.target.value && setHolder(e.target.value as PersonKey, r.id, true)} className="min-h-9 cursor-pointer appearance-none rounded-xl border-0 bg-slate-100 py-1.5 pl-8 pr-3 text-sm font-bold text-slate-700 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600">
                    <option value="">Thêm người giữ vai trò này</option>
                    {candidates.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.name}
                        {p.isNew ? ' (thành viên mới)' : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {holders.map((h) => (
                <span key={h.key} className="inline-flex h-8 items-center gap-1 rounded-full border border-brand-200 bg-brand-50 pl-3 pr-1.5 text-sm font-semibold text-brand-700 dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-300">
                  {nameOf.get(h.key)}
                  {h.isNew && <span className="text-xs font-normal">(mới)</span>}
                  <button onClick={() => setHolder(h.key, r.id, false)} aria-label={`Bỏ ${h.name} khỏi ${r.name}`} className="rounded-full p-0.5 hover:bg-brand-100 dark:hover:bg-brand-500/25">
                    <X size={14} />
                  </button>
                </span>
              ))}
              {holders.length === 0 && (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-700 dark:text-amber-400">
                  <AlertTriangle size={15} aria-hidden /> Chưa có ai giữ ở gen mới
                </span>
              )}
            </div>
          </div>
        );
      })}
      </div>
    </section>
  );
}

function StepReview({
  state, set, members, roles, onDone,
}: StepProps & { members: NonNullable<ReturnType<typeof useHandoverContext>['data']>['members']; roles: RoleSummary[]; onDone: (r: HandoverResult) => void }) {
  const preview = usePreviewHandover();
  const start = useStartNewGeneration();
  const confirm = useConfirm();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const [report, setReport] = useState<HandoverPreview | null>(null);
  const plan = useMemo(() => buildPlan(state, members), [state, members]);
  const planKey = JSON.stringify({ ...plan, welcome: '', sendInvites: false });

  // Re-check with the server whenever the plan itself changes.
  useEffect(() => {
    preview.mutateAsync(plan).then(setReport, (e) => !handleAuthError(e) && toast.error(friendlyError(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- planKey stands for the plan: re-checked when it changes, not on each render
  }, [planKey]);

  const roleName = new Map(roles.map((r) => [r.id, r.name]));
  const go = async () => {
    const ok = await confirm(
      `Chuyển sang ${state.gen.name}? Thêm ${plan.newMembers.length} người mới, ${plan.leaving.length} người thành cựu thành viên. Không hoàn tác bằng một nút được.`,
      { title: 'Xác nhận chuyển gen', confirmText: 'Chuyển gen' },
    );
    if (!ok) return;
    try {
      onDone(await start.mutateAsync(plan));
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <div className="space-y-4">
      <div className={CARD}>
        <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{state.gen.name}{state.gen.term ? ` (${state.gen.term})` : ''}</p>
        {report && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="review-summary">
            {[
              ['Thành viên mới', report.summary.newMembers],
              ['Ở lại', report.summary.staying],
              ['Rời đi', report.summary.leaving],
              ['Thay đổi vai trò', report.summary.roleChanges],
            ].map(([label, n]) => (
              <div key={label} className="rounded-xl bg-slate-50 p-3 dark:bg-navy-900">
                <p className="text-xl font-bold text-slate-800 dark:text-slate-100">{n}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
              </div>
            ))}
          </div>
        )}
        {plan.roles.length > 0 && (
          <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
            {plan.roles.map((r) => (
              <li key={r.memberId ?? r.email}>
                {r.memberId ? members.find((m) => m.memberId === r.memberId)?.fullName : state.newMembers.find((n) => n.email.toLowerCase() === r.email)?.fullName}:{' '}
                {r.roleIds.length ? r.roleIds.map((id) => roleName.get(id)).join(', ') : 'không giữ vai trò nào'}
              </li>
            ))}
          </ul>
        )}
      </div>

      {preview.isPending && !report && <Loader2 size={20} className="mx-auto animate-spin text-brand-700 dark:text-brand-300" />}
      {report && report.errors.length > 0 && (
        <div className="space-y-1 rounded-2xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-500/30 dark:bg-rose-500/10" data-testid="review-errors">
          <p className="text-sm font-bold text-rose-700 dark:text-rose-300">Cần sửa trước khi chuyển gen</p>
          {report.errors.map((e, i) => (
            <p key={i} className="flex gap-2 text-xs text-rose-700 dark:text-rose-300">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {e.message}
            </p>
          ))}
        </div>
      )}
      {report && report.warnings.length > 0 && (
        <div className="space-y-1 rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-500/10" data-testid="review-warnings">
          <p className="text-sm font-bold text-amber-700 dark:text-amber-300">Lưu ý</p>
          {report.warnings.map((w, i) => (
            <p key={i} className="flex gap-2 text-xs text-amber-700 dark:text-amber-300">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {w.message}
            </p>
          ))}
        </div>
      )}

      <div className={CARD}>
        <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
          <input type="checkbox" checked={state.sendInvites} onChange={(e) => set({ sendInvites: e.target.checked })} />
          Gửi email mời đặt mật khẩu cho {state.newMembers.length} thành viên mới
        </label>
        <label className="block">
          <span className={ui.label}>Lời chào gửi cả CLB (không bắt buộc)</span>
          <textarea value={state.welcome} onChange={(e) => set({ welcome: e.target.value })} rows={3} maxLength={1000} className={INPUT} />
        </label>
      </div>

      <button
        onClick={() => void go()}
        disabled={!report || report.errors.length > 0 || start.isPending}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 min-h-11 py-2 text-sm font-bold text-white hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:opacity-40"
      >
        {start.isPending ? <Loader2 size={16} className="animate-spin" /> : <GitBranch size={16} />} Chuyển sang {state.gen.name}
      </button>
    </div>
  );
}

function Done({ result }: { result: HandoverResult }) {
  return (
    <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-emerald-200 bg-white p-6 text-center dark:border-emerald-500/30 dark:bg-navy-800" data-testid="handover-done">
      <CheckCircle2 size={40} className="mx-auto text-emerald-700 dark:text-emerald-400" />
      <p className="text-lg font-bold text-slate-800 dark:text-slate-100">Đã chuyển sang {result.generation.name}</p>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        {result.created} thành viên mới, {result.leftCount} cựu thành viên, {result.roleChanges} thay đổi vai trò
        {result.invitesSent + result.invitesFailed > 0 && `. Đã gửi ${result.invitesSent} lời mời${result.invitesFailed ? `, ${result.invitesFailed} lỗi` : ''}`}
      </p>
      <div className="flex justify-center gap-2">
        <Link to={paths.generations} className="rounded-xl bg-slate-100 px-4 min-h-11 py-2 text-sm font-bold text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200">
          Gen & bàn giao
        </Link>
        <Link to={`${paths.settings}?tab=members`} className="rounded-xl bg-brand-700 px-4 min-h-11 py-2 text-sm font-bold text-white hover:bg-brand-800">
          Xem thành viên
        </Link>
      </div>
    </div>
  );
}
