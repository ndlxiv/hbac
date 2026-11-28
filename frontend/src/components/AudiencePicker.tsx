import type { Audience } from '@hbac/contract';
import { Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { fold } from '../pages/members/directory-filter';
import * as ui from './ui/styles';
import { useAppData, useRoles } from '../services/queries';

/**
 * Who something is for: the whole club, some roles, some Ban (Plan AL), or chosen members.
 * One picker for every place that needs it (announcements, events), matching
 * the one server rule, sanitizeAudience; alumni are never offered.
 */

type Kind = Audience['kind'];

const CHIP = 'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors';
const ON = 'border-brand-300 bg-brand-50 dark:border-brand-500/40 dark:bg-brand-500/10';
const OFF = 'border-slate-200 dark:border-navy-700';

/** Why an audience cannot be used yet, or null when it can. */
export function audienceProblem(a: Audience): string | null {
  if (a.kind === 'roles' && a.roleIds.length === 0) return 'Chọn ít nhất một vai trò';
  if (a.kind === 'teams' && a.teamIds.length === 0) return 'Chọn ít nhất một ban';
  if (a.kind === 'members' && a.memberIds.length === 0) return 'Chọn ít nhất một thành viên';
  return null;
}

/** "toàn bộ thành viên đang hoạt động", "2 vai trò đã chọn", "5 thành viên". */
export function audienceSummary(a: Audience): string {
  if (a.kind === 'all') return 'toàn bộ thành viên đang hoạt động';
  if (a.kind === 'teams') return `${a.teamIds.length} ban đã chọn`;
  return a.kind === 'roles' ? `${a.roleIds.length} vai trò đã chọn` : `${a.memberIds.length} thành viên`;
}

export function AudiencePicker({ value, onChange, label }: { value: Audience; onChange: (a: Audience) => void; label: string }) {
  const { data: roles } = useRoles();
  const { data: appData } = useAppData();
  const activeMembers = useMemo(() => (appData?.members ?? []).filter((m) => m.active && m.status === 'active'), [appData]);
  const roleIds = value.kind === 'roles' ? value.roleIds : [];
  const teamIds = value.kind === 'teams' ? value.teamIds : [];
  // Current Ban, each with how many current members it reaches (alumni never do).
  const teams = useMemo(
    () =>
      (appData?.teams ?? [])
        .filter((t) => !t.archivedAt)
        .map((t) => ({ ...t, reach: activeMembers.filter((m) => m.teamId === t.id).length })),
    [appData, activeMembers],
  );
  const memberIds = value.kind === 'members' ? value.memberIds : [];
  // Chọn người: a search by name without accents (28/11/2026: a club of a hundred was a long list to scroll).
  const [q, setQ] = useState('');
  const shownMembers = useMemo(() => {
    const needle = fold(q.trim());
    return needle ? activeMembers.filter((m) => fold(m.fullName).includes(needle)) : activeMembers;
  }, [activeMembers, q]);

  const setKind = (k: Kind) => {
    if (k === value.kind) return;
    onChange(
      k === 'all' ? { kind: 'all' } : k === 'roles' ? { kind: 'roles', roleIds: [] } : k === 'teams' ? { kind: 'teams', teamIds: [] } : { kind: 'members', memberIds: [] },
    );
  };
  const flip = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  // A segmented bar, as drawn (Plan BF).
  const kindButton = (k: Kind, text: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={value.kind === k}
      onClick={() => setKind(k)}
      className={`min-h-9 flex-1 whitespace-nowrap rounded-lg px-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
        value.kind === k
          ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-brand-300'
          : 'text-slate-600 hover:text-slate-800 dark:text-slate-300 dark:hover:text-slate-100'
      }`}
    >
      {text}
    </button>
  );

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{label}</p>
      <div role="radiogroup" aria-label={label} className="grid max-w-full grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 sm:flex dark:bg-navy-900">
        {kindButton('all', 'Cả CLB')}
        {kindButton('teams', 'Theo ban')}
        {kindButton('roles', 'Theo vai trò')}
        {kindButton('members', 'Chọn người')}
      </div>
      {value.kind === 'all' && (
        <p className="text-xs text-slate-500 dark:text-slate-400">{activeMembers.length} thành viên hiện tại. Cựu thành viên không nhận thông báo chung.</p>
      )}

      {value.kind === 'teams' && (
        <div className="grid gap-2 sm:grid-cols-2">
          {teams.map((t) => (
            <label key={t.id} className={`${CHIP} ${teamIds.includes(t.id) ? ON : OFF} text-slate-700 dark:text-slate-200`}>
              <input type="checkbox" checked={teamIds.includes(t.id)} onChange={() => onChange({ kind: 'teams', teamIds: flip(teamIds, t.id) })} />
              <span className="flex-1">{t.name}</span>
              <span className="text-xs text-slate-500 dark:text-slate-400">{t.reach} người</span>
            </label>
          ))}
        </div>
      )}

      {value.kind === 'roles' && (
        <div className="grid gap-2 sm:grid-cols-2">
          {roles?.map((r) => (
            <label key={r.id} className={`${CHIP} ${roleIds.includes(r.id) ? ON : OFF} text-slate-700 dark:text-slate-200`}>
              <input
                type="checkbox"
                checked={roleIds.includes(r.id)}
                onChange={() => onChange({ kind: 'roles', roleIds: flip(roleIds, r.id) })}
              />
              <span className="flex-1">{r.name}</span>
              <span className="text-xs text-slate-500 dark:text-slate-400">{r.memberCount} người</span>
            </label>
          ))}
        </div>
      )}

      {value.kind === 'members' && (
        <div className="relative">
          <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
          <input
            type="search"
            enterKeyHint="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm theo tên"
            aria-label="Tìm thành viên theo tên"
            className={`${ui.field} pl-9 pr-9`}
            data-testid="audience-member-search"
          />
          {q && (
            <button type="button" onClick={() => setQ('')} aria-label="Xoá tìm kiếm" className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-500 hover:text-slate-700 dark:text-slate-400">
              <X size={15} aria-hidden />
            </button>
          )}
        </div>
      )}
      {value.kind === 'members' && (
        <p className="text-xs text-slate-500 dark:text-slate-400" aria-live="polite">
          Đã chọn {memberIds.length} người{q.trim() ? `, ${shownMembers.length} người khớp "${q.trim()}"` : ''}
        </p>
      )}
      {value.kind === 'members' && shownMembers.length === 0 && (
        // What the empty list means: a search found no one, the list is still loading, or the club has nobody current.
        <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-sm text-slate-500 dark:border-navy-700 dark:text-slate-400">
          {q.trim() ? 'Không có thành viên nào khớp.' : appData ? 'CLB chưa có thành viên đang hoạt động.' : 'Đang tải danh sách thành viên…'}
        </p>
      )}
      {value.kind === 'members' && shownMembers.length > 0 && (
        <div className="grid max-h-60 gap-2 overflow-y-auto sm:grid-cols-2" data-testid="audience-members">
          {shownMembers.map((m) => (
            <label key={m.memberId} className={`${CHIP} ${memberIds.includes(m.memberId) ? ON : OFF} text-slate-700 dark:text-slate-200`}>
              <input
                type="checkbox"
                checked={memberIds.includes(m.memberId)}
                onChange={() => onChange({ kind: 'members', memberIds: flip(memberIds, m.memberId) })}
              />
              {m.fullName}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
