import { friendlyError, type Member } from '@hbac/contract';
import { CheckCircle, GraduationCap, KeyRound, Loader2, Lock, Mail, ShieldCheck, Tag, Tags, UserMinus, Users, UsersRound, X, XCircle } from 'lucide-react';
import { useState } from 'react';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAppData, useMemberAdmin, useRoles, useTeamAdmin } from '../../services/queries';
import { useModal } from '../../hooks/use-modal';

interface Outcome {
  fullName: string;
  error: string;
}

interface Run {
  title: string;
  total: number;
  done: number;
  failures: Outcome[];
  skipped: string[];
  running: boolean;
}

/** Password-reset mails go 15 to a call (the server's round size). */
const RESET_ROUND = 15;

/**
 * Acting on several members at once (Plan AG). Every member goes through the
 * same action and the same server rules as acting on one (the escalation
 * guard, the last administrator), one at a time; a refusal is listed with its
 * reason and never stops the others.
 */
export function MemberBulkBar({ selected, onClear }: { selected: Member[]; onClear: () => void }) {
  const { member: me, can } = useAuth();
  const admin = useMemberAdmin();
  const confirm = useConfirm();
  const toast = useToast();
  const [rolePick, setRolePick] = useState<'add' | 'remove' | null>(null);
  const [teamPick, setTeamPick] = useState(false);
  const teamAdmin = useTeamAdmin();
  const [run, setRun] = useState<Run | null>(null);
  const busy = run?.running ?? false;

  const n = selected.length;
  const notMe = selected.filter((m) => m.memberId !== me?.memberId);
  const meSelected = notMe.length < n;
  const lockable = notMe.filter((m) => m.active);
  const unlockable = selected.filter((m) => !m.active);
  const leavers = notMe.filter((m) => m.status === 'active');

  const start = (title: string, total: number, skipped: string[]) =>
    setRun({ title, total, done: 0, failures: [], skipped, running: true });
  const tick = (failure?: Outcome) =>
    setRun((r) => (r ? { ...r, done: r.done + 1, failures: failure ? [...r.failures, failure] : r.failures } : r));
  const finish = async () => {
    await admin.refresh();
    setRun((r) => (r ? { ...r, running: false } : r));
  };

  /** One member at a time through `each`; failures are kept with their reason. */
  const runEach = async (title: string, targets: Member[], skipped: string[], each: (m: Member) => Promise<unknown>) => {
    start(title, targets.length, skipped);
    for (const m of targets) {
      try {
        await each(m);
        tick();
      } catch (e) {
        tick({ fullName: m.fullName, error: friendlyError(e) });
      }
    }
    await finish();
  };

  const sendResets = async () => {
    const targets = selected.filter((m) => m.active && m.email);
    const skipped = selected.filter((m) => !m.active || !m.email).map((m) => `${m.fullName} (${m.active ? 'chưa có mail' : 'đang bị khoá'})`);
    if (targets.length === 0) return toast.error('Không ai trong số đã chọn nhận được mail (bị khoá hoặc chưa có mail).');
    const ok = await confirm(
      `Gửi mail đặt lại mật khẩu cho ${targets.length} người? Mỗi người nhận một link để đặt mật khẩu mới, dùng được một lần trong 15 phút.` +
        (skipped.length ? ` Bỏ qua ${skipped.length} người bị khoá hoặc chưa có mail.` : ''),
      { title: 'Gửi mail đặt lại mật khẩu', confirmText: `Gửi ${targets.length} mail` },
    );
    if (!ok) return;
    start('Gửi mail đặt lại mật khẩu', targets.length, skipped);
    const byId = new Map(targets.map((m) => [m.memberId, m.fullName]));
    for (let i = 0; i < targets.length; i += RESET_ROUND) {
      const round = targets.slice(i, i + RESET_ROUND);
      try {
        const r = await admin.sendResetLinks(round.map((m) => m.memberId));
        for (const x of r.results) tick(x.ok ? undefined : { fullName: byId.get(x.memberId) ?? x.memberId, error: x.error ?? 'Không gửi được' });
        if (r.quotaHit) {
          for (const m of targets.slice(i + RESET_ROUND)) tick({ fullName: m.fullName, error: 'Chưa gửi: hết hạn mức gửi mail.' });
          break;
        }
      } catch (e) {
        for (const m of round) tick({ fullName: m.fullName, error: friendlyError(e) });
      }
    }
    await finish();
  };

  const makeAlumni = async () => {
    if (leavers.length === 0) return toast.info('Những người đã chọn đều đã là cựu thành viên.');
    const ok = await confirm(
      `Chuyển ${leavers.length} người thành cựu thành viên? Họ mất mọi vai trò, rời mọi dự án và task chưa xong; vẫn đăng nhập được để thanh toán khoản còn dở.` +
        (meSelected ? ' Bạn không nằm trong số này.' : ''),
      { title: 'Chuyển thành cựu thành viên', danger: true, confirmText: `Chuyển ${leavers.length} người` },
    );
    if (!ok) return;
    await runEach('Chuyển thành cựu thành viên', leavers, meSelected ? ['Bạn (không tự chuyển mình)'] : [], (m) => admin.setStatus(m.memberId, 'alumni'));
  };

  const lock = async () => {
    if (lockable.length === 0) return toast.info('Không có tài khoản nào để khoá.');
    const ok = await confirm(
      `Khoá ${lockable.length} tài khoản? Họ không đăng nhập được nữa, kể cả để trả nợ.` + (meSelected ? ' Bạn không nằm trong số này.' : ''),
      { title: 'Khoá tài khoản', danger: true, confirmText: `Khoá ${lockable.length}` },
    );
    if (!ok) return;
    await runEach('Khoá tài khoản', lockable, meSelected ? ['Bạn (không tự khoá mình)'] : [], (m) => admin.setActive(m.memberId, false));
  };

  const unlock = async () => {
    const ok = await confirm(`Mở khoá ${unlockable.length} tài khoản?`, { title: 'Mở khoá tài khoản', confirmText: `Mở khoá ${unlockable.length}` });
    if (!ok) return;
    await runEach('Mở khoá tài khoản', unlockable, [], (m) => admin.setActive(m.memberId, true));
  };

  const applyRole = async (mode: 'add' | 'remove', roleId: number, roleName: string) => {
    setRolePick(null);
    // Alumni hold no roles, so adding skips them; removing only touches those who hold it.
    const targets = mode === 'add'
      ? selected.filter((m) => m.status === 'active' && !m.roles.some((r) => r.id === roleId))
      : selected.filter((m) => m.roles.some((r) => r.id === roleId));
    if (targets.length === 0) return toast.info(mode === 'add' ? `Mọi người đã chọn đều đã có vai trò ${roleName} hoặc là cựu thành viên.` : `Không ai trong số đã chọn giữ vai trò ${roleName}.`);
    const title = mode === 'add' ? `Thêm vai trò ${roleName}` : `Gỡ vai trò ${roleName}`;
    await runEach(title, targets, [], (m) => {
      const ids = m.roles.map((r) => r.id);
      return admin.setRoles(m.memberId, mode === 'add' ? [...ids, roleId] : ids.filter((id) => id !== roleId));
    });
  };

  /**
   * Into one Ban, or out of any (Plan AL): one call for everyone, since a move
   * checks no permission of the person moved. Alumni are left out by the server.
   */
  const applyTeam = async (teamId: number | null, teamName: string) => {
    setTeamPick(false);
    const targets = teamId === null ? selected.filter((m) => m.teamId !== null) : selected.filter((m) => m.teamId !== teamId);
    if (targets.length === 0) return toast.info(teamId === null ? 'Không ai trong số đã chọn đang ở ban nào.' : `Mọi người đã chọn đều đã ở ban ${teamName}.`);
    const title = teamId === null ? 'Bỏ khỏi ban' : `Chuyển vào ban ${teamName}`;
    start(title, targets.length, []);
    try {
      const r = await teamAdmin.move(targets.map((m) => m.memberId), teamId);
      setRun((x) => (x ? { ...x, done: x.total, skipped: r.skipped } : x));
    } catch (e) {
      setRun((x) => (x ? { ...x, done: x.total, failures: targets.map((m) => ({ fullName: m.fullName, error: friendlyError(e) })) } : x));
    }
    await finish();
  };

  // The same list twice: in a row on wider screens, in a sheet on phones (a row there hides most of it off-screen).
  const actions: Array<{ key: string; icon: typeof Tag; label: string; onClick: () => void; danger?: boolean }> = [
    { key: 'add-role', icon: ShieldCheck, label: 'Thêm vai trò', onClick: () => setRolePick('add') },
    { key: 'remove-role', icon: Tags, label: 'Gỡ vai trò', onClick: () => setRolePick('remove') },
    ...(can('teams.manage')
      ? [
          { key: 'team', icon: Users, label: 'Chuyển vào ban…', onClick: () => setTeamPick(true) },
          { key: 'no-team', icon: UserMinus, label: 'Bỏ khỏi ban', onClick: () => void applyTeam(null, '') },
        ]
      : []),
    ...(can('members.resetPassword') ? [{ key: 'reset', icon: Mail, label: 'Gửi link đặt lại mật khẩu', onClick: () => void sendResets() }] : []),
    { key: 'alumni', icon: GraduationCap, label: 'Chuyển thành cựu TV', onClick: () => void makeAlumni() },
    ...(unlockable.length > 0 ? [{ key: 'unlock', icon: CheckCircle, label: 'Mở khoá', onClick: () => void unlock() }] : []),
    { key: 'lock', icon: Lock, label: 'Khoá', onClick: () => void lock(), danger: true },
  ];
  // As drawn (Plan BF): four on the bar, the rest under "Thêm".
  const onBar = new Set(['add-role', 'team', 'reset', 'lock']);
  const [sheet, setSheet] = useState(false);
  const sheetRef = useModal<HTMLDivElement>(() => setSheet(false), sheet);
  // On navy (as drawn, Plan BD): light buttons on the dark bar, what is selected stands out from the page.
  const button = 'inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-white/10 px-2.5 text-sm font-bold text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 disabled:opacity-60 sm:min-h-9';
  return (
    <>
      {/* Under the filters as a navy band from xl, as drawn (Plan BF); below it a bar that sticks to
          the bottom of the screen while the list is in view, inside the content: never over the sidebar. */}
      <div className="sticky bottom-20 z-30 flex justify-center px-3 md:bottom-4 xl:static xl:block xl:px-0" data-testid="bulk-bar">
        <div className="flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-navy-800 bg-navy-900 p-2 text-white shadow-xl xl:justify-start xl:rounded-none xl:border-0 xl:px-5 xl:py-2.5 xl:shadow-none dark:border-navy-600 dark:bg-navy-950">
          <span className="whitespace-nowrap px-2 text-sm font-bold text-white xl:pl-0">Đã chọn {n}</span>
          <span aria-hidden className="hidden text-white/40 lg:inline">|</span>
          {actions.filter((a) => onBar.has(a.key)).map((a) => (
            <button key={a.key} type="button" onClick={a.onClick} disabled={busy} className={`${button} hidden lg:inline-flex`}>
              <a.icon size={16} aria-hidden /> {a.label}
            </button>
          ))}
          {actions.some((a) => !onBar.has(a.key)) && (
            <button type="button" onClick={() => setSheet(true)} disabled={busy} className={`${button} hidden lg:inline-flex`}>
              Thêm…
            </button>
          )}
          <button type="button" onClick={() => setSheet(true)} disabled={busy} className={`${button} !bg-white !text-navy-900 lg:hidden`}>
            Thao tác
          </button>
          <button type="button" onClick={onClear} title="Bỏ chọn" aria-label="Bỏ chọn" className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 sm:h-9 sm:w-9 xl:ml-auto">
            <X size={16} />
          </button>
        </div>
      </div>
      {sheet && (
        <div className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:items-center sm:p-4">
          <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={() => setSheet(false)} />
          <div ref={sheetRef} role="dialog" aria-modal="true" aria-label={`Thao tác với ${n} người`} className="modal-in relative w-full max-w-sm rounded-t-3xl bg-white p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-2xl dark:bg-navy-800 sm:rounded-3xl">
            <p className="border-b border-slate-100 px-3 py-3 font-bold text-slate-800 dark:border-navy-700 dark:text-slate-100">Thao tác với {n} người đã chọn</p>
            <div className="space-y-0.5 p-1">
              {actions.map((a) => (
                <button
                  key={a.key}
                  type="button"
                  onClick={() => {
                    setSheet(false);
                    a.onClick();
                  }}
                  className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors ${a.danger ? 'text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-navy-700'}`}
                >
                  <a.icon size={16} /> {a.label}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setSheet(false)} className={`${ui.button.secondary} mt-1 w-full`}>
              Đóng
            </button>
          </div>
        </div>
      )}

      {teamPick && <TeamPickSheet count={n} onClose={() => setTeamPick(false)} onPick={(id, name) => void applyTeam(id, name)} />}
      {rolePick && <RolePickSheet mode={rolePick} onClose={() => setRolePick(null)} onPick={(id, name) => void applyRole(rolePick, id, name)} count={n} />}
      {run && <RunDialog run={run} onClose={() => { setRun(null); if (run.failures.length === 0) onClear(); }} />}
    </>
  );
}

function RolePickSheet({ mode, count, onPick, onClose }: { mode: 'add' | 'remove'; count: number; onPick: (id: number, name: string) => void; onClose: () => void }) {
  const dialogRef = useModal<HTMLDivElement>(onClose);
  const { data: roles, isPending } = useRoles();
  const [picked, setPicked] = useState<number | null>(null);
  const role = roles?.find((r) => r.id === picked);
  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={onClose} />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={mode === 'add' ? 'Thêm vai trò' : 'Gỡ vai trò'} className="modal-in relative w-full max-w-sm space-y-3 rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl dark:bg-navy-800 sm:rounded-3xl">
        <p className="font-bold text-slate-800 dark:text-slate-100">{mode === 'add' ? `Thêm vai trò cho ${count} người` : `Gỡ vai trò khỏi ${count} người`}</p>
        {isPending ? (
          <Loader2 size={20} className="mx-auto animate-spin text-brand-700 dark:text-brand-300" />
        ) : (
          <div className="max-h-72 space-y-1 overflow-y-auto" role="radiogroup">
            {(roles ?? []).map((r) => (
              <label key={r.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 hover:bg-slate-50 dark:hover:bg-navy-700">
                <input type="radio" name="bulk-role" checked={picked === r.id} onChange={() => setPicked(r.id)} />
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{r.name}</span>
              </label>
            ))}
          </div>
        )}
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {mode === 'add' ? 'Cựu thành viên không giữ vai trò nên được bỏ qua.' : 'Vai trò mà bạn không có đủ quyền để gỡ sẽ bị từ chối, từng người.'}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} className={ui.button.secondary}>Huỷ</button>
          <button type="button" disabled={!role} onClick={() => role && onPick(role.id, role.name)} className={mode === 'add' ? ui.button.primary : ui.button.danger}>
            {mode === 'add' ? 'Thêm' : 'Gỡ'}
          </button>
        </div>
      </div>
    </div>
  );
}

function TeamPickSheet({ count, onPick, onClose }: { count: number; onPick: (id: number, name: string) => void; onClose: () => void }) {
  const dialogRef = useModal<HTMLDivElement>(onClose);
  const teams = (useAppData().data?.teams ?? []).filter((t) => !t.archivedAt);
  const [picked, setPicked] = useState<number | null>(null);
  const team = teams.find((t) => t.id === picked);
  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={onClose} />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Chuyển vào ban" className="modal-in relative w-full max-w-sm space-y-3 rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl dark:bg-navy-800 sm:rounded-3xl">
        <p className="font-bold text-slate-800 dark:text-slate-100">Chuyển {count} người vào ban</p>
        <div className="max-h-72 space-y-1 overflow-y-auto" role="radiogroup">
          {teams.map((t) => (
            <label key={t.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 hover:bg-slate-50 dark:hover:bg-navy-700">
              <input type="radio" name="bulk-team" checked={picked === t.id} onChange={() => setPicked(t.id)} />
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{t.name}</span>
            </label>
          ))}
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">Mỗi người một ban: ai đang ở ban khác sẽ được chuyển sang. Cựu thành viên được bỏ qua. Ban không đổi quyền của ai.</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} className={ui.button.secondary}>Huỷ</button>
          <button type="button" disabled={!team} onClick={() => team && onPick(team.id, team.name)} className={ui.button.primary}>Chuyển</button>
        </div>
      </div>
    </div>
  );
}

function RunDialog({ run, onClose }: { run: Run; onClose: () => void }) {
  const dialogRef = useModal<HTMLDivElement>(run.running ? undefined : onClose);
  const ok = run.done - run.failures.length;
  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={run.running ? undefined : onClose} />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={run.title} aria-busy={run.running} className="modal-in relative w-full max-w-md space-y-3 rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl dark:bg-navy-800 sm:rounded-3xl" data-testid="bulk-run">
        <p className="font-bold text-slate-800 dark:text-slate-100">{run.title}</p>
        <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-navy-700">
          <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${run.total ? (run.done / run.total) * 100 : 100}%` }} />
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300" aria-live="polite">
          {run.running ? `Đang làm ${run.done}/${run.total}…` : `Xong: ${ok}/${run.total} thành công${run.failures.length ? `, ${run.failures.length} không được` : ''}.`}
        </p>
        {run.skipped.length > 0 && <p className="text-xs text-slate-500 dark:text-slate-400">Bỏ qua: {run.skipped.join(', ')}</p>}
        {run.failures.length > 0 && (
          <ul className="max-h-60 space-y-1 overflow-y-auto rounded-xl bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-300" data-testid="bulk-failures">
            {run.failures.map((f, i) => (
              <li key={i}>
                <strong>{f.fullName}</strong>: {f.error}
              </li>
            ))}
          </ul>
        )}
        <button type="button" onClick={onClose} disabled={run.running} className={`${ui.button.secondary} w-full`}>
          {run.running ? <Loader2 size={16} className="animate-spin" /> : null} Đóng
        </button>
      </div>
    </div>
  );
}
