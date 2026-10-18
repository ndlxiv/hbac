import { friendlyError, type Member, type Team } from '@hbac/contract';
import { Archive, ArchiveRestore, ArrowDown, ArrowUp, ChevronDown, Loader2, Pencil, Plus, Search, Trash2, UserPlus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Avatar } from '../../components/ui/Avatar';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { fold } from '../members/directory-filter';
import { useAppData, useTeamAdmin } from '../../services/queries';
import * as ui from '../../components/ui/styles';
import { MoreMenu } from '../../components/ui/MoreMenu';
import { useModal } from '../../hooks/use-modal';
import { SettingsCard } from './settings-ui';
import { SettingsActions } from './settings-actions';


/** null = closed, 'new' = creating, a team = editing it. */
type Editing = null | 'new' | Team;

/**
 * Ban (Plan AL, teams.manage): groups of members that features acting on many
 * people pick from (recipients, "Thêm cả ban", filters). A team grants no
 * permission; that is said on the screen too, so nobody expects it to.
 */
export function TeamsPanel() {
  const { data: appData, isPending } = useAppData();
  const admin = useTeamAdmin();
  const confirm = useConfirm();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const [editing, setEditing] = useState<Editing>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [adding, setAdding] = useState<Team | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const teams = appData?.teams ?? [];
  const members = appData?.members ?? [];
  const live = teams.filter((t) => !t.archivedAt);
  const archived = teams.filter((t) => t.archivedAt);
  const inTeam = (id: number) => members.filter((m) => m.teamId === id);

  const act = async (id: number, work: () => Promise<unknown>, done: string) => {
    setBusy(id);
    try {
      await work();
      toast.success(done);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  /** Swaps a team with its neighbour, then numbers the list 1, 2, 3… saving only the ones that changed. */
  const move = (t: Team, dir: -1 | 1) => {
    const i = live.findIndex((x) => x.id === t.id);
    if (!live[i + dir]) return;
    const order = [...live];
    [order[i], order[i + dir]] = [order[i + dir]!, order[i]!];
    const changes = order.map((x, k) => ({ x, n: k + 1 })).filter(({ x, n }) => x.sortOrder !== n);
    void act(t.id, async () => {
      for (const { x, n } of changes) await admin.update(x.id, { name: x.name, description: x.description, sortOrder: n });
    }, 'Đã đổi thứ tự');
  };

  const archive = async (t: Team, on: boolean) => {
    if (on && !(await confirm(`Lưu trữ ban "${t.name}"? Ban không nhận thêm người và không còn trong các danh sách chọn; ${t.memberCount} người đang ở ban vẫn giữ nguyên.`, { title: 'Lưu trữ ban', confirmText: 'Lưu trữ' }))) return;
    void act(t.id, () => admin.archive(t.id, on), on ? 'Đã lưu trữ ban' : 'Đã mở lại ban');
  };

  const remove = async (t: Team) => {
    if (!(await confirm(`Xoá ban "${t.name}"? Chỉ xoá được ban chưa từng có ai.`, { title: 'Xoá ban', danger: true, confirmText: 'Xoá' }))) return;
    void act(t.id, () => admin.remove(t.id), 'Đã xoá ban');
  };

  const takeOut = async (t: Team, m: Member) => {
    if (!(await confirm(`Bỏ ${m.fullName} khỏi ban "${t.name}"?`, { title: 'Bỏ khỏi ban', confirmText: 'Bỏ khỏi ban' }))) return;
    void act(t.id, () => admin.move([m.memberId], null), `Đã bỏ ${m.fullName} khỏi ban`);
  };

  const row = (t: Team, i: number, list: Team[]) => {
    const people = inTeam(t.id);
    const expanded = open === t.id;
    const panel = `team-people-${t.id}`;
    return (
      <li key={t.id} data-testid="team-row" className="border-b border-slate-100 last:border-b-0 dark:border-navy-700">
        <div className="relative grid gap-2.5 px-5 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,15rem)_44px] md:items-center md:gap-4">
          {/* The name opens the people in the ban, as before: who is in it, take one out, add more. */}
          <button
            type="button"
            onClick={() => setOpen(expanded ? null : t.id)}
            aria-expanded={expanded}
            aria-controls={panel}
            className="-mx-2 -my-1 flex min-h-11 min-w-0 items-center gap-2 rounded-lg px-2 py-1 pr-12 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 md:pr-2 dark:focus-visible:ring-brand-400"
          >
            <ChevronDown size={16} aria-hidden className={`shrink-0 text-slate-500 transition-transform dark:text-slate-400 ${expanded ? '' : '-rotate-90'}`} />
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.name}
                {t.archivedAt && (
                  <span className="inline-flex h-[22px] items-center rounded-full bg-slate-100 px-2 text-xs font-semibold text-slate-600 dark:bg-navy-700 dark:text-slate-300">Đã lưu trữ</span>
                )}
              </span>
              {t.description && <span className="mt-0.5 block text-[13px] text-slate-500 dark:text-slate-400">{t.description}</span>}
            </span>
          </button>
          <div className="flex items-center gap-2.5 pl-6 md:pl-0">
            {t.memberCount === 0 ? (
              <span className="text-sm text-slate-500 dark:text-slate-400">Chưa có ai trong ban</span>
            ) : (
              <>
                {people.length > 0 && (
                  <span className="flex shrink-0" aria-hidden>
                    {people.slice(0, 4).map((m, k) => (
                      <Avatar
                        key={m.memberId}
                        name={m.fullName}
                        url={m.avatarUrl}
                        className={`h-7 w-7 text-xs ring-2 ring-white dark:ring-navy-800 ${k > 0 ? '-ml-2' : ''}`}
                      />
                    ))}
                  </span>
                )}
                <span className="text-sm tabular-nums text-slate-700 dark:text-slate-200">{t.memberCount} người</span>
              </>
            )}
          </div>
          <div className="absolute right-3 top-3 md:static md:justify-self-end">
            <MoreMenu
              label={`Thao tác với ban ${t.name}`}
              items={[
                ...(t.archivedAt
                  ? []
                  : [
                      { label: 'Sửa', icon: Pencil, onClick: () => setEditing(t) },
                      { label: 'Thêm người vào ban', icon: UserPlus, onClick: () => setAdding(t) },
                      { label: 'Đưa lên', icon: ArrowUp, onClick: () => move(t, -1), disabled: i === 0 || busy !== null },
                      { label: 'Đưa xuống', icon: ArrowDown, onClick: () => move(t, 1), disabled: i === list.length - 1 || busy !== null },
                    ]),
                t.archivedAt
                  ? { label: 'Mở lại', icon: ArchiveRestore, onClick: () => void archive(t, false), disabled: busy !== null }
                  : { label: 'Lưu trữ', icon: Archive, onClick: () => void archive(t, true), disabled: busy !== null },
                ...(t.memberCount === 0 ? [{ label: 'Xoá ban', icon: Trash2, onClick: () => void remove(t), danger: true, disabled: busy !== null }] : []),
              ]}
            />
          </div>
        </div>
        {expanded && (
          <div id={panel} className="space-y-3 border-t border-slate-100 bg-slate-50 px-5 py-4 dark:border-navy-700 dark:bg-navy-900/40">
            {people.length === 0 ? (
              <p className="text-[13px] text-slate-500 dark:text-slate-400">Chưa có ai trong ban.</p>
            ) : (
              <ul className="flex flex-wrap gap-2" data-testid="team-members">
                {people.map((m) => (
                  <li key={m.memberId} className="flex h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-white pl-1 pr-1 text-[13px] font-medium text-slate-700 dark:border-navy-600 dark:bg-navy-800 dark:text-slate-200">
                    <Avatar name={m.fullName} url={m.avatarUrl} className="h-6 w-6 text-xs" />
                    <span className={t.archivedAt ? 'pr-2' : ''}>{m.fullName}</span>
                    {!t.archivedAt && (
                      <button type="button" onClick={() => void takeOut(t, m)} aria-label={`Bỏ ${m.fullName} khỏi ban`} className="grid h-6 w-6 place-items-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:text-slate-400 dark:hover:bg-navy-700 dark:hover:text-slate-200 dark:focus-visible:ring-brand-400">
                        <X size={14} aria-hidden />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {!t.archivedAt && (
              <button type="button" onClick={() => setAdding(t)} className={ui.button.secondarySm}>
                <UserPlus size={16} aria-hidden /> Thêm người vào ban
              </button>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <>
      <SettingsActions>
        <button type="button" onClick={() => setEditing('new')} className={ui.button.primarySm}>
          <Plus size={16} aria-hidden /> Tạo ban
        </button>
      </SettingsActions>

      {/* One row per ban, as drawn (Plan BJ): name and what it is for, who is in it, ⋯. */}
      <SettingsCard label="Danh sách ban">
        {isPending ? (
          <p className="flex items-center gap-2 px-5 py-6 text-sm text-slate-500 dark:text-slate-400">
            <Loader2 size={16} className="animate-spin" aria-hidden /> Đang tải danh sách ban…
          </p>
        ) : live.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">Chưa có ban nào.</p>
        ) : null}
        <ul>{live.map((t, i) => row(t, i, live))}</ul>
        {archived.length > 0 && (
          <div className="border-t border-slate-100 dark:border-navy-700">
            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              aria-expanded={showArchived}
              className="flex min-h-11 w-full items-center gap-2 rounded-b-2xl px-5 py-2.5 text-left text-[13px] font-semibold text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600 dark:text-slate-300 dark:hover:bg-navy-700/50 dark:focus-visible:ring-brand-400"
            >
              <ChevronDown size={16} aria-hidden className={`shrink-0 transition-transform ${showArchived ? '' : '-rotate-90'}`} />
              {showArchived ? 'Ẩn' : 'Xem'} {archived.length} ban đã lưu trữ
            </button>
            {showArchived && <ul className="border-t border-slate-100 dark:border-navy-700">{archived.map((t, i) => row(t, i, archived))}</ul>}
          </div>
        )}
      </SettingsCard>
      <p className="px-1 text-[13px] text-slate-500 dark:text-slate-400">
        Ban dùng để phân loại thành viên: gửi thông báo, mời sự kiện, thêm vào dự án và lọc danh sách theo ban. Mỗi người thuộc một ban. Ban không cấp quyền nào; quyền chỉ đến từ vai trò.
      </p>
      {editing && <TeamEditor team={editing === 'new' ? null : editing} nextOrder={Math.max(0, ...teams.map((t) => t.sortOrder)) + 1} onClose={() => setEditing(null)} />}
      {adding && <AddPeople team={adding} members={members} onClose={() => setAdding(null)} />}
    </>
  );
}

function TeamEditor({ team, nextOrder, onClose }: { team: Team | null; nextOrder: number; onClose: () => void }) {
  const dialogRef = useModal<HTMLFormElement>(onClose);
  const admin = useTeamAdmin();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const [name, setName] = useState(team?.name ?? '');
  const [description, setDescription] = useState(team?.description ?? '');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!name.trim()) return toast.error('Nhập tên ban');
    setSaving(true);
    try {
      const data = { name, description, sortOrder: team?.sortOrder ?? nextOrder };
      await (team ? admin.update(team.id, data) : admin.create(data));
      toast.success(team ? 'Đã lưu ban' : 'Đã tạo ban');
      onClose();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={onClose} />
      <form
        ref={dialogRef} role="dialog" aria-modal="true"
        aria-label={team ? 'Sửa ban' : 'Tạo ban'}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="modal-in relative w-full max-w-md space-y-3 rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl dark:bg-navy-800 sm:rounded-3xl"
      >
        <p className="font-bold text-slate-800 dark:text-slate-100">{team ? 'Sửa ban' : 'Tạo ban'}</p>
        <label className="block">
          <span className={ui.label}>Tên ban</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoFocus className={ui.field} />
        </label>
        <label className="block">
          <span className={ui.label}>Mô tả (không bắt buộc)</span>
          <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} className={ui.field} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} className={ui.button.secondary}>Huỷ</button>
          <button type="submit" disabled={saving} className={ui.button.primary}>{team ? 'Lưu' : 'Tạo ban'}</button>
        </div>
      </form>
    </div>
  );
}

/** Current members, searchable; picking someone in another ban moves them (one ban each). */
function AddPeople({ team, members, onClose }: { team: Team; members: Member[]; onClose: () => void }) {
  const dialogRef = useModal<HTMLDivElement>(onClose);
  const admin = useTeamAdmin();
  const { data: appData } = useAppData();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const teamName = (id: number | null) => appData?.teams.find((t) => t.id === id)?.name ?? '';
  const shown = useMemo(() => {
    const needle = fold(q.trim());
    return members
      .filter((m) => m.status === 'active' && m.teamId !== team.id && (!needle || fold(m.fullName).includes(needle)))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
  }, [members, q, team.id]);
  const flip = (id: string) => setPicked((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });
  const moving = [...picked].filter((id) => members.find((m) => m.memberId === id)?.teamId);

  const save = async () => {
    setSaving(true);
    try {
      const r = await admin.move([...picked], team.id);
      toast.success(`Đã thêm ${r.moved} người vào ban ${team.name}`);
      onClose();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={onClose} />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={`Thêm người vào ban ${team.name}`} className="modal-in relative flex max-h-[85dvh] w-full max-w-md flex-col gap-3 rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl dark:bg-navy-800 sm:rounded-3xl">
        <div className="flex items-center justify-between gap-2">
          <p className="font-bold text-slate-800 dark:text-slate-100">Thêm người vào ban {team.name}</p>
          <button type="button" onClick={onClose} aria-label="Đóng" className={ui.iconButton}><X size={16} /></button>
        </div>
        <label className="relative block">
          <span className="sr-only">Tìm thành viên</span>
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tên" className={`${ui.field} pl-9`} />
        </label>
        <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto">
          {shown.map((m) => (
            <li key={m.memberId}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-navy-700">
                <input type="checkbox" checked={picked.has(m.memberId)} onChange={() => flip(m.memberId)} />
                <Avatar name={m.fullName} url={m.avatarUrl} className="h-7 w-7 text-xs" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-700 dark:text-slate-200">{m.fullName}</span>
                  {m.teamId && <span className="block truncate text-xs text-slate-500 dark:text-slate-400">Đang ở ban {teamName(m.teamId)}</span>}
                </span>
              </label>
            </li>
          ))}
          {shown.length === 0 && <li className="p-3 text-sm text-slate-500 dark:text-slate-400">Không có ai phù hợp.</li>}
        </ul>
        {moving.length > 0 && (
          <p className="text-xs text-amber-700 dark:text-amber-300">{moving.length} người đang ở ban khác sẽ được chuyển sang ban {team.name} (mỗi người một ban).</p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} className={ui.button.secondary}>Huỷ</button>
          <button type="button" onClick={() => void save()} disabled={picked.size === 0 || saving} className={ui.button.primary}>
            Thêm {picked.size || ''} người
          </button>
        </div>
      </div>
    </div>
  );
}
