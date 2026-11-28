import { friendlyError, type ImportMembersResult, type Member } from '@hbac/contract';
import { ArrowDown, ArrowUp, Loader2, MoreHorizontal, Upload, UserPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { getApi } from '../../api';
import { Avatar } from '../../components/ui/Avatar';
import { PageBar } from '../../components/ui/PageBar';
import { SelectAvatar } from '../../components/ui/SelectAvatar';
import { SelectToggle } from '../../components/ui/SelectToggle';
import { GenChips } from '../../components/ui/MemberBadges';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useMediaQuery } from '../../hooks/use-media-query';
import { usePaged } from '../../hooks/use-paged';
import { useSelection } from '../../hooks/use-selection';
import { useAppData, useGenChipsOf, useMemberAdmin, useSetMemberStatus } from '../../services/queries';
import { ImportMembersDialog } from './ImportMembersDialog';
import { LeaveSheet } from './LeaveSheet';
import { MemberBulkBar } from './MemberBulkBar';
import { DEFAULT_QUERY, filterMembers, readQuery, stateOf, tableRows, writeQuery, type SortKey, type TableQuery } from './member-table';
import { RoleAssignSheet } from './RoleAssignSheet';
import { RolePills, StateText } from './member-bits';
import { MemberActions } from './MemberActions';
import { MemberFilters } from './MemberFilters';
import { AddMemberForm, EditMemberDialog } from './MemberForms';
import { DeleteMemberDialog } from './MemberDelete';
import { SettingsCard } from './settings-ui';
import { SettingsActions, useSettingsAbout } from './settings-actions';
import { MemberLink } from '../../components/MemberLink';

interface Props {
  members: Member[];
  /** The list is still on its way: say so, never "no members" (UX audit, 17/10/2026). */
  loading?: boolean;
  onMembersChanged: () => void;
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
  // The dialog keeps its place in the history in the location's state.
  const { state: locationState } = useLocation();
  const setQuery = (patch: Partial<TableQuery>) => setParams((p) => writeQuery(p, { ...readQuery(p), ...patch }), { replace: true, state: locationState });
  const rows = useMemo(() => tableRows(members, query), [members, query.q, query.state, query.role, query.gen, query.team, query.sort, query.desc]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ban (Plan AL): a filter and a column, never a permission.
  const teams = useAppData().data?.teams ?? [];
  const teamName = (id: number | null) => (id === null ? '' : (teams.find((t) => t.id === id)?.name ?? ''));
  // A column whose every row says the same says nothing: each is drawn only when the rows differ in it
  // (all ordinary members, none in a Ban, one gen, all active leave their column out).
  const showGen = useMemo(() => new Set(rows.map((x) => (x.genIds ?? []).join(','))).size > 1, [rows]);
  const showRoles = rows.some((x) => x.status !== 'active' || x.roles.length > 0);
  const showTeam = rows.some((x) => x.teamId !== null && teamName(x.teamId));
  const showState = rows.some((x) => stateOf(x) !== 'active');
  // Every gen a member has been in, as labels (Plan CD).
  const genLabels = useGenChipsOf();
  const gens = genLabels.gens;
  const roles = useMemo(() => {
    const byId = new Map<number, string>();
    members.forEach((m) => m.roles.forEach((r) => byId.set(r.id, r.name)));
    return [...byId].sort((a, b) => a[1].localeCompare(b[1], 'vi'));
  }, [members]);

  // Under the title: "48 người, đang ở Gen 7". A gen still called by its default name ("Gen hiện tại") is not
  // repeated: it read "Gen hiện tại là gen hiện tại" (Plan CD).
  const currentGen = gens.find((g) => g.current)?.name;
  const current = members.filter((m) => m.status === 'active').length;
  useSettingsAbout(loading ? null : `${current} người${currentGen && currentGen.toLowerCase() !== 'gen hiện tại' ? `, đang ở ${currentGen}` : ''}`);

  // Chọn (Plan BN): the tick boxes and the bar of actions appear once the person presses Chọn.
  const selection = useSelection<string>();
  const selected = selection.selected;
  const selectedMembers = members.filter((m) => selected.has(m.memberId));
  const hiddenSelected = selectedMembers.filter((m) => !rows.includes(m)).length;
  const allShown = rows.length > 0 && rows.every((m) => selected.has(m.memberId));
  const someShown = rows.some((m) => selected.has(m.memberId));
  const toggle = selection.toggle;
  const toggleShown = () => selection.toggleEvery(rows.map((m) => m.memberId));

  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [actionMember, setActionMember] = useState<Member | null>(null);
  const [editing, setEditing] = useState<Member | null>(null);
  const [deleting, setDeleting] = useState<Member | null>(null);
  const [rolesFor, setRolesFor] = useState<Member | null>(null);
  const [leaving, setLeaving] = useState<Member | null>(null);
  const [importing, setImporting] = useState(false);

  const handleReset = async (m: Member) => {
    const ok = await confirm(
      `Gửi mail đặt lại mật khẩu cho "${m.fullName}" (${m.email})? Họ nhận một liên kết để đặt mật khẩu mới, dùng được một lần trong 15 phút.`,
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
      {adding && <AddMemberForm onAdded={onMembersChanged} />}

      <MemberFilters query={query} setQuery={setQuery} stateCounts={stateCounts} loading={loading} teams={teams} roles={roles} gens={gens} />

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
        {/* Fixed widths (28/11/2026): the name column took half the table and pushed the rest to the far right. The name
            takes what is left, so with fewer columns shown the ⋯ still sits at the right edge. */}
        <table className="w-full table-fixed text-left text-sm">
          <colgroup>
            <col />
            {showRoles && <col className="w-[30%]" />}
            {showTeam && <col className="w-[15%]" />}
            {showGen && <col className="w-[13%]" />}
            {showState && <col className="w-[13%]" />}
            <col className="w-14" />
          </colgroup>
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
                      <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100"><MemberLink memberId={m.memberId} plain={selection.active}>{m.fullName}</MemberLink></span>
                      {m.email && <span className="block truncate text-[13px] text-slate-500 dark:text-slate-400">{m.email}</span>}
                    </span>
                  </span>
                </td>
                {showRoles && <td className="px-3 py-1.5"><RolePills m={m} quiet /></td>}
                {showTeam && <td className="px-3 py-1.5" data-testid="member-team">
                  {teamName(m.teamId) ? <span className="text-slate-700 dark:text-slate-200">{teamName(m.teamId)}</span> : <span className="text-slate-500 dark:text-slate-400"><span aria-hidden>–</span><span className="sr-only">Chưa vào ban</span></span>}
                </td>}
                {showGen && <td className="px-3 py-1.5">{(m.genIds ?? []).length ? <GenChips chips={genLabels.ofIds(m.genIds)} /> : <span className="text-[13px] text-slate-500 dark:text-slate-400">Chưa có gen</span>}</td>}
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
                  {showGen && <GenChips chips={genLabels.ofIds(m.genIds ?? [])} />}
                </p>
                {m.email && <p className="truncate text-[13px] text-slate-500 dark:text-slate-400">{m.email}</p>}
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <StateText m={m} quiet />
                  {m.teamId && <span className="text-[13px] text-slate-600 dark:text-slate-300">{teamName(m.teamId)}</span>}
                  {/* A phone's row says roles only when there are some: three short lines, not a word on every row. */}
                  {m.status === 'active' && m.roles.length > 0 && <RolePills m={m} quiet />}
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

      {/* Per-member actions, opened by the ⋯ button. */}
      {actionMember && (
        <MemberActions
          member={actionMember}
          isMe={actionMember.memberId === me?.memberId}
          canReset={can('members.resetPassword')}
          onClose={() => setActionMember(null)}
          onEdit={() => setEditing(actionMember)}
          onReset={() => void handleReset(actionMember)}
          onRoles={() => setRolesFor(actionMember)}
          onLeave={() => setLeaving(actionMember)}
          onReturn={() => void handleReturn(actionMember)}
          onToggleActive={() => void handleToggleActive(actionMember)}
          onDelete={can('members.delete') ? () => setDeleting(actionMember) : undefined}
        />
      )}
      {editing && <EditMemberDialog member={editing} onClose={() => setEditing(null)} onSaved={onMembersChanged} />}
      {deleting && <DeleteMemberDialog member={deleting} onClose={() => setDeleting(null)} onDeleted={onMembersChanged} onLeave={() => setLeaving(deleting)} />}

      {importing && <ImportMembersDialog members={members} onClose={() => setImporting(false)} onAdded={onImported} />}
      {rolesFor && <RoleAssignSheet member={rolesFor} onClose={() => setRolesFor(null)} />}
      {leaving && <LeaveSheet member={leaving} onClose={() => setLeaving(null)} />}
    </SettingsCard>
  );
}
