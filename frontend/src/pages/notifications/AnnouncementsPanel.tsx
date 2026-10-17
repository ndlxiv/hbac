import { friendlyError, type Announcement, type Audience } from '@hbac/contract';
import { BadgeCheck, Eye, Loader2, Mail, Megaphone, Send, Trash2, Users } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { timeAgo } from '../../lib/time-ago';
import {
  useAnnouncements, useDeleteAnnouncement, useSendAnnouncement,
} from '../../services/queries';
import { AudiencePicker, audienceProblem, audienceSummary } from '../../components/AudiencePicker';
import { EmailProgressDialog } from './EmailProgressDialog';
import { ReceiptsDialog } from './ReceiptsDialog';
import * as ui from '../../components/ui/styles';

const INPUT = ui.field;

/** Compose a hand-written notification, and see / withdraw the ones already sent. */
export function AnnouncementsPanel() {
  const toast = useToast();
  const confirm = useConfirm();
  const { member } = useAuth();
  // Only the sender (and administrators) withdraw, see readers, send emails; the server checks the same.
  const isAdmin = member?.roles.some((r) => r.isSystem) ?? false;
  const owns = (a: Announcement) => isAdmin || a.createdById === member?.memberId;
  const handleAuthError = useAuthGuard();
  const send = useSendAnnouncement();
  const del = useDeleteAnnouncement();
  const { data: sent, isPending } = useAnnouncements();

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<Audience>({ kind: 'all' });
  const [deleteBusy, setDeleteBusy] = useState<number | null>(null);
  const [requireAck, setRequireAck] = useState(false);
  const [receiptsOf, setReceiptsOf] = useState<Announcement | null>(null);
  const [sendEmail, setSendEmail] = useState(false);
  const [emailing, setEmailing] = useState<Announcement | null>(null);

  const submit = async () => {
    if (!title.trim()) return toast.error('Nhập tiêu đề thông báo');
    const problem = audienceProblem(audience);
    if (problem) return toast.error(problem);
    const who = audienceSummary(audience);
    const ok = sendEmail
      ? await confirm(`Gửi "${title.trim()}" tới ${who} trên HBAC Hub và gửi email tới từng người?`, {
          title: 'Xác nhận gửi email',
          confirmText: 'Gửi kèm email',
        })
      : await confirm(`Gửi "${title.trim()}" tới ${who}?`, { title: 'Gửi thông báo', confirmText: 'Gửi' });
    if (!ok) return;
    try {
      const a = await send.mutateAsync({ title, body, audience, requireAck, sendEmail });
      toast.success(`Đã gửi tới ${a.recipientCount} người`);
      if (sendEmail) setEmailing(a);
      setTitle('');
      setBody('');
      setRequireAck(false);
      setSendEmail(false);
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

  return (
    // Writing at the left, what was sent at the right, from xl (as drawn, Plan BD).
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
          <Megaphone size={16} className="text-brand-700 dark:text-brand-400" /> Soạn thông báo
        </h2>
        <div>
          <label htmlFor="ann-title" className={ui.label}>
            Tiêu đề
          </label>
          <input id="ann-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={INPUT} />
        </div>
        <div>
          <label htmlFor="ann-body" className={ui.label}>
            Nội dung
          </label>
          <textarea id="ann-body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} rows={4} className={INPUT} />
          <p className="mt-1 text-right text-xs text-slate-500 dark:text-slate-400">{body.length}/2000</p>
        </div>

        <AudiencePicker label="Người nhận" value={audience} onChange={setAudience} />

        {/* Two choices side by side, each saying what it does (as drawn, Plan BD). */}
        <div className="grid gap-2 sm:grid-cols-2">
          {([
            [requireAck, setRequireAck, 'Yêu cầu xác nhận đã đọc', '"Đánh dấu đã đọc tất cả" không bỏ qua được'],
            [sendEmail, setSendEmail, 'Gửi kèm email', 'Gửi theo từng lượt 15 mail'],
          ] as const).map(([on, set, text, hint]) => (
            <label key={text} className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 ${on ? 'border-brand-200 bg-brand-50 dark:border-brand-500/40 dark:bg-brand-500/10' : 'border-slate-200 dark:border-navy-700'}`}>
              <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="mt-0.5" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-700 dark:text-slate-200">{text}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">{hint}</span>
              </span>
            </label>
          ))}
        </div>

        <button
          onClick={() => void submit()}
          disabled={send.isPending}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 min-h-11 py-2 text-sm font-bold text-white hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:opacity-60"
        >
          {send.isPending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Gửi thông báo
        </button>
      </div>

      <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
        <h2 className="text-sm font-bold text-slate-700 dark:text-slate-200">Đã gửi</h2>
        {isPending && <Loader2 size={20} className="mx-auto animate-spin text-brand-700 dark:text-brand-300" />}
        {!isPending && (sent?.length ?? 0) === 0 && (
          <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">Chưa gửi thông báo nào</p>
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
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1"><Users size={11} /> {a.audienceLabel}</span>
                {owns(a) ? (
                  <button
                    onClick={() => setReceiptsOf(a)}
                    data-testid="receipts-open"
                    className="-my-1 flex items-center gap-1 rounded-md py-1 font-semibold text-brand-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:text-brand-300"
                  >
                    <Eye size={11} /> Đã đọc {a.readCount}/{a.recipientCount}
                  </button>
                ) : (
                  <span className="flex items-center gap-1"><Eye size={11} /> Đã đọc {a.readCount}/{a.recipientCount}</span>
                )}
                {a.email && (
                  <span className="flex items-center gap-1" data-testid="announcement-email">
                    <Mail size={11} /> Email {a.email.sent}/{a.email.sent + a.email.failed + a.email.pending}
                    {a.email.pending > 0 && owns(a) && (
                      <button
                        onClick={() => setEmailing(a)}
                        className="-my-1 ml-1 rounded-md py-1 font-semibold text-brand-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:text-brand-300"
                      >
                        Gửi tiếp email
                      </button>
                    )}
                  </span>
                )}
                {a.requireAck && (
                  <span className="flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                    <BadgeCheck size={11} /> Yêu cầu xác nhận
                  </span>
                )}
                <span>{a.createdByName} · {timeAgo(a.createdAt)}</span>
              </p>
            </div>
            {owns(a) && (
            <button
              onClick={() => void withdraw(a.id, a.title)}
              disabled={deleteBusy === a.id}
              aria-label={`Thu hồi: ${a.title}`}
              title="Thu hồi"
              className="rounded-lg p-2 text-slate-500 dark:text-slate-400 hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
            >
              {deleteBusy === a.id ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
            </button>
            )}
          </div>
        ))}
      </div>
      {emailing && <EmailProgressDialog announcement={emailing} onClose={() => setEmailing(null)} />}
      {receiptsOf && <ReceiptsDialog announcement={receiptsOf} onClose={() => setReceiptsOf(null)} />}
    </div>
  );
}
