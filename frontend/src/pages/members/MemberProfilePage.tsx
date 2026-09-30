import { friendlyError, type RoleHistoryEntry } from '@hbac/contract';
import { ArrowLeft, Camera, History, Loader2, Mail, NotebookPen, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { paths } from '../../routes/paths';
import { Avatar } from '../../components/ui/Avatar';
import { GenChip, RoleChips, StatusBadge } from '../../components/ui/MemberBadges';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { timeAgo } from '../../lib/time-ago';
import { useAvatarOf, useHandoverNotes, useMemberProfile, useSaveHandoverNote, useAppData } from '../../services/queries';
import { AvatarEditor } from '../settings/AvatarEditor';
import { MyAttendanceCard } from '../events/MyAttendanceCard';
import { ActivityPanel } from './ActivityPanel';
import * as ui from '../../components/ui/styles';
import { Spinner } from '../../components/ui/Spinner';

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
  const isMe = me?.memberId === memberId;
  // Activity: your own; anyone's for those who manage members or read the reports; your own Ban's for reports.team (Plan AL).
  const appData = useAppData().data;
  const theirTeam = appData?.members.find((m) => m.memberId === memberId)?.teamId ?? null;
  // Their Ban (Plan AL): who they are grouped with, shown to everyone like the gen.
  const teamName = appData?.teams.find((t) => t.id === theirTeam)?.name ?? '';
  const teammate = can('reports.team') && me?.teamId != null && theirTeam === me.teamId;
  const seesActivity = isMe || can('members.manage') || can('reports.view') || teammate;
  const [params, setParams] = useSearchParams();
  const tab = seesActivity && params.get('tab') === 'activity' ? 'activity' : 'profile';
  const avatarOf = useAvatarOf();
  const [editingAvatar, setEditingAvatar] = useState(false);

  if (isPending) return <Spinner area="page" />;
  if (isError || !p) return <p className="py-12 text-center text-sm text-slate-400">Không tìm thấy thành viên.</p>;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {/* The directory is gone (Plan X2): back to wherever the profile was opened from, else Thống kê. */}
      <button
        type="button"
        onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(paths.dashboard))}
        className="-my-2 inline-flex items-center gap-1 py-2 text-xs font-semibold text-slate-500 hover:text-brand-600 dark:text-slate-400"
      >
        <ArrowLeft size={14} /> Quay lại
      </button>

      <div className="flex items-start gap-4 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-navy-700 dark:bg-navy-800">
        {/* Your own picture is changed from here too; nobody else's (decided 29/09/2026). */}
        {isMe ? (
          <button
            type="button"
            onClick={() => setEditingAvatar(true)}
            title="Đổi ảnh đại diện"
            aria-label="Đổi ảnh đại diện"
            className="group relative shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
            data-testid="profile-avatar-edit"
          >
            <Avatar name={p.fullName} url={me?.avatarUrl} className="h-16 w-16 text-2xl" />
            <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-white ring-2 ring-white transition-colors group-hover:bg-brand-700 dark:ring-navy-800">
              <Camera size={12} />
            </span>
          </button>
        ) : (
          <Avatar name={p.fullName} url={avatarOf(p.memberId)} className="h-16 w-16 text-2xl" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">{p.fullName}</h2>
            <GenChip name={p.genName} />
            {teamName && (
              <span data-testid="profile-team" className="inline-flex whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-navy-700 dark:text-slate-300">
                Ban {teamName}
              </span>
            )}
            <StatusBadge status={p.status} active />
          </div>
          {/* Empty unless it is you, or you manage members: the server leaves it out. */}
          {p.email && (
            <a href={`mailto:${p.email}`} className="mt-1 -mb-2 inline-flex items-center gap-1.5 pb-2 pt-1 text-sm text-slate-500 hover:text-brand-600 dark:text-slate-400">
              <Mail size={14} /> {p.email}
            </a>
          )}
          {p.status === 'alumni' && (
            <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
              Rời CLB {p.leftAt ? new Date(p.leftAt).toLocaleDateString('vi-VN') : ''}
            </p>
          )}
          <div className="mt-3">
            {p.roles.length > 0 ? <RoleChips roles={p.roles} /> : <span className="text-xs text-slate-400">Không giữ vai trò nào</span>}
          </div>
        </div>
      </div>
      {editingAvatar && <AvatarEditor onClose={() => setEditingAvatar(false)} />}

      {seesActivity && (
        <div role="tablist" aria-label="Hồ sơ" className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-navy-800">
          {([
            ['profile', 'Hồ sơ'],
            ['activity', 'Hoạt động'],
          ] as const).map(([k, text]) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              onClick={() => setParams(k === 'activity' ? { tab: 'activity' } : {}, { replace: true })}
              className={`min-h-9 flex-1 rounded-lg px-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                tab === k ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-brand-300' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {text}
            </button>
          ))}
        </div>
      )}

      {tab === 'activity' && memberId ? (
        <ActivityPanel memberId={memberId} />
      ) : (
        <>
        {isMe && <MyAttendanceCard />}

        {isMe && p.roles.length > 0 && (
          <div className="space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
              <NotebookPen size={16} className="text-brand-600 dark:text-brand-400" /> Ghi chú bàn giao
            </h3>
            {p.roles.map((r) => (
              <HandoverNotesCard key={r.id} roleId={r.id} />
            ))}
          </div>
        )}

        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-navy-700 dark:bg-navy-800">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
            <History size={16} className="text-brand-600 dark:text-brand-400" /> Vai trò qua các gen
          </h3>
          {p.roleHistory.length === 0 ? (
            <p className="mt-3 text-sm text-slate-400">Chưa từng giữ vai trò nào.</p>
          ) : (
            <ol className="mt-4 space-y-3 border-l border-slate-200 pl-4 dark:border-navy-700" data-testid="role-history">
              {p.roleHistory.map((h, i) => (
                <li key={i} className="relative">
                  <span className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-navy-800 ${ACTION_DOT[h.action]}`} />
                  <p className="text-sm text-slate-700 dark:text-slate-200">
                    <span className="font-semibold">{ACTION_LABEL[h.action]}</span> {h.roleName}
                    {h.genName && <span className="text-slate-400"> · {h.genName}</span>}
                  </p>
                  <p className="text-xs text-slate-400">
                    {new Date(h.at).toLocaleDateString('vi-VN')}
                    {h.byName ? ` · bởi ${h.byName}` : ''}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </div>
        </>
      )}
    </div>
  );
}

/**
 * One role's handover notes: what predecessors wrote (read-only) and the
 * note for the current gen, which the current holder writes for whoever
 * comes next. Also used by the generations screen.
 */
export function HandoverNotesCard({ roleId }: { roleId: number }) {
  const { data, isPending } = useHandoverNotes(roleId);
  const save = useSaveHandoverNote();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const [draft, setDraft] = useState('');

  const current = data?.notes.find((n) => n.genId === data.currentGenId);
  const previous = data?.notes.filter((n) => n.genId !== data.currentGenId) ?? [];
  useEffect(() => setDraft(current?.content ?? ''), [current?.content]);

  const submit = async () => {
    try {
      await save.mutateAsync({ roleId, content: draft });
      toast.success('Đã lưu ghi chú bàn giao');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  if (isPending || !data) return <div className="h-24 animate-pulse rounded-2xl bg-slate-200 dark:bg-navy-800" />;

  return (
    <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800" data-testid={`notes-${data.roleName}`}>
      <p className="text-sm font-bold text-slate-700 dark:text-slate-100">{data.roleName}</p>

      {previous.length > 0 && (
        <div className="space-y-2">
          {previous.map((n) => (
            <details key={n.genId} className="rounded-xl bg-slate-50 p-3 dark:bg-navy-900" open={previous[0] === n}>
              <summary className="cursor-pointer text-xs font-semibold text-slate-600 dark:text-slate-300">
                {n.genName}
                {n.updatedByName ? ` · ${n.updatedByName}` : ''} · {timeAgo(n.updatedAt)}
              </summary>
              <p className="mt-2 whitespace-pre-line text-sm text-slate-700 dark:text-slate-200">{n.content}</p>
            </details>
          ))}
        </div>
      )}

      {data.canEdit ? (
        <div className="space-y-2">
          <label htmlFor={`note-${roleId}`} className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
            Ghi chú cho người kế nhiệm (gen hiện tại)
          </label>
          <textarea
            id={`note-${roleId}`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={5}
            maxLength={5000}
            placeholder="Việc đang dở, tài khoản và tài liệu của vai trò này để ở đâu, liên hệ quan trọng…"
            className={ui.field}
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-400">
              {current ? `Lưu lần cuối ${timeAgo(current.updatedAt)}${current.updatedByName ? ` bởi ${current.updatedByName}` : ''}` : 'Chưa có ghi chú cho gen này'}
            </span>
            <button
              onClick={() => void submit()}
              disabled={save.isPending || draft.trim() === (current?.content ?? '')}
              className="flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-xs font-bold text-white hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-40"
            >
              {save.isPending ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Lưu ghi chú
            </button>
          </div>
        </div>
      ) : (
        previous.length === 0 && <p className="text-xs text-slate-400">Chưa có ghi chú bàn giao nào.</p>
      )}
    </div>
  );
}
