import { friendlyError, isEmail, type ImportMembersResult, type Member } from '@hbac/contract';
import {
  ArrowDown, ArrowUp, CheckCircle, ChevronLeft, ChevronRight, FileText, GraduationCap, KeyRound, Loader2, MoreHorizontal, Search, SlidersHorizontal, Tag, Upload, User, UserPlus,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { getApi } from '../../api';
import { Avatar } from '../../components/ui/Avatar';
import { FilterPills } from '../../components/ui/FilterPills';
import { PageBar } from '../../components/ui/PageBar';
import { SelectAvatar } from '../../components/ui/SelectAvatar';
import { SelectToggle } from '../../components/ui/SelectToggle';
import { GenChip } from '../../components/ui/MemberBadges';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useMediaQuery } from '../../hooks/use-media-query';
import { usePaged } from '../../hooks/use-paged';
import { useSelection } from '../../hooks/use-selection';
import { useAppData, useGenerations, useMemberAdmin, useSetMemberStatus } from '../../services/queries';
import { ImportMembersDialog } from './ImportMembersDialog';
import { LeaveSheet } from './LeaveSheet';
import { MemberBulkBar } from './MemberBulkBar';
import { DEFAULT_QUERY, STATE_LABEL, filterMembers, readQuery, stateOf, tableRows, writeQuery, type MemberState, type SortKey, type TableQuery } from './member-table';
import { RoleAssignSheet } from './RoleAssignSheet';
import { SettingsCard } from './settings-ui';
import { SettingsActions, useSettingsAbout } from './settings-actions';
import { useModal } from '../../hooks/use-modal';

interface Props {
  members: Member[];
  /** The list is still on its way: say so, never "no members" (UX audit, 17/10/2026). */
  loading?: boolean;
  onMembersChanged: () => void;
}

/** The state as a dot and a word (Plan BJ, as drawn). */
const STATE_DOT: Record<MemberState, string> = {
  active: 'bg-emerald-500 dark:bg-emerald-400',
  alumni: 'bg-slate-400 dark:bg-slate-500',
  locked: 'bg-rose-500 dark:bg-rose-400',
};
const STATE_TEXT: Record<MemberState, string> = {
  active: 'text-emerald-700 dark:text-emerald-300',
  alumni: 'text-slate-600 dark:text-slate-300',
  locked: 'text-rose-700 dark:text-rose-300',
};

const SORT_LABEL: Record<SortKey, string> = {
  name: 'Tên',
  newest: 'Mới thêm nhất',
  gen: 'Gen',
  status: 'Trạng thái',
  roles: 'Vai trò',
};

const STATES: MemberState[] = ['active', 'alumni', 'locked'];

function StateText({ m, quiet = false }: { m: Member; quiet?: boolean }) {
  const s = stateOf(m);
  // In the table an active member is the rule, so only the exceptions (cựu, bị khoá) are drawn.
  if (quiet && s === 'active') return <span className="sr-only">{STATE_LABEL[s]}</span>;
  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap text-[13px] font-semibold ${STATE_TEXT[s]}`}>
      <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${STATE_DOT[s]}`} />
      {STATE_LABEL[s]}
    </span>
  );
}

const PILL = 'inline-flex h-6 items-center whitespace-nowrap rounded-full bg-slate-100 px-2.5 text-xs font-semibold text-slate-700 dark:bg-navy-700 dark:text-slate-200';

/** A current member's roles as grey pills, "Thành viên" when none; alumni hold none, so a dash. */
/** The state's name on a phone's pill, so the four fit in one row. */
const STATE_SHORT: Record<MemberState, string> = { active: 'Hoạt động', alumni: 'Cựu', locked: 'Khoá' };

function RolePills({ m, quiet = false }: { m: Member; quiet?: boolean }) {
  if (m.status !== 'active') return <span className="text-sm text-slate-500 dark:text-slate-400">Không còn</span>;
  // In the table the common case says nothing: only a member holding roles shows any.
  if (m.roles.length === 0) return <span className={quiet ? 'sr-only' : 'text-sm text-slate-500 dark:text-slate-400'}>Thành viên</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {m.roles.map((r) => (
        <span key={r.id} className={PILL}>{r.name}</span>
      ))}
    </span>
  );
}


/** The head's filters (as drawn): 36px, 13px text. */
const FILTER =
  'h-9 min-w-0 truncate rounded-[10px] border border-slate-200 bg-white pl-2.5 pr-8 text-[13px] text-slate-700 outline-none focus:border-brand-600 focus:ring-1 focus:ring-brand-600 dark:border-navy-600 dark:bg-navy-900 dark:text-slate-100 dark:focus:border-brand-400 dark:focus:ring-brand-400';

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
  // The dialog keeps its place in the history in the location's state.
  const { state: locationState } = useLocation();
  const setQuery = (patch: Partial<TableQuery>) => setParams((p) => writeQuery(p, { ...readQuery(p), ...patch }), { replace: true, state: locationState });
  const rows = useMemo(() => tableRows(members, query), [members, query.q, query.state, query.role, query.gen, query.team, query.sort, query.desc]); // eslint-disable-line react-hooks/exhaustive-deps
  const filtered = query.q !== '' || query.state !== 'all' || query.role !== 'all' || query.gen !== 'all' || query.team !== 'all';
  // How many of the folded filters narrow the list, shown on a phone's Lọc button.
  const narrowed = [query.role, query.gen, query.team].filter((v) => v !== 'all').length;

  // Ban (Plan AL): a filter and a column, never a permission.
  const teams = useAppData().data?.teams ?? [];
  const teamName = (id: number | null) => (id === null ? '' : (teams.find((t) => t.id === id)?.name ?? ''));
  // A column whose every row says the same says nothing: each is drawn only when the rows differ in it
  // (all ordinary members, none in a Ban, one gen, all active leave their column out).
  const showGen = useMemo(() => new Set(rows.map((x) => x.genName ?? '')).size > 1, [rows]);
  const showRoles = rows.some((x) => x.status !== 'active' || x.roles.length > 0);
  const showTeam = rows.some((x) => x.teamId !== null && teamName(x.teamId));
  const showState = rows.some((x) => stateOf(x) !== 'active');
  const gens = useMemo(
    () => [...new Set(members.map((m) => m.genName).filter((g): g is string => !!g))].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true })),
    [members],
  );
  const roles = useMemo(() => {
    const byId = new Map<number, string>();
    members.forEach((m) => m.roles.forEach((r) => byId.set(r.id, r.name)));
    return [...byId].sort((a, b) => a[1].localeCompare(b[1], 'vi'));
  }, [members]);

  // Under the title, as drawn (Plan BF): "48 người, Gen 7 là gen hiện tại".
  const currentGen = useGenerations().data?.find((g) => g.status === 'current')?.name;
  const current = members.filter((m) => m.status === 'active').length;
  useSettingsAbout(loading ? null : `${current} người${currentGen ? `, ${currentGen} là gen hiện tại` : ''}`);

  // Chọn (Plan BN): the tick boxes and the bar of actions appear once the person presses Chọn.
  const selection = useSelection<string>();
  const selected = selection.selected;
  // A phone keeps Ban, Vai trò, Gen and the order folded behind one button (Plan BJ, 18/10/2026).
  const [moreFilters, setMoreFilters] = useState(false);
  const selectedMembers = members.filter((m) => selected.has(m.memberId));
  const hiddenSelected = selectedMembers.filter((m) => !rows.includes(m)).length;
  const allShown = rows.length > 0 && rows.every((m) => selected.has(m.memberId));
  const someShown = rows.some((m) => selected.has(m.memberId));
  const toggle = selection.toggle;
  const toggleShown = () => selection.toggleEvery(rows.map((m) => m.memberId));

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
        `Khoá tài khoản "${m.fullName}"? Họ không đăng nhập được nữa, kể cả để thanh toán. Nếu họ chỉ rời CLB, dùng "Chuyển thành cựu thành viên".`,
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
    selection.replace(result.added.map((a) => a.memberId));
  };

  const sortHeader = (key: SortKey, label: string, className = '') => {
    const on = query.sort === key;
    return (
      <th className={`px-3 py-3 font-medium ${className}`} aria-sort={on ? (query.desc ? 'descending' : 'ascending') : 'none'}>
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

  const actionButton = (m: Member) => (
    <button onClick={() => setActionMember(m)} title="Thao tác" aria-label={`Thao tác với ${m.fullName}`} className={ui.iconButton}>
      {busyId === m.memberId ? <Loader2 size={16} className="animate-spin" /> : <MoreHorizontal size={18} />}
    </button>
  );

  // The pills count what the other filters leave, so each number is what pressing it shows.
  const stateCounts = useMemo(() => {
    const pool = filterMembers(members, { ...query, state: 'all' });
    const by = { all: pool.length, active: 0, alumni: 0, locked: 0 };
    pool.forEach((m) => (by[stateOf(m)] += 1));
    return by;
  }, [members, query.q, query.role, query.gen, query.team]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pages as every long list has them (Plan BK): Tự động fits the screen, the page in the address.
  const wideTable = useMediaQuery('(min-width: 1280px)');
  const paged = usePaged(rows, { id: 'members', prefix: 'mem', push: false, rowEstimate: wideTable ? 53 : 92, resetKey: `${query.q}|${query.state}|${query.role}|${query.gen}|${query.team}|${query.sort}|${query.desc}` });
  const shown = paged.rows;
  const empty = loading ? 'Đang tải danh sách thành viên…' : members.length === 0 ? 'Chưa có thành viên' : 'Không ai khớp bộ lọc';

  return (
    <SettingsCard label="Danh sách thành viên">
      {/* The section's own buttons beside its title (as drawn, Plan BF). */}
      <SettingsActions>
        {!selection.active && <SelectToggle active={false} onEnter={selection.enter} onExit={selection.exit} label="Chọn nhiều thành viên" />}
        <button type="button" onClick={() => setImporting(true)} className={ui.button.secondarySm} data-testid="import-open">
          <Upload size={16} aria-hidden /> <span className="hidden sm:inline">Nhập từ CSV</span>
          <span className="sr-only sm:hidden">Nhập từ CSV</span>
        </button>
        <button type="button" onClick={() => setAdding((v) => !v)} aria-expanded={adding} aria-controls="member-add" className={ui.button.primarySm}>
          <UserPlus size={16} aria-hidden /> <span>Thêm<span className="hidden sm:inline"> thành viên</span></span>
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
          className="grid gap-3 rounded-t-2xl border-b border-slate-100 bg-slate-50 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end dark:border-navy-700 dark:bg-navy-900/60"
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

      {/* The card's head (as drawn, Plan BJ): the state as pills with their counts, then Ban, Vai trò,
          Gen and the search at the right, wrapping under them when the width runs out. On a phone the
          pills take short names so the row fits, the search stands alone with a Lọc button, and the
          rest (with the order) folds behind it: a first screen of filters had held one and a half members. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 border-b border-slate-100 px-3 py-3 sm:px-4 sm:py-3.5 dark:border-navy-700">
        <FilterPills
          label="Lọc theo trạng thái"
          value={query.state}
          onChange={(state) => { setQuery({ state }); }}
          items={[
            { key: 'all', label: 'Tất cả', count: loading ? undefined : stateCounts.all },
            ...STATES.map((k) => ({ key: k, label: STATE_LABEL[k], short: STATE_SHORT[k], count: loading ? undefined : stateCounts[k] })),
          ]}
          className="min-w-0 max-w-full"
        />
        <div className="flex w-full items-center gap-2 sm:order-last sm:w-auto">
          <span className="relative block min-w-0 flex-1 sm:w-[220px] sm:flex-none">
            <label htmlFor="member-filter-q" className="sr-only">Tìm thành viên</label>
            <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
            <input id="member-filter-q" type="search" value={query.q} onChange={(e) => { setQuery({ q: e.target.value }); }} placeholder="Tìm tên hoặc email" className={`${FILTER} w-full pl-9 pr-3 placeholder:text-slate-500 dark:placeholder:text-slate-400`} />
          </span>
          <button
            type="button"
            onClick={() => setMoreFilters((v) => !v)}
            aria-expanded={moreFilters}
            aria-controls="member-more-filters"
            className={`relative flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold sm:hidden ${
              moreFilters || narrowed > 0
                ? 'border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-200'
                : 'border-slate-200 bg-white text-slate-700 dark:border-navy-600 dark:bg-navy-800 dark:text-slate-200'
            }`}
          >
            <SlidersHorizontal size={16} aria-hidden /> Lọc{narrowed > 0 && <span className="tabular-nums"> ({narrowed})</span>}
          </button>
        </div>
        <div id="member-more-filters" className={`${moreFilters ? 'grid' : 'hidden'} w-full grid-cols-2 gap-2 sm:ml-auto sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:justify-end`}>
          <label htmlFor="member-filter-team" className="sr-only">Lọc theo ban</label>
          <select id="member-filter-team" value={query.team} onChange={(e) => { setQuery({ team: e.target.value }); }} className={`${FILTER} sm:w-32`}>
            <option value="all">Mọi ban</option>
            <option value="none">Chưa có ban</option>
            {teams.map((t) => (
              <option key={t.id} value={String(t.id)}>{t.name}{t.archivedAt ? ' (đã lưu trữ)' : ''}</option>
            ))}
          </select>
          <label htmlFor="member-filter-role" className="sr-only">Lọc theo vai trò</label>
          <select id="member-filter-role" value={query.role} onChange={(e) => { setQuery({ role: e.target.value }); }} className={`${FILTER} sm:w-36`}>
            <option value="all">Mọi vai trò</option>
            <option value="none">Không có vai trò</option>
            {roles.map(([id, name]) => (
              <option key={id} value={String(id)}>{name}</option>
            ))}
          </select>
          <label htmlFor="member-filter-gen" className="sr-only">Lọc theo gen</label>
          <select id="member-filter-gen" value={query.gen} onChange={(e) => { setQuery({ gen: e.target.value }); }} className={`${FILTER} sm:w-28`}>
            <option value="all">Mọi gen</option>
            {gens.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
          {/* The order, on a phone only: from xl the table's headings sort. */}
          <span className="flex items-center gap-1 xl:hidden">
            <label htmlFor="member-sort" className="sr-only">Sắp xếp theo</label>
            <select id="member-sort" value={query.sort} onChange={(e) => setQuery({ sort: e.target.value as SortKey })} className={`${FILTER} min-w-0 flex-1`}>
              {(Object.keys(SORT_LABEL) as SortKey[]).map((k) => (
                <option key={k} value={k}>Xếp: {SORT_LABEL[k]}</option>
              ))}
            </select>
            <button type="button" onClick={() => setQuery({ desc: !query.desc })} aria-label={query.desc ? 'Xếp xuôi' : 'Xếp ngược'} className={`${ui.iconButton} shrink-0`}>
              {query.desc ? <ArrowDown size={16} /> : <ArrowUp size={16} />}
            </button>
          </span>
          {filtered && (
            <button type="button" onClick={() => { setQuery({ q: '', state: 'all', role: 'all', gen: 'all', team: 'all' }); }} className="col-span-2 -my-2 justify-self-start py-2 text-[13px] font-semibold text-brand-700 hover:underline dark:text-brand-300">
              Xoá bộ lọc
            </button>
          )}
        </div>
      </div>

      {/* Choosing (Plan BW): the bar sticks to the head of the list; what can be done to the chosen is in its menu. */}
      {selection.active && (
        <MemberBulkBar
          selected={selectedMembers}
          onClear={selection.clear}
          onExit={selection.exit}
          all={{ total: rows.length, checked: allShown, some: someShown, onToggle: toggleShown }}
          note={hiddenSelected > 0 ? `${hiddenSelected} người đã chọn đang bị bộ lọc ẩn.` : undefined}
        />
      )}

      {/* From xl: the table (Plan BD). Below it a list of rows: a tablet's 628 px could not hold the
          columns with real names and roles (02/10/2026), nor a laptop beside Cài đặt's column. */}
      <div className="hidden xl:block" style={paged.minHeight ? { minHeight: paged.minHeight + 44 } : undefined}>
        <table className="w-full text-left text-sm">
          <thead className={`text-xs font-medium text-slate-500 dark:text-slate-400 ${selection.active ? '' : 'sticky top-0 z-10 bg-white shadow-[0_1px_0_0_theme(colors.slate.100)] dark:bg-navy-800 dark:shadow-[0_1px_0_0_theme(colors.navy.700)]'}`}>
            <tr>
              {sortHeader('name', 'Thành viên')}
              {showRoles && sortHeader('roles', 'Vai trò')}
              {showTeam && <th className="px-3 py-3 font-medium">Ban</th>}
              {showGen && sortHeader('gen', 'Gen')}
              {showState && sortHeader('status', 'Trạng thái')}
              <th className="w-14 py-3 pl-3 pr-4 text-right font-medium"><span className="sr-only">Thao tác</span></th>
            </tr>
          </thead>
          <tbody ref={wideTable ? paged.listRef : undefined}>
            {shown.map((m) => (
              <tr
                key={m.memberId}
                data-testid="member-row"
                onClick={selection.active ? () => toggle(m.memberId) : undefined}
                className={`border-t border-slate-100 dark:border-navy-700 ${selection.active ? 'cursor-pointer' : ''} ${selected.has(m.memberId) ? 'bg-brand-50/60 dark:bg-brand-500/10' : ''}`}
              >
                <td className="px-3 py-1.5">
                  <span className="flex items-center gap-3">
                    <SelectAvatar selecting={selection.active} canSelect checked={selected.has(m.memberId)} onChange={() => toggle(m.memberId)} label={`Chọn ${m.fullName}`}>
                      <Avatar name={m.fullName} url={m.avatarUrl} className="h-8 w-8 text-xs" />
                    </SelectAvatar>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{m.fullName}</span>
                      {m.email && <span className="block truncate text-[13px] text-slate-500 dark:text-slate-400">{m.email}</span>}
                    </span>
                  </span>
                </td>
                {showRoles && <td className="px-3 py-1.5"><RolePills m={m} quiet /></td>}
                {showTeam && <td className="px-3 py-1.5" data-testid="member-team">
                  {teamName(m.teamId) ? <span className="text-slate-700 dark:text-slate-200">{teamName(m.teamId)}</span> : <span className="text-slate-500 dark:text-slate-400"><span aria-hidden>–</span><span className="sr-only">Chưa vào ban</span></span>}
                </td>}
                {showGen && <td className="whitespace-nowrap px-3 py-1.5 text-slate-700 dark:text-slate-200">{m.genName ?? <span className="text-slate-500 dark:text-slate-400">Chưa có</span>}</td>}
                {showState && <td className="px-3 py-1.5"><StateText m={m} quiet /></td>}
                <td className="py-1.5 pl-3 pr-4 text-right">{!selection.active && actionButton(m)}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr className="border-t border-slate-100 dark:border-navy-700">
                <td colSpan={2 + [showGen, showRoles, showTeam, showState].filter(Boolean).length} className="px-3 py-8 text-center text-slate-500 dark:text-slate-400">{empty}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Below xl: one row per member, in the same card. */}
      <div className="xl:hidden">
        <ul ref={wideTable ? undefined : paged.listRef} style={paged.minHeight ? { minHeight: paged.minHeight } : undefined}>
          {shown.map((m) => (
            <li
              key={m.memberId}
              data-testid="member-card"
              onClick={selection.active ? () => toggle(m.memberId) : undefined}
              className={`flex items-start gap-2 border-t border-slate-100 py-3 pl-3 pr-2 sm:pl-4 dark:border-navy-700 ${selection.active ? 'cursor-pointer' : ''} ${selected.has(m.memberId) ? 'bg-brand-50/60 dark:bg-brand-500/10' : ''}`}
            >
              <SelectAvatar selecting={selection.active} canSelect checked={selected.has(m.memberId)} onChange={() => toggle(m.memberId)} label={`Chọn ${m.fullName}`}>
                <Avatar name={m.fullName} url={m.avatarUrl} className="h-9 w-9 text-sm" />
              </SelectAvatar>
              {/* Three short lines at most: name and gen, email, then state, Ban and roles together. */}
              <div className="min-w-0 flex-1">
                <p className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <span className="truncate">{m.fullName}</span>
                  {showGen && <GenChip name={m.genName} />}
                </p>
                {m.email && <p className="truncate text-[13px] text-slate-500 dark:text-slate-400">{m.email}</p>}
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <StateText m={m} quiet />
                  {m.teamId && <span className="text-[13px] text-slate-600 dark:text-slate-300">{teamName(m.teamId)}</span>}
                  {m.status === 'active' && <RolePills m={m} quiet />}
                </div>
              </div>
              {!selection.active && actionButton(m)}
            </li>
          ))}
        </ul>
        {rows.length === 0 && <p className="border-t border-slate-100 px-4 py-8 text-center text-sm text-slate-500 dark:border-navy-700 dark:text-slate-400">{empty}</p>}
      </div>

      {/* What is shown, the rows per page and the pages (Plan BK). */}
      <div data-testid="member-count">
        <PageBar paged={paged} noun="người" />
      </div>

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
                      {m.fullName}
                    </p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">{m.email || 'Chưa có email'}</p>
                    <p className="mt-1"><StateText m={m} /></p>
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
    </SettingsCard>
  );
}
