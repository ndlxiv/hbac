import { friendlyError, type Announcement, type Audience } from '@hbac/contract';
import { BadgeCheck, Eye, Loader2, Megaphone, Send, Trash2, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { timeAgo } from '../../lib/time-ago';
import {
  useAnnouncements, useAppData, useDeleteAnnouncement, useRoles, useSendAnnouncement,
} from '../../services/queries';
import { ReceiptsDialog } from './ReceiptsDialog';

type Kind = Audience['kind'];

const INPUT =
  'w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-brand-500 dark:border-navy-600 dark:bg-navy-900 dark:text-slate-100';

const CHIP =
  'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors';

/** Compose a hand-written notification, and see / withdraw the ones already sent. */
export function AnnouncementsPanel() {
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const send = useSendAnnouncement();
  const del = useDeleteAnnouncement();
  const { data: sent, isPending } = useAnnouncements();
  const { data: roles } = useRoles();
  const { data: appData } = useAppData();
  const activeMembers = useMemo(() => (appData?.members ?? []).filter((m) => m.active && m.status === 'active'), [appData]);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [kind, setKind] = useState<Kind>('all');
  const [roleIds, setRoleIds] = useState<Set<number>>(new Set());
  const [memberIds, setMemberIds] = useState<Set<string>>(new Set());
  const [deleteBusy, setDeleteBusy] = useState<number | null>(null);
  const [requireAck, setRequireAck] = useState(false);
  const [receiptsOf, setReceiptsOf] = useState<Announcement | null>(null);

  const toggle = <T,>(set: Set<T>, v: T) => {
    const next = new Set(set);
    if (next.has(v)) next.delete(v);
    else next.add(v);
    return next;
  };

  const audience = (): Audience =>
    kind === 'all'
      ? { kind: 'all' }
      : kind === 'roles'
        ? { kind: 'roles', roleIds: [...roleIds] }
        : { kind: 'members', memberIds: [...memberIds] };

  const submit = async () => {
    if (!title.trim()) return toast.error('Nhập tiêu đề thông báo');
    if (kind === 'roles' && roleIds.size === 0) return toast.error('Chọn ít nhất một vai trò');
    if (kind === 'members' && memberIds.size === 0) return toast.error('Chọn ít nhất một người nhận');
    const who = kind === 'all' ? 'toàn bộ thành viên đang hoạt động' : kind === 'roles' ? `${roleIds.size} vai trò đã chọn` : `${memberIds.size} thành viên`;
    const ok = await confirm(`Gửi "${title.trim()}" tới ${who}?`, { title: 'Gửi thông báo', confirmText: 'Gửi' });
    if (!ok) return;
    try {
      const a = await send.mutateAsync({ title, body, audience: audience(), requireAck });
      toast.success(`Đã gửi tới ${a.recipientCount} người`);
      setTitle('');
      setBody('');
      setRequireAck(false);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  const withdraw = async (id: number, t: string) => {
    const ok = await confirm(`Thu hồi "${t}"? Thông báo sẽ biến mất khỏi hộp thư của mọi người nhận.`, {
      title: 'Thu hồi thông báo',
      danger: true,
      confirmText: 'Thu hồi',
    });
    if (!ok) return;
    setDeleteBusy(id);
    try {
      await del.mutateAsync(id);
      toast.success('Đã thu hồi');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setDeleteBusy(null);
    }
  };

  const kindButton = (k: Kind, label: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={kind === k}
      onClick={() => setKind(k)}
      className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
        kind === k
          ? 'bg-brand-600 text-white'
          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200 dark:hover:bg-navy-600'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
          <Megaphone size={16} className="text-brand-600 dark:text-brand-400" /> Soạn thông báo
        </h3>
        <div>
          <label htmlFor="ann-title" className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
            Tiêu đề
          </label>
          <input id="ann-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={INPUT} />
        </div>
        <div>
          <label htmlFor="ann-body" className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
            Nội dung
          </label>
          <textarea id="ann-body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} rows={4} className={INPUT} />
          <p className="mt-1 text-right text-xs text-slate-400">{body.length}/2000</p>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Người nhận</p>
          <div role="radiogroup" aria-label="Người nhận" className="flex flex-wrap gap-2">
            {kindButton('all', 'Cả CLB')}
            {kindButton('roles', 'Theo vai trò')}
            {kindButton('members', 'Chọn thành viên')}
          </div>

          {kind === 'roles' && (
            <div className="grid gap-2 sm:grid-cols-2">
              {roles?.map((r) => (
                <label
                  key={r.id}
                  className={`${CHIP} ${roleIds.has(r.id) ? 'border-brand-300 bg-brand-50 dark:border-brand-500/40 dark:bg-brand-500/10' : 'border-slate-200 dark:border-navy-700'} text-slate-700 dark:text-slate-200`}
                >
                  <input
                    type="checkbox"
                    checked={roleIds.has(r.id)}
                    onChange={() => setRoleIds((s) => toggle(s, r.id))}
                    className="h-4 w-4 rounded text-brand-600"
                  />
                  <span className="flex-1">{r.name}</span>
                  <span className="text-xs text-slate-400">{r.memberCount} người</span>
                </label>
              ))}
            </div>
          )}

          {kind === 'members' && (
            <div className="grid max-h-60 gap-2 overflow-y-auto sm:grid-cols-2">
              {activeMembers.map((m) => (
                <label
                  key={m.memberId}
                  className={`${CHIP} ${memberIds.has(m.memberId) ? 'border-brand-300 bg-brand-50 dark:border-brand-500/40 dark:bg-brand-500/10' : 'border-slate-200 dark:border-navy-700'} text-slate-700 dark:text-slate-200`}
                >
                  <input
                    type="checkbox"
                    checked={memberIds.has(m.memberId)}
                    onChange={() => setMemberIds((s) => toggle(s, m.memberId))}
                    className="h-4 w-4 rounded text-brand-600"
                  />
                  {m.fullName}
                </label>
              ))}
            </div>
          )}
        </div>

        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-700 dark:border-navy-700 dark:text-slate-200">
          <input
            type="checkbox"
            checked={requireAck}
            onChange={(e) => setRequireAck(e.target.checked)}
            className="h-4 w-4 rounded text-brand-600"
          />
          Yêu cầu xác nhận đã đọc
        </label>

        <button
          onClick={() => void submit()}
          disabled={send.isPending}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 py-2.5 text-sm font-bold text-white hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-60"
        >
          {send.isPending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Gửi thông báo
        </button>
        <p className="text-xs text-slate-400">
          Chỉ gửi trong app (icon chuông), không gửi email. Người vào CLB sau sẽ không thấy thông báo đã gửi trước đó.
        </p>
      </div>

      <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
        <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">Đã gửi</h3>
        {isPending && <Loader2 size={20} className="mx-auto animate-spin text-brand-500" />}
        {!isPending && (sent?.length ?? 0) === 0 && (
          <p className="py-6 text-center text-sm text-slate-400">Chưa gửi thông báo nào</p>
        )}
        {sent?.map((a) => (
          <div
            key={a.id}
            data-testid="announcement"
            className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-navy-700 dark:bg-navy-900"
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-slate-700 dark:text-slate-100">{a.title}</p>
              {a.body && <p className="mt-0.5 line-clamp-2 whitespace-pre-line text-xs text-slate-500 dark:text-slate-400">{a.body}</p>}
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                <span className="flex items-center gap-1"><Users size={11} /> {a.audienceLabel}</span>
                <button
                  onClick={() => setReceiptsOf(a)}
                  data-testid="receipts-open"
                  className="-my-1 flex items-center gap-1 rounded-md py-1 font-semibold text-brand-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 dark:text-brand-300"
                >
                  <Eye size={11} /> Đã đọc {a.readCount}/{a.recipientCount}
                </button>
                {a.requireAck && (
                  <span className="flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-300">
                    <BadgeCheck size={11} /> Yêu cầu xác nhận
                  </span>
                )}
                <span>{a.createdByName} · {timeAgo(a.createdAt)}</span>
              </p>
            </div>
            <button
              onClick={() => void withdraw(a.id, a.title)}
              disabled={deleteBusy === a.id}
              aria-label={`Thu hồi: ${a.title}`}
              title="Thu hồi"
              className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
            >
              {deleteBusy === a.id ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
            </button>
          </div>
        ))}
      </div>
      {receiptsOf && <ReceiptsDialog announcement={receiptsOf} onClose={() => setReceiptsOf(null)} />}
    </div>
  );
}
