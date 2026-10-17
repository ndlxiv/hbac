import { friendlyError, isEmail, type ImportMembersResult, type Member } from '@hbac/contract';
import {
  ArrowDown, ArrowUp, CheckCircle, ChevronLeft, ChevronRight, FileText, GraduationCap, KeyRound, Loader2, MoreHorizontal, Search, ShieldCheck, Tag, Upload, User, UserPlus,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getApi } from '../../api';
import { Avatar } from '../../components/ui/Avatar';
import { GenChip } from '../../components/ui/MemberBadges';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useAppData, useGenerations, useMemberAdmin, useSetMemberStatus } from '../../services/queries';
import { ImportMembersDialog } from './ImportMembersDialog';
import { LeaveSheet } from './LeaveSheet';
import { MemberBulkBar } from './MemberBulkBar';
import { DEFAULT_QUERY, STATE_LABEL, readQuery, stateOf, tableRows, writeQuery, type MemberState, type SortKey, type TableQuery } from './member-table';
import { RoleAssignSheet } from './RoleAssignSheet';
import { SettingsActions, useSettingsAbout } from './settings-actions';
import { useModal } from '../../hooks/use-modal';

interface Props {
  members: Member[];
  /** The list is still on its way: say so, never "no members" (UX audit, 17/10/2026). */
  loading?: boolean;
  onMembersChanged: () => void;
}

const STATE_CHIP: Record<MemberState, string> = {
  active: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  alumni: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  locked: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
};

const SORT_LABEL: Record<SortKey, string> = {
  name: 'Tên',
  newest: 'Mới thêm nhất',
  gen: 'Gen',
  status: 'Trạng thái',
  roles: 'Vai trò',
};

function StateChip({ m }: { m: Member }) {
  const s = stateOf(m);
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold ${STATE_CHIP[s]}`}>{STATE_LABEL[s]}</span>;
}

function RoleChips({ m, size }: { m: Member; size: number }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {m.roles.length === 0 && (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600 dark:bg-navy-700 dark:text-slate-300">
          <User size={size} /> Thành viên
        </span>
      )}
      {m.roles.map((r) => (
        <span
          key={r.id}
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${r.isSystem ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' : 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'}`}
        >
          {r.isSystem ? <ShieldCheck size={size} /> : <Tag size={size} />} {r.name}
        </span>
      ))}
    </span>
  );
}

/** A checkbox that can show "some", for "select everyone shown". */
function TriCheckbox({ checked, some, onChange, label }: { checked: boolean; some: boolean; onChange: () => void; label: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = some && !checked;
  }, [some, checked]);
  return <input ref={ref} type="checkbox" checked={checked} onChange={onChange} aria-label={label} />;
}

/** Member roster (Plan AG): filter, sort, select several, add one or a CSV list, and act on one or many. */
export function MembersPanel({ members, loading = false, onMembersChanged }: Props) {
  const handleAuthError = useAuthGuard();
  const toast = useToast();
  const confirm = useConfirm();
  const api = getApi();
  const admin = useMemberAdmin();
  const { member: me, can } = useAuth();
  const setStatus = useSetMemberStatus();

  // The filters live in the address, so a reload or a shared link keeps them.
  const [params, setParams] = useSearchParams();
  const query = readQuery(params);
  const setQuery = (patch: Partial<TableQuery>) => setParams((p) => writeQuery(p, { ...readQuery(p), ...patch }), { replace: true });
  const rows = useMemo(() => tableRows(members, query), [members, query.q, query.state, query.role, query.gen, query.team, query.sort, query.desc]); // eslint-disable-line react-hooks/exhaustive-deps
  const filtered = query.q !== '' || query.state !== 'all' || query.role !== 'all' || query.gen !== 'all' || query.team !== 'all';

  // Ban (Plan AL): a filter and a column, never a permission.
  const teams = useAppData().data?.teams ?? [];
  const teamName = (id: number | null) => (id === null ? '' : (teams.find((t) => t.id === id)?.name ?? ''));
  const gens = useMemo(
    () => [...new Set(members.map((m) => m.genName).filter((g): g is string => !!g))].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true })),
    [members],
  );
  const roles = useMemo(() => {
    const byId = new Map<number, string>();
    members.forEach((m) => m.roles.forEach((r) => byId.set(r.id, r.name)));
    return [...byId].sort((a, b) => a[1].localeCompare(b[1], 'vi'));
  }, [members]);

  // Under the title, as drawn (Plan BF): "48 người · Gen 7 là gen hiện tại".
  const currentGen = useGenerations().data?.find((g) => g.status === 'current')?.name;
  const current = members.filter((m) => m.status === 'active').length;
  useSettingsAbout(loading ? null : `${current} người${currentGen ? ` · ${currentGen} là gen hiện tại` : ''}`);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(0);
  const selectedMembers = members.filter((m) => selected.has(m.memberId));
  const hiddenSelected = selectedMembers.filter((m) => !rows.includes(m)).length;
  const allShown = rows.length > 0 && rows.every((m) => selected.has(m.memberId));
  const someShown = rows.some((m) => selected.has(m.memberId));
  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleShown = () =>
    setSelected((s) => {
      const next = new Set(s);
      rows.forEach((m) => (allShown ? next.delete(m.memberId) : next.add(m.memberId)));
      return next;
    });

  const [busyId, setBusyId] = useState<string | null>(null);
  const [addBusy, setAddBusy] = useState(false);
  const [newMember, setNewMember] = useState({ fullName: '', email: '' });
  const [adding, setAdding] = useState(false);
  const [actionMember, setActionMember] = useState<Member | null>(null);
  const actionRef = useModal<HTMLDivElement>(() => setActionMember(null), actionMember !== null);
  const [rolesFor, setRolesFor] = useState<Member | null>(null);
  const [leaving, setLeaving] = useState<Member | null>(null);
  const [importing, setImporting] = useState(false);

  const handleReset = async (m: Member) => {
    const ok = await confirm(
      `Gửi mail đặt lại mật khẩu cho "${m.fullName}" (${m.email})? Họ nhận một link để đặt mật khẩu mới, dùng được một lần trong 15 phút.`,
      { title: 'Gửi mail đặt lại mật khẩu', confirmText: 'Gửi mail' },
    );
    if (!ok) return;
    setBusyId(m.memberId);
    try {
      const r = await admin.sendResetLinks([m.memberId]);
      const result = r.results[0];
      if (result?.ok) toast.success(`Đã gửi mail đặt lại mật khẩu cho ${m.fullName}`);
      else toast.error(result?.error ?? 'Không gửi được mail.');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setBusyId(null);
    }
  };

  const handleAddMember = async () => {
    if (!newMember.fullName.trim() || !isEmail(newMember.email)) {
      return toast.error('Nhập họ tên và email hợp lệ');
    }
    setAddBusy(true);
    try {
      await api.addMember(newMember);
      toast.success('Đã thêm thành viên');
      setNewMember({ fullName: '', email: '' });
      onMembersChanged();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setAddBusy(false);
    }
  };

  const handleToggleActive = async (m: Member) => {
    const makeInactive = m.active !== false;
    if (makeInactive) {
      const ok = await confirm(
        `Khoá tài khoản "${m.fullName}"? Họ không đăng nhập được nữa, kể cả để trả nợ. Nếu họ chỉ rời CLB, dùng "Chuyển thành cựu thành viên".`,
        { title: 'Khoá tài khoản', danger: true, confirmText: 'Khoá' },
      );
      if (!ok) return;
    }
    setBusyId(m.memberId);
    try {
      await api.setMemberActive(m.memberId, !makeInactive);
      toast.success(makeInactive ? 'Đã khoá tài khoản' : 'Đã mở khoá tài khoản');
      onMembersChanged();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setBusyId(null);
    }
  };

  const handleEditMember = async (m: Member) => {
    const fullName = await confirm(`Sửa họ tên cho "${m.fullName}"`, {
      title: 'Sửa tên', withInput: true, inputLabel: 'Họ tên',
      inputPlaceholder: m.fullName, inputRequired: true,
    });
    if (fullName == null) return; // null = cancelled (see ConfirmFn)
    const email = await confirm(`Sửa email cho "${m.fullName}"`, {
      title: 'Sửa email', withInput: true, inputLabel: 'Email',
      inputPlaceholder: m.email, inputRequired: true,
    });
    if (email == null) return;
    try {
      await api.updateMemberInfo(m.memberId, String(fullName), String(email));
      toast.success('Đã cập nhật');
      onMembersChanged();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  const handleReturn = async (m: Member) => {
    const ok = await confirm(`Kích hoạt lại "${m.fullName}" thành thành viên?`, { title: 'Kích hoạt lại', confirmText: 'Kích hoạt' });
    if (!ok) return;
    try {
      await setStatus.mutateAsync({ memberId: m.memberId, status: 'active', reason: '' });
      toast.success(`${m.fullName} đã là thành viên trở lại`);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  // The people just added come back selected, newest first, ready for a password-reset mail.
  const onImported = (result: ImportMembersResult) => {
    setImporting(false);
    setQuery({ ...DEFAULT_QUERY, sort: 'newest' });
    setSelected(new Set(result.added.map((a) => a.memberId)));
  };

  const sortHeader = (key: SortKey, label: string, className = '') => {
    const on = query.sort === key;
    return (
      <th className={`px-3 py-2 font-semibold ${className}`} aria-sort={on ? (query.desc ? 'descending' : 'ascending') : 'none'}>
        <button
          type="button"
          onClick={() => setQuery({ sort: key, desc: on ? !query.desc : false })}
          className={`-mx-1 inline-flex items-center gap-1 rounded px-1 py-1 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:hover:text-slate-200 ${on ? 'text-slate-700 dark:text-slate-100' : ''}`}
        >
          {label}
          {on && (query.desc ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}
        </button>
      </th>
    );
  };

  const actionButton = (m: Member, className: string) => (
    <button onClick={() => setActionMember(m)} title="Thao tác" aria-label={`Thao tác với ${m.fullName}`} className={className}>
      {busyId === m.memberId ? <Loader2 size={16} className="animate-spin" /> : <MoreHorizontal size={18} />}
    </button>
  );

  const select = `${ui.fieldBox} min-w-0 truncate pr-8 sm:w-36`;

  const PAGE = 25;
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const at = Math.min(page, pages - 1);
  const shown = rows.slice(at * PAGE, at * PAGE + PAGE);
  const empty = loading ? 'Đang tải danh sách thành viên…' : members.length === 0 ? 'Chưa có thành viên' : 'Không ai khớp bộ lọc';

  return (
    <div className={`${ui.card} !p-0`}>
      {/* The section's own buttons beside its title (as drawn, Plan BF). */}
      <SettingsActions>
        <button type="button" onClick={() => setImporting(true)} className={ui.button.secondary} data-testid="import-open">
          <Upload size={16} aria-hidden /> Nhập từ CSV
        </button>
        <button type="button" onClick={() => setAdding((v) => !v)} aria-expanded={adding} aria-controls="member-add" className={ui.button.primary}>
          <UserPlus size={16} aria-hidden /> Thêm thành viên
        </button>
      </SettingsActions>

      {/* Add member: name + email only. Bank details are the member's own to fill in. */}
      {adding && (
        <form
          id="member-add"
          onSubmit={(e) => {
            e.preventDefault();
            void handleAddMember();
          }}
          className="grid gap-3 border-b border-slate-100 bg-slate-50 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:px-5 dark:border-navy-700 dark:bg-navy-900"
        >
          <label className="block">
            <span className={ui.label}>Họ tên</span>
            <input
              value={newMember.fullName}
              onChange={(e) => setNewMember({ ...newMember, fullName: e.target.value })}
              autoComplete="off"
              autoFocus
              className={ui.field}
            />
          </label>
          <label className="block">
            <span className={ui.label}>Email</span>
            <input
              type="email"
              value={newMember.email}
              onChange={(e) => setNewMember({ ...newMember, email: e.target.value })}
              autoComplete="off"
              className={ui.field}
            />
          </label>
          <button type="submit" disabled={addBusy} className={ui.button.primary}>
            {addBusy ? <Loader2 size={16} className="animate-spin" /> : <User size={16} />} Thêm
          </button>
        </form>
      )}

      {/* Search and filters in the card's head (as drawn). */}
      <div className="grid grid-cols-2 gap-2 border-b border-slate-100 px-4 py-3 sm:flex sm:flex-wrap sm:items-center sm:px-5 dark:border-navy-700">
        <label className="relative col-span-2 block sm:min-w-[11rem] sm:flex-1">
          <span className="sr-only">Tìm thành viên</span>
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
          <input value={query.q} onChange={(e) => { setQuery({ q: e.target.value }); setPage(0); }} placeholder="Tìm tên hoặc email" className={`${ui.field} pl-9 pr-3`} />
        </label>
        <select value={query.state} onChange={(e) => { setQuery({ state: e.target.value as TableQuery['state'] }); setPage(0); }} aria-label="Lọc theo trạng thái" className={select}>
          <option value="all">Mọi trạng thái</option>
          <option value="active">{STATE_LABEL.active}</option>
          <option value="alumni">{STATE_LABEL.alumni}</option>
          <option value="locked">{STATE_LABEL.locked}</option>
        </select>
        <select value={query.role} onChange={(e) => { setQuery({ role: e.target.value }); setPage(0); }} aria-label="Lọc theo vai trò" className={select}>
          <option value="all">Mọi vai trò</option>
          <option value="none">Không có vai trò</option>
          {roles.map(([id, name]) => (
            <option key={id} value={String(id)}>{name}</option>
          ))}
        </select>
        <select value={query.team} onChange={(e) => { setQuery({ team: e.target.value }); setPage(0); }} aria-label="Lọc theo ban" className={select}>
          <option value="all">Mọi ban</option>
          <option value="none">Chưa có ban</option>
          {teams.map((t) => (
            <option key={t.id} value={String(t.id)}>{t.name}{t.archivedAt ? ' (đã lưu trữ)' : ''}</option>
          ))}
        </select>
        <select value={query.gen} onChange={(e) => { setQuery({ gen: e.target.value }); setPage(0); }} aria-label="Lọc theo gen" className={select}>
          <option value="all">Mọi gen</option>
          {gens.map((g) => (
            <option key={g} value={g}>{g}</option>
          ))}
        </select>
        {filtered && (
          <button type="button" onClick={() => { setQuery({ q: '', state: 'all', role: 'all', gen: 'all', team: 'all' }); setPage(0); }} className="col-span-2 -my-1 justify-self-start py-1 text-xs font-bold text-brand-700 hover:underline sm:col-span-1 dark:text-brand-400">
            Xoá bộ lọc
          </button>
        )}
      </div>

      {/* What is selected, and what can be done to it: a navy bar under the filters (as drawn). */}
      {selected.size > 0 && <MemberBulkBar selected={selectedMembers} onClear={() => setSelected(new Set())} />}

      {/* From xl: the table (Plan BD). Below it the cards: a tablet's 628 px could not hold the five
          columns with real names and roles (02/10/2026), nor a laptop beside Cài đặt's column. */}
      <div className="hidden xl:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-400">
            <tr>
              <th className="w-12 py-2.5 pl-5 pr-2">
                <TriCheckbox checked={allShown} some={someShown} onChange={toggleShown} label="Chọn tất cả người đang hiện" />
              </th>
              {sortHeader('name', 'Thành viên')}
              {sortHeader('roles', 'Vai trò')}
              <th className="px-3 py-2.5 font-semibold">Ban</th>
              {sortHeader('status', 'Trạng thái')}
              <th className="w-14 py-2.5 pl-3 pr-5 text-right font-semibold"><span className="sr-only">Thao tác</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-navy-700">
            {shown.map((m) => (
              <tr key={m.memberId} data-testid="member-row" className={selected.has(m.memberId) ? 'bg-brand-50 dark:bg-brand-500/10' : ''}>
                <td className="py-2.5 pl-5 pr-2">
                  <input type="checkbox" checked={selected.has(m.memberId)} onChange={() => toggle(m.memberId)} aria-label={`Chọn ${m.fullName}`} />
                </td>
                <td className="px-3 py-2.5">
                  <span className="flex items-center gap-2.5">
                    <Avatar name={m.fullName} url={m.avatarUrl} className="h-8 w-8 text-xs" />
                    <span className="min-w-0">
                      <span className="block font-semibold text-slate-800 dark:text-slate-100">{m.fullName}</span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">{m.email || 'Chưa có email'}</span>
                    </span>
                  </span>
                </td>
                <td className={`px-3 py-2.5 ${m.roles.length ? 'text-slate-700 dark:text-slate-200' : 'text-slate-500 dark:text-slate-400'}`}>
                  {m.status === 'active' ? (m.roles.length ? m.roles.map((r) => r.name).join(', ') : 'Thành viên') : '–'}
                </td>
                <td className="px-3 py-2.5" data-testid="member-team">
                  {teamName(m.teamId) ? <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-navy-700 dark:text-slate-300">{teamName(m.teamId)}</span> : <span className="text-slate-500 dark:text-slate-400">–</span>}
                </td>
                <td className="px-3 py-2.5"><StateChip m={m} /></td>
                <td className="py-2.5 pl-3 pr-5 text-right">
                  {actionButton(m, ui.iconButton)}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-slate-500 dark:text-slate-400">{empty}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile: card list */}
      <div className="space-y-2 p-3 lg:grid lg:grid-cols-2 lg:gap-2 lg:space-y-0 xl:hidden">
        {rows.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 lg:col-span-2">
            <label className="flex min-h-11 items-center gap-3 px-3 text-sm font-medium text-slate-600 dark:text-slate-300">
              <TriCheckbox checked={allShown} some={someShown} onChange={toggleShown} label="Chọn tất cả người đang hiện" />
              Chọn tất cả {rows.length} người đang hiện
            </label>
            <span className="flex items-center gap-1">
              <select value={query.sort} onChange={(e) => setQuery({ sort: e.target.value as SortKey })} aria-label="Sắp xếp theo" className={`${ui.fieldBox} min-h-10 py-1.5 pr-8 text-sm`}>
                {(Object.keys(SORT_LABEL) as SortKey[]).map((k) => (
                  <option key={k} value={k}>Xếp: {SORT_LABEL[k]}</option>
                ))}
              </select>
              <button type="button" onClick={() => setQuery({ desc: !query.desc })} aria-label={query.desc ? 'Xếp xuôi' : 'Xếp ngược'} className={`${ui.iconButton} shrink-0`}>
                {query.desc ? <ArrowDown size={16} /> : <ArrowUp size={16} />}
              </button>
            </span>
          </div>
        )}
        {shown.map((m) => (
          <div
            key={m.memberId}
            data-testid="member-card"
            className={`flex gap-3 rounded-xl border p-3 ${selected.has(m.memberId) ? 'border-brand-300 bg-brand-50/60 dark:border-brand-500/40 dark:bg-brand-500/10' : 'border-slate-100 bg-slate-50 dark:border-navy-700 dark:bg-navy-900'}`}
          >
            {/* The box's whole corner is the target (44 px), not the 18 px box alone. */}
            <label className="-m-2 grid h-11 w-11 shrink-0 cursor-pointer place-items-center">
              <input type="checkbox" checked={selected.has(m.memberId)} onChange={() => toggle(m.memberId)} aria-label={`Chọn ${m.fullName}`} />
            </label>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-start gap-2.5">
                <Avatar name={m.fullName} url={m.avatarUrl} className="h-9 w-9 text-sm" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                    {m.fullName}
                    <GenChip name={m.genName} />
                  </p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">{m.email || 'Chưa có email'}</p>
                </div>
                {actionButton(m, 'flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 dark:border-navy-600 dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-navy-700')}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <StateChip m={m} />
                {m.teamId && <span className="inline-flex whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600 dark:bg-navy-700 dark:text-slate-300">Ban {teamName(m.teamId)}</span>}
                <RoleChips m={m} size={12} />
              </div>
            </div>
          </div>
        ))}
        {rows.length === 0 && <p className="py-4 text-center text-sm lg:col-span-2 text-slate-500 dark:text-slate-400">{empty}</p>}
      </div>

      {/* "1–7 trên 48" and the pages (as drawn). */}
      {rows.length > 0 && (
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500 sm:px-5 dark:border-navy-700 dark:text-slate-400" data-testid="member-count" aria-live="polite">
          <span>
            {at * PAGE + 1}–{at * PAGE + shown.length} trên {rows.length}
            {rows.length < members.length && ` (lọc từ ${members.length})`}
            {hiddenSelected > 0 && ` · ${hiddenSelected} người đã chọn đang bị bộ lọc ẩn`}
          </span>
          <span className="flex items-center gap-1">
            <button type="button" onClick={() => setPage(at - 1)} disabled={at === 0} aria-label="Trang trước" className={ui.iconButton}><ChevronLeft size={16} /></button>
            <button type="button" onClick={() => setPage(at + 1)} disabled={at >= pages - 1} aria-label="Trang sau" className={ui.iconButton}><ChevronRight size={16} /></button>
          </span>
        </div>
      )}

      {/* Per-member action sheet, opened by the ⋮ button. */}
      {actionMember &&
        (() => {
          const m = actionMember;
          const item = 'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors';
          const close = (then: () => void) => () => {
            setActionMember(null);
            then();
          };
          return (
            <div className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:items-center sm:p-4">
              <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={() => setActionMember(null)} />
              <div ref={actionRef} role="dialog" aria-modal="true" aria-label={`Thao tác với ${m.fullName}`} className="modal-in relative w-full max-w-sm rounded-t-3xl bg-white p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-2xl dark:bg-navy-800 sm:rounded-3xl">
                <div className="flex items-center gap-3 border-b border-slate-100 px-3 py-3 dark:border-navy-700">
                  <Avatar name={m.fullName} url={m.avatarUrl} className="h-10 w-10 text-sm" />
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                      {m.fullName} <StateChip m={m} />
                    </p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">{m.email || 'Chưa có email'}</p>
                  </div>
                </div>
                <div className="space-y-0.5 p-1">
                  <button onClick={close(() => void handleEditMember(m))} className={`${item} text-slate-600 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-navy-700`}>
                    <FileText size={16} /> Sửa tên / email
                  </button>
                  {/* Administrators only (decided 29/09/2026): a link that sets someone's password is a way into their account. */}
                  {can('members.resetPassword') && (
                    <button
                      onClick={close(() => void handleReset(m))}
                      disabled={!m.email || !m.active}
                      title={!m.email ? 'Thành viên chưa có email' : !m.active ? 'Tài khoản đang bị khoá' : ''}
                      className={`${item} text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:text-slate-200 dark:hover:bg-navy-700`}
                    >
                      <KeyRound size={16} /> Gửi mail đặt lại mật khẩu
                    </button>
                  )}
                  {m.status === 'active' && (
                    <button onClick={close(() => setRolesFor(m))} className={`${item} text-slate-600 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-navy-700`}>
                      <Tag size={16} /> Phân vai trò
                    </button>
                  )}
                  <button
                    onClick={close(() => (m.status === 'alumni' ? void handleReturn(m) : setLeaving(m)))}
                    className={`${item} ${m.status === 'alumni' ? 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10' : 'text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-500/10'}`}
                  >
                    <GraduationCap size={16} /> {m.status === 'alumni' ? 'Kích hoạt lại thành viên' : 'Chuyển thành cựu thành viên'}
                  </button>
                  <button
                    onClick={close(() => void handleToggleActive(m))}
                    disabled={m.memberId === me?.memberId && m.active}
                    title={m.memberId === me?.memberId && m.active ? 'Không tự khoá tài khoản của mình' : ''}
                    className={`${item} disabled:opacity-40 ${m.active === false ? 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10' : 'text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10'}`}
                  >
                    {m.active === false ? <CheckCircle size={16} /> : <XCircle size={16} />} {m.active === false ? 'Mở khoá tài khoản' : 'Khoá tài khoản'}
                  </button>
                </div>
                <button
                  onClick={() => setActionMember(null)}
                  className="mt-1 w-full rounded-xl bg-slate-100 min-h-11 py-2 text-sm font-bold text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600"
                >
                  Đóng
                </button>
              </div>
            </div>
          );
        })()}

      {importing && <ImportMembersDialog members={members} onClose={() => setImporting(false)} onAdded={onImported} />}
      {rolesFor && <RoleAssignSheet member={rolesFor} onClose={() => setRolesFor(null)} />}
      {leaving && <LeaveSheet member={leaving} onClose={() => setLeaving(null)} />}
    </div>
  );
}
