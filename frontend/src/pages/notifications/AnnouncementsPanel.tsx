import { friendlyError, type Announcement, type Audience } from '@hbac/contract';
import { Loader2, Send, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { timeAgo } from '../../lib/time-ago';
import {
  useAnnouncements, useAppData, useDeleteAnnouncement, useSendAnnouncement,
} from '../../services/queries';
import { audienceReach } from '../../components/audience-reach';
import { AudiencePicker, audienceProblem, audienceSummary } from '../../components/AudiencePicker';
import { EmailProgressDialog } from './EmailProgressDialog';
import { ReceiptsDialog } from './ReceiptsDialog';
import * as ui from '../../components/ui/styles';
import { MemberLink } from '../../components/MemberLink';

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
  const members = useAppData().data?.members ?? [];

  // Below xl the form waits behind a button (Plan BY): it filled the screen and pushed what was sent out of sight.
  const [params, setParams] = useSearchParams();
  const [composing, setComposing] = useState(false);
  useEffect(() => {
    if (!params.has('compose')) return;
    setComposing(true);
    setParams((p) => { const next = new URLSearchParams(p); next.delete('compose'); return next; }, { replace: true });
  }, [params, setParams]);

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
      setComposing(false);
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

  const reach = audienceProblem(audience) ? 0 : audienceReach(audience, members);
  const head = 'border-b border-slate-100 px-5 py-4 text-sm font-bold text-slate-800 dark:border-navy-700 dark:text-slate-100';

  return (
    // Writing at the left, what was sent at the right, from xl (as drawn, Plans BD and BF).
    <div className="grid items-start gap-5 xl:grid-cols-2">
      {!composing && (
        <button type="button" onClick={() => setComposing(true)} className={`${ui.button.primary} w-full xl:hidden`} data-testid="ann-compose-open">
          <Send size={16} aria-hidden /> Soạn thông báo
        </button>
      )}
      <section aria-labelledby="ann-compose" className={`${ui.card} !p-0 overflow-hidden ${composing ? '' : 'hidden xl:block'}`}>
        <h2 id="ann-compose" className={head}>Soạn thông báo</h2>
        <div className="space-y-4 p-5">
        <div>
          <label htmlFor="ann-title" className={ui.label}>
            Tiêu đề
          </label>
          <input id="ann-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Họp toàn CLB tháng 10" className={INPUT} />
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
            [requireAck, setRequireAck, 'Yêu cầu xác nhận đã đọc', 'Đánh dấu tất cả không bỏ qua được'],
            [sendEmail, setSendEmail, 'Gửi kèm email', 'Gửi kèm email thông báo'],
          ] as const).map(([on, set, text, hint]) => (
            <label key={text} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 ${on ? 'border-brand-200 bg-brand-50 dark:border-brand-500/40 dark:bg-brand-500/10' : 'border-slate-200 dark:border-navy-700'}`}>
              <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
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
          className={`${ui.button.primary} w-full`}
        >
          {send.isPending ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Send size={16} aria-hidden />} {reach > 0 ? `Gửi thông báo cho ${reach} người` : 'Gửi thông báo'}
        </button>
        </div>
      </section>

      <section aria-labelledby="ann-sent" className={`${ui.card} !p-0 overflow-hidden`}>
        <h2 id="ann-sent" className={head}>Đã gửi</h2>
        {isPending && <Loader2 size={20} className="mx-auto my-6 animate-spin text-brand-700 dark:text-brand-300" />}
        {!isPending && (sent?.length ?? 0) === 0 && (
          <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">Chưa gửi thông báo nào</p>
        )}
        <div className="divide-y divide-slate-100 dark:divide-navy-700">
        {(sent ?? []).map((a) => (
          <div
            key={a.id}
            data-testid="announcement"
            className="flex items-start gap-4 px-5 py-4"
          >
            <div className="min-w-0 flex-1">
              <p className="font-bold text-slate-800 dark:text-slate-100">{a.title}</p>
              {a.body && <p className="mt-0.5 line-clamp-2 whitespace-pre-line text-sm text-slate-600 dark:text-slate-300">{a.body}</p>}
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-600 dark:bg-navy-700 dark:text-slate-300">{a.audienceLabel}</span>
                {owns(a) ? (
                  <button
                    onClick={() => setReceiptsOf(a)}
                    data-testid="receipts-open"
                    className="-my-1 rounded-md py-1 font-semibold text-brand-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:text-brand-300"
                  >
                    Đã đọc {a.readCount}/{a.recipientCount}
                  </button>
                ) : (
                  <span>Đã đọc {a.readCount}/{a.recipientCount}</span>
                )}
                {a.email && (
                  <span className="flex items-center gap-1" data-testid="announcement-email">
                    Email {a.email.sent}/{a.email.sent + a.email.failed + a.email.pending}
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
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">Yêu cầu xác nhận</span>
                )}
                <span>{a.createdById === member?.memberId ? 'Bạn' : <MemberLink memberId={a.createdById}>{a.createdByName}</MemberLink>}, {timeAgo(a.createdAt)}</span>
              </p>
            </div>
            {owns(a) && (
            <button
              onClick={() => void withdraw(a.id, a.title)}
              disabled={deleteBusy === a.id}
              aria-label={`Thu hồi: ${a.title}`}
              title="Thu hồi"
              className={`${ui.iconButton} -mr-2 shrink-0 hover:text-rose-700 dark:hover:text-rose-300`}
            >
              {deleteBusy === a.id ? <Loader2 size={16} className="animate-spin" /> : <X size={18} />}
            </button>
            )}
          </div>
        ))}
        </div>
      </section>
      {emailing && <EmailProgressDialog announcement={emailing} onClose={() => setEmailing(null)} />}
      {receiptsOf && <ReceiptsDialog announcement={receiptsOf} onClose={() => setReceiptsOf(null)} />}
    </div>
  );
}
