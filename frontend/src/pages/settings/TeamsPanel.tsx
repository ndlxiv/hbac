import { friendlyError, type Member, type Team } from '@hbac/contract';
import { Archive, ArchiveRestore, ArrowDown, ArrowUp, ChevronDown, Pencil, Plus, Search, Trash2, UserMinus, UserPlus, UsersRound, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Avatar } from '../../components/ui/Avatar';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { fold } from '../members/directory-filter';
import { useAppData, useTeamAdmin } from '../../services/queries';
import * as ui from '../../components/ui/styles';
import { Spinner } from '../../components/ui/Spinner';
import { useModal } from '../../hooks/use-modal';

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
    return (
      <li key={t.id} data-testid="team-row" className="rounded-xl border border-slate-100 dark:border-navy-700">
        <div className="flex flex-wrap items-center gap-2 p-3">
          <button
            type="button"
            onClick={() => setOpen(expanded ? null : t.id)}
            aria-expanded={expanded}
            className="flex min-h-11 min-w-0 flex-1 basis-48 items-center gap-2 text-left"
          >
            <ChevronDown size={16} className={`shrink-0 text-slate-500 dark:text-slate-400 transition-transform ${expanded ? '' : '-rotate-90'}`} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold text-slate-800 dark:text-slate-100">{t.name}</span>
              {t.description && <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{t.description}</span>}
            </span>
            <span className="ml-auto shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-600 dark:bg-navy-700 dark:text-slate-300">
              {t.memberCount} người
            </span>
          </button>
          <div className="flex items-center gap-1">
            {!t.archivedAt && (
              <>
                <button type="button" onClick={() => move(t, -1)} disabled={i === 0 || busy !== null} aria-label={`Đưa ${t.name} lên`} className={ui.iconButton}>
                  <ArrowUp size={16} />
                </button>
                <button type="button" onClick={() => move(t, 1)} disabled={i === list.length - 1 || busy !== null} aria-label={`Đưa ${t.name} xuống`} className={ui.iconButton}>
                  <ArrowDown size={16} />
                </button>
                <button type="button" onClick={() => setEditing(t)} aria-label={`Sửa ${t.name}`} className={ui.iconButton}>
                  <Pencil size={16} />
                </button>
              </>
            )}
            <button type="button" onClick={() => void archive(t, !t.archivedAt)} disabled={busy !== null} aria-label={t.archivedAt ? `Mở lại ${t.name}` : `Lưu trữ ${t.name}`} className={ui.iconButton}>
              {t.archivedAt ? <ArchiveRestore size={16} /> : <Archive size={16} />}
            </button>
            {t.memberCount === 0 && (
              <button type="button" onClick={() => void remove(t)} disabled={busy !== null} aria-label={`Xoá ${t.name}`} className={`${ui.iconButton} hover:!text-rose-600 dark:text-rose-400`}>
                <Trash2 size={16} />
              </button>
            )}
          </div>
        </div>
        {expanded && (
          <div className="space-y-2 border-t border-slate-100 p-3 dark:border-navy-700">
            {people.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">Chưa có ai trong ban.</p>
            ) : (
              <ul className="flex flex-wrap gap-2" data-testid="team-members">
                {people.map((m) => (
                  <li key={m.memberId} className="flex items-center gap-1.5 rounded-full bg-slate-50 py-1 pl-1 pr-1.5 text-sm text-slate-700 dark:bg-navy-900/60 dark:text-slate-200">
                    <Avatar name={m.fullName} url={m.avatarUrl} className="h-6 w-6 text-xs" />
                    {m.fullName}
                    {!t.archivedAt && (
                      <button type="button" onClick={() => void takeOut(t, m)} aria-label={`Bỏ ${m.fullName} khỏi ban`} className="rounded-full p-1 text-slate-500 dark:text-slate-400 hover:bg-slate-200 hover:text-slate-600 dark:hover:bg-navy-700">
                        <UserMinus size={14} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {!t.archivedAt && (
              <button type="button" onClick={() => setAdding(t)} className={ui.button.secondarySm}>
                <UserPlus size={16} /> Thêm người vào ban
              </button>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs text-slate-500 dark:text-slate-400">
        Ban dùng để phân loại thành viên: gửi thông báo, mời sự kiện, thêm vào dự án và lọc danh sách theo ban. Mỗi người thuộc một ban.
        Ban không cấp quyền nào; quyền chỉ đến từ vai trò.
      </p>
        <button type="button" onClick={() => setEditing('new')} className={`${ui.button.primarySm} shrink-0`}>
          <Plus size={16} /> Tạo ban
        </button>
      </div>
      {isPending && <Spinner />}
      <ul className="space-y-2">{live.map((t, i) => row(t, i, live))}</ul>
      {archived.length > 0 && (
        <div>
          <button type="button" onClick={() => setShowArchived((v) => !v)} className="-my-2 py-2 text-xs font-semibold text-slate-500 hover:underline dark:text-slate-400">
            {showArchived ? 'Ẩn' : 'Xem'} {archived.length} ban đã lưu trữ
          </button>
          {showArchived && <ul className="mt-2 space-y-2">{archived.map((t, i) => row(t, i, archived))}</ul>}
        </div>
      )}
      {editing && <TeamEditor team={editing === 'new' ? null : editing} nextOrder={Math.max(0, ...teams.map((t) => t.sortOrder)) + 1} onClose={() => setEditing(null)} />}
      {adding && <AddPeople team={adding} members={members} onClose={() => setAdding(null)} />}
    </div>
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
