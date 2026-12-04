import { friendlyError, type MailThreadMessage } from '@hbac/contract';
import { Archive, ArchiveRestore, ArrowLeft, ImageIcon, Inbox, Loader2, Paperclip, Send } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAccountDialog } from '../../hooks/use-account-dialog';
import { SETTINGS_LINKS } from '../settings/account-dialog';
import { useAuth } from '../../contexts/auth';
import { ErrorState } from '../../components/ui/StatePanel';
import * as ui from '../../components/ui/styles';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useMediaQuery } from '../../hooks/use-media-query';
import { useArchiveMailThread, useMailBudget, useMailThread, useMailThreads, useReadMailThread, useReplyMailThread, downloadMailThreadFile } from '../../services/mail-queries';
import { MailFrame } from './MailFrame';
import { Tabs } from '../../components/ui/Tabs';
import { Select } from '../../components/ui/Select';

const when = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

/** Pictures from outside stay off until asked for: a picture can tell its sender the mail was opened (Plan CG 7). */
export function withoutRemoteImages(html: string): string {
  return html.replace(/<img\b([^>]*?)\ssrc="(https?:[^"]*)"/gi, '<img$1 data-src="$2"');
}

/**
 * The club's inbox (Plan CG 7; Plan CL 4): Phản hồi, replies to campaigns, and Thư đến, mail sent straight to the inbox
 * address. The conversations on the left, the one open on the right (one at a time on a phone), each mail as it came,
 * made safe, its pictures off until asked for, and a box to answer.
 */
export function RepliesPanel() {
  const settingsDialog = useAccountDialog();
  const [params, setParams] = useSearchParams();
  const { can } = useAuth();
  const wide = useMediaQuery('(min-width: 1024px)');
  const open = Number(params.get('thread')) || null;
  const boxParam = params.get('box');
  const box = boxParam === 'direct' || boxParam === 'archived' ? boxParam : 'reply';
  const { data, isPending, isError, refetch } = useMailThreads(box === 'archived');
  const setBox = (b: string) => setParams((p) => { const q = new URLSearchParams(p); if (b !== 'reply') q.set('box', b); else q.delete('box'); q.delete('thread'); return q; });
  const choose = (id: number | null) => setParams((p) => { const q = new URLSearchParams(p); if (id) q.set('thread', String(id)); else q.delete('thread'); return q; });

  if (isPending) return <Loader2 size={20} className="mx-auto my-10 animate-spin text-brand-700 dark:text-brand-300" />;
  if (isError) return <ErrorState detail="Chưa tải được danh sách hội thoại." retry={() => void refetch()} />;
  const all = data?.threads ?? [];
  const threads = box === 'archived' ? all : all.filter((t) => (t.source ?? 'reply') === box);
  const unreadOf = (b: 'reply' | 'direct') => all.filter((t) => (t.source ?? 'reply') === b && t.unread > 0).length;
  const list = box !== 'archived' && data && !data.enabled && threads.length === 0 ? (
    <div className={`${ui.card} space-y-2 text-center`} data-testid="replies-off">
      <Inbox size={28} aria-hidden className="mx-auto text-slate-400 dark:text-slate-500" />
      <p className="font-semibold text-slate-800 dark:text-slate-100">Chưa bật hòm thư</p>
      {can('settings.manage')
        ? <Link {...settingsDialog.link(SETTINGS_LINKS.email)} className={ui.button.secondarySm}>Mở Cài đặt Email</Link>
        : <p className="text-sm text-slate-600 dark:text-slate-300">Nhờ quản trị viên cấu hình địa chỉ nhận ở Cài đặt, Email.</p>}
    </div>
  ) : (
    <ul className={`${ui.card} !p-0 divide-y divide-slate-100 overflow-clip dark:divide-navy-700`} aria-label="Hội thoại" data-testid="reply-threads">
      {threads.length === 0 && (
        <li className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
          {box === 'archived' ? 'Chưa có hội thoại nào được lưu trữ.' : box === 'direct' ? 'Chưa có thư nào gửi thẳng vào hòm thư.' : 'Chưa có ai trả lời đợt gửi nào.'}
        </li>
      )}
      {threads.map((t) => (
        <li key={t.id}>
          <button type="button" onClick={() => choose(t.id)} aria-current={open === t.id || undefined}
            className={`flex w-full flex-col gap-0.5 px-4 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600 dark:hover:bg-navy-700/50 dark:focus-visible:ring-brand-400 ${open === t.id ? 'bg-brand-50 dark:bg-brand-500/10' : ''}`}>
            <span className="flex items-center justify-between gap-2">
              <span className={`min-w-0 truncate text-sm ${t.unread ? 'font-bold text-slate-900 dark:text-white' : 'font-semibold text-slate-700 dark:text-slate-200'}`}>{t.name || t.email}</span>
              <span className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400">{when(t.lastAt)}</span>
            </span>
            <span className="truncate text-xs text-slate-500 dark:text-slate-400">{t.source === 'direct' ? t.subject || '(Không có tiêu đề)' : (t.campaignName ?? 'Đợt gửi đã xoá')}</span>
            <span className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-sm text-slate-600 dark:text-slate-300">{t.lastText}</span>
              {t.unread > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand-700 px-1.5 text-xs font-bold text-white">{t.unread}<span className="sr-only"> chưa đọc</span></span>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
  const boxes = (
    <Tabs label="Hòm thư" value={box} onChange={setBox}
      items={[
        { key: 'reply', label: `Trả lời đợt gửi${unreadOf('reply') ? ` (${unreadOf('reply')})` : ''}` },
        { key: 'direct', label: `Thư đến${unreadOf('direct') ? ` (${unreadOf('direct')})` : ''}` },
        { key: 'archived', label: 'Lưu trữ' },
      ]} />
  );
  if (!wide) return open ? <ThreadView key={open} id={open} onBack={() => choose(null)} onArchived={() => choose(null)} /> : <div className="space-y-3">{boxes}{list}</div>;
  return (
    <div className="grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start">
      <div className="space-y-3">{boxes}{list}</div>
      {open ? <ThreadView key={open} id={open} onArchived={() => choose(null)} /> : <p className={`${ui.card} py-16 text-center text-sm text-slate-500 dark:text-slate-400`}>Chọn một hội thoại để đọc.</p>}
    </div>
  );
}

function ThreadView({ id, onBack, onArchived }: { id: number; onBack?: () => void; onArchived: () => void }) {
  const { data, isPending, isError, refetch } = useMailThread(id);
  const { data: budget } = useMailBudget();
  const archive = useArchiveMailThread();
  const read = useReadMailThread();
  const reply = useReplyMailThread();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const [text, setText] = useState('');
  const [account, setAccount] = useState('default');
  const [problem, setProblem] = useState('');
  const fieldId = useId();
  const unread = data?.thread.unread ?? 0;
  useEffect(() => {
    if (unread > 0) read.mutate(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, unread]);

  if (isError) return <ErrorState detail="Chưa mở được hội thoại." retry={() => void refetch()} />;
  if (isPending || !data) return <Loader2 size={20} className="mx-auto my-10 animate-spin text-brand-700 dark:text-brand-300" />;
  const archived = data.thread.archived === true;
  const archiveOrRestore = async () => {
    try {
      await archive.mutateAsync({ id, archived: !archived });
      toast.success(archived ? 'Đã chuyển hội thoại về hòm thư' : 'Đã lưu trữ hội thoại');
      onArchived();
    } catch (e) {
      if (!handleAuthError(e)) setProblem(friendlyError(e));
    }
  };
  const send = async () => {
    setProblem('');
    try {
      await reply.mutateAsync({ id, text, account: account === 'default' ? undefined : account === 'auto' ? null : Number(account) });
      setText('');
      toast.success(`Đã gửi trả lời tới ${data.thread.email}`);
    } catch (e) {
      if (!handleAuthError(e)) setProblem(friendlyError(e));
    }
  };
  return (
    <section className="min-w-0 space-y-3" aria-label={`Hội thoại với ${data.thread.name || data.thread.email}`} data-testid="reply-thread">
      <div className="flex items-start gap-2">
        {onBack && <button type="button" onClick={onBack} aria-label="Về danh sách" className={ui.iconButton}><ArrowLeft size={18} /></button>}
        <div className="min-w-0">
          <h2 className="truncate text-base font-bold text-slate-800 dark:text-slate-100">{data.thread.subject || '(không tiêu đề)'}</h2>
          <p className="truncate text-sm text-slate-500 dark:text-slate-400">{data.thread.name ? `${data.thread.name}, ` : ''}{data.thread.email}{data.thread.campaignName ? `, đợt ${data.thread.campaignName}` : ''}</p>
        </div>
        <button type="button" onClick={() => void archiveOrRestore()} disabled={archive.isPending} className={`${ui.button.secondarySm} ml-auto shrink-0`}>
          {archived ? <ArchiveRestore size={16} aria-hidden /> : <Archive size={16} aria-hidden />}
          {archived ? 'Chuyển về hòm thư' : 'Lưu trữ'}
        </button>
      </div>
      {problem && <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-300">{problem}</p>}
      {data.messages.map((m) => <MessageCard key={m.id} threadId={id} m={m} />)}
      <div className={`${ui.card} space-y-2`}>
        <label htmlFor={fieldId} className={ui.label}>Trả lời {data.thread.email}</label>
        <textarea id={fieldId} rows={5} value={text} onChange={(e) => { setText(e.target.value); setProblem(''); }} maxLength={10000} className={ui.field} />
        <div className="flex flex-wrap items-end justify-between gap-2">
          <label className="min-w-0 space-y-1">
            <span className={ui.label}>Gửi từ</span>
            <Select value={account} onChange={(e) => { setAccount(e.target.value); setProblem(''); }} className={ui.field}>
              <option value="default">{data.thread.campaignId ? 'Theo tài khoản của đợt gửi' : 'Tự chọn theo thứ tự'}</option>
              {data.thread.campaignId && <option value="auto">Tự chọn theo thứ tự</option>}
              {budget?.accounts?.filter((a) => a.address && a.enabled !== false).map((a) => (
                <option key={a.account} value={String(a.account)}>{a.address} ({a.left} mail còn lại)</option>
              ))}
            </Select>
          </label>
          <button type="button" onClick={() => void send()} disabled={!text.trim() || reply.isPending} className={ui.button.primary}>
            {reply.isPending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} aria-hidden />} Gửi trả lời
          </button>
        </div>
      </div>
    </section>
  );
}

function MessageCard({ threadId, m }: { threadId: number; m: MailThreadMessage }) {
  const [images, setImages] = useState(false);
  const toast = useToast();
  const remote = /<img\b[^>]*\ssrc="https?:/i.test(m.html);
  const html = m.html ? (images ? m.html : withoutRemoteImages(m.html)) : `<pre style="font-family:Helvetica,Arial,sans-serif;white-space:pre-wrap;margin:0">${m.text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)}</pre>`;
  return (
    <article className={`${ui.card} !p-0 overflow-hidden ${m.direction === 'out' ? 'border-brand-200 dark:border-brand-500/30' : ''}`} data-testid="reply-message">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 text-sm dark:border-navy-700">
        <span className="min-w-0 truncate font-semibold text-slate-700 dark:text-slate-200">{m.direction === 'out' ? `${m.sentByName ?? 'CLB'} trả lời` : m.from}</span>
        <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">{when(m.at)}</span>
      </header>
      {remote && !images && (
        <p className="flex items-center justify-between gap-2 bg-slate-50 px-4 py-2 text-xs text-slate-600 dark:bg-navy-900 dark:text-slate-300">
          <span>Ảnh từ bên ngoài đang ẩn.</span>
          <button type="button" onClick={() => setImages(true)} className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline dark:text-brand-300"><ImageIcon size={14} aria-hidden /> Hiện ảnh</button>
        </p>
      )}
      <MailFrame title={`Thư từ ${m.from}`} html={html} fit="width" minHeight={120} />
      {m.files.length > 0 && (
        <ul className="flex flex-wrap gap-2 border-t border-slate-100 px-4 py-2.5 dark:border-navy-700">
          {m.files.map((f) => (
            <li key={f.index}>
              <button type="button" onClick={() => void downloadMailThreadFile(threadId, m.id, f.index).catch((e) => toast.error(friendlyError(e)))} className={ui.button.secondarySm}>
                <Paperclip size={14} aria-hidden /> {f.name} ({Math.max(1, Math.round(f.size / 1024))} KB)
              </button>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
