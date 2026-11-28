import type { ActivityPeriod, RoleHistoryEntry } from '@hbac/contract';
import { Camera, History, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Avatar } from '../../components/ui/Avatar';
import { AvatarZoom } from '../../components/ui/AvatarZoom';
import { GenChips, StatusBadge } from '../../components/ui/MemberBadges';
import { useAuth } from '../../contexts/auth';
import { useAvatarOf, useMemberProfile, useAppData, useGenChipsOf } from '../../services/queries';
import { AvatarEditor } from '../settings/AvatarEditor';
import { MyAttendanceCard } from '../events/MyAttendanceCard';
import { ActivityPanel, PeriodPicker } from './ActivityPanel';
import * as ui from '../../components/ui/styles';
import { Spinner } from '../../components/ui/Spinner';
import { Tabs } from '../../components/ui/Tabs';

const ACTION_LABEL: Record<RoleHistoryEntry['action'], string> = {
  grant: 'Nhận vai trò',
  keep: 'Tiếp tục giữ',
  revoke: 'Thôi giữ',
};

const ACTION_DOT: Record<RoleHistoryEntry['action'], string> = {
  grant: 'bg-emerald-500',
  keep: 'bg-brand-500',
  revoke: 'bg-slate-400',
};

export function MemberProfilePage() {
  const { memberId } = useParams();
  const navigate = useNavigate();
  const { member: me, can } = useAuth();
  const { data: p, isPending, isError } = useMemberProfile(memberId);
  const isMe = me?.memberId === p?.memberId;
  // Activity: your own; anyone's for those who manage members or read the reports; your own Ban's for reports.team (Plan AL).
  const appData = useAppData().data;
  const theirTeam = appData?.members.find((m) => m.memberId === p?.memberId)?.teamId ?? null;
  // Their Ban (Plan AL): who they are grouped with, shown to everyone like the gen.
  const teamName = appData?.teams.find((t) => t.id === theirTeam)?.name ?? '';
  const teammate = can('reports.team') && me?.teamId != null && theirTeam === me.teamId;
  const seesActivity = isMe || can('members.manage') || can('reports.view') || teammate;
  const [params, setParams] = useSearchParams();
  const tab = seesActivity && params.get('tab') === 'activity' ? 'activity' : 'profile';
  const avatarOf = useAvatarOf();
  const genLabels = useGenChipsOf();
  const [editingAvatar, setEditingAvatar] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [period, setPeriod] = useState<ActivityPeriod>('gen');

  useEffect(() => {
    if (p?.publicId && memberId !== p.publicId) navigate(`/members/${p.publicId}${window.location.search}`, { replace: true });
  }, [memberId, navigate, p?.publicId]);

  if (isPending) return <Spinner area="page" />;
  if (isError || !p) return <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">Không tìm thấy thành viên.</p>;

  return (
    // As drawn (Plan BF): a table's width, the person in a card with a large picture, then the two
    // tabs and the period on one row.
    <div className={`${ui.page.manage} space-y-4`}>
      <div className="flex items-center gap-5 rounded-2xl border border-slate-100 bg-white p-5 dark:border-navy-700 dark:bg-navy-800">
        {/* Your own picture is changed from here too; nobody else's (decided 29/09/2026). */}
        {isMe ? (
          <button
            type="button"
            onClick={() => setEditingAvatar(true)}
            title="Đổi ảnh đại diện"
            aria-label="Đổi ảnh đại diện"
            className="group relative shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400"
            data-testid="profile-avatar-edit"
          >
            <Avatar name={p.fullName} url={me?.avatarUrl} className="h-20 w-20 text-3xl" />
            <span className="absolute -bottom-0.5 -right-0.5 flex h-[30px] w-[30px] items-center justify-center rounded-full bg-brand-700 text-white ring-[3px] ring-white transition-colors group-hover:bg-brand-800 dark:ring-navy-800">
              <Camera size={14} />
            </span>
          </button>
        ) : avatarOf(p.memberId) ? (
          // Someone else's picture opens large (Plan CX); with no picture there is nothing to open.
          <button
            type="button"
            onClick={() => setZoomed(true)}
            title="Xem ảnh"
            aria-label={`Xem ảnh của ${p.fullName}`}
            className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400"
            data-testid="profile-avatar-zoom"
          >
            <Avatar name={p.fullName} url={avatarOf(p.memberId)} className="h-20 w-20 text-3xl" />
          </button>
        ) : (
          <Avatar name={p.fullName} url={null} className="h-20 w-20 text-3xl" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">{p.fullName}</h2>
            {/* Every gen they have been in (Plan CD), or the one they joined in when the app data has not come yet. */}
            {genLabels.ofMember(p.memberId).length ? <GenChips chips={genLabels.ofMember(p.memberId)} /> : p.genName && <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600 dark:bg-navy-700 dark:text-slate-300">{p.genName}</span>}
            {teamName && (
              <span data-testid="profile-team" className="inline-flex whitespace-nowrap rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                Ban {teamName}
              </span>
            )}
            <StatusBadge status={p.status} active />
          </div>
          {/* Empty unless it is you, or you manage members: the server leaves it out. */}
          {p.email && (
            <a href={`mailto:${p.email}`} className="-mb-1 inline-block max-w-full py-1 text-sm font-semibold text-brand-700 [overflow-wrap:anywhere] hover:underline dark:text-brand-300">
              {p.email}
            </a>
          )}
          {/* One's own picture: pressing it changes it, so seeing it large is its own button (Plan CX). */}
          {isMe && me?.avatarUrl && (
            <button type="button" onClick={() => setZoomed(true)} className={`-mb-1 inline-block py-1 text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300 ${p.email ? "ml-3" : ""}`} data-testid="profile-avatar-view">
              Xem ảnh
            </button>
          )}
          {p.status === 'alumni' && (
            <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
              Rời CLB {p.leftAt ? new Date(p.leftAt).toLocaleDateString('vi-VN') : ''}
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {p.roles.length > 0 ? p.roles.map((r) => (
              <span key={r.id} className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-navy-700 dark:text-slate-300">
                {r.isSystem && <ShieldCheck size={14} aria-hidden />} {r.name}
              </span>
            )) : <span className="text-xs text-slate-500 dark:text-slate-400">Không giữ vai trò nào</span>}
          </div>
        </div>
      </div>
      {editingAvatar && <AvatarEditor onClose={() => setEditingAvatar(false)} />}
      {zoomed && (isMe ? me?.avatarUrl : avatarOf(p.memberId)) && (
        <AvatarZoom name={p.fullName} url={(isMe ? me?.avatarUrl : avatarOf(p.memberId))!} onClose={() => setZoomed(false)} />
      )}

      {seesActivity && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Tabs
            label="Hồ sơ"
            items={[{ key: 'profile', label: 'Hồ sơ' }, { key: 'activity', label: 'Hoạt động' }]}
            value={tab}
            onChange={(k) => setParams(k === 'activity' ? { tab: 'activity' } : {}, { replace: true })}
          />
          {tab === 'activity' && <PeriodPicker value={period} onChange={setPeriod} />}
        </div>
      )}

      {tab === 'activity' && memberId ? (
        <ActivityPanel memberId={memberId} period={period} onPeriod={setPeriod} />
      ) : (
        <>
        {/* What is already here comes first; what is read after it (notes, attendance) follows, so its
            arrival never pushes the page down (CLS 0.15, 17/10/2026). */}
        <div className="rounded-2xl border border-slate-100 bg-white p-5 dark:border-navy-700 dark:bg-navy-800">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
            <History size={16} className="text-brand-700 dark:text-brand-400" /> Vai trò qua các gen
          </h3>
          {p.roleHistory.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Chưa từng giữ vai trò nào.</p>
          ) : (
            <ol className="mt-4 space-y-3 border-l border-slate-200 pl-4 dark:border-navy-700" data-testid="role-history">
              {p.roleHistory.map((h, i) => (
                <li key={i} className="relative">
                  <span className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-navy-800 ${ACTION_DOT[h.action]}`} />
                  <p className="text-sm text-slate-700 dark:text-slate-200">
                    <span className="font-semibold">{ACTION_LABEL[h.action]}</span> {h.roleName}
                    {h.genName && <span className="text-slate-500 dark:text-slate-400"> ({h.genName})</span>}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {new Date(h.at).toLocaleDateString('vi-VN')}
                    {h.byName ? `, bởi ${h.byName}` : ''}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </div>

        {isMe && <MyAttendanceCard />}
        </>
      )}
    </div>
  );
}
