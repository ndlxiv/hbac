import { friendlyError, type MyAction } from '@hbac/contract';
import { AlertTriangle, CalendarClock, CheckCircle2, ClipboardCheck, Landmark, ListTodo, Mailbox, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import * as ui from '../../components/ui/styles';
import { useMyActions } from '../../services/queries';

const ICON: Record<MyAction['kind'], typeof Wallet> = {
  pay: Wallet, confirm: CheckCircle2, approve: ClipboardCheck, reimburse: Wallet, task: ListTodo, review: ClipboardCheck, ack: Mailbox, event: CalendarClock, bank: Landmark, 'mail-approval': Mailbox,
};
const TONE: Record<MyAction['urgency'], string> = {
  2: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
  1: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  0: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300',
};

/**
 * Việc của bạn (Plan CN 1): every thing waiting on the member, most pressing first, each saying what to do with a
 * button that does it. Says so when nothing waits, and why when it could not be read, with a way to try again.
 */
export function MyActions() {
  const { data, isPending, isError, error, refetch } = useMyActions();
  return (
    <section aria-labelledby="my-actions-title" className={`${ui.card} !p-0 overflow-clip`} data-testid="my-actions">
      <div className="flex items-baseline justify-between gap-3 border-b border-slate-100 px-5 py-3.5 dark:border-navy-700">
        <h2 id="my-actions-title" className="text-[15px] font-bold text-slate-900 dark:text-slate-100">Việc của bạn</h2>
        {data && data.length > 0 && <span className="text-xs text-slate-500 dark:text-slate-400">{data.length} việc</span>}
      </div>
      {isPending ? (
        // The size of two lines, so nothing moves when they arrive.
        <div className="space-y-2 px-5 py-4" aria-label="Đang tải việc của bạn">
          {[0, 1].map((i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100 dark:bg-navy-700" />)}
        </div>
      ) : isError ? (
        <p role="alert" className="flex items-center gap-2 px-5 py-4 text-sm text-slate-600 dark:text-slate-300">
          <AlertTriangle size={16} aria-hidden className="shrink-0 text-amber-700 dark:text-amber-300" />
          Chưa đọc được việc của bạn: {friendlyError(error)}
          <button type="button" onClick={() => void refetch()} className="font-semibold text-brand-700 underline dark:text-brand-300">Thử lại</button>
        </p>
      ) : data.length === 0 ? (
        <p className="flex items-center gap-2 px-5 py-4 text-sm text-slate-600 dark:text-slate-300" data-testid="my-actions-done">
          <CheckCircle2 size={16} aria-hidden className="shrink-0 text-emerald-700 dark:text-emerald-300" />
          Bạn đã xong hết việc. Việc mới sẽ hiện ở đây.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-navy-700">
          {data.map((a) => {
            const Icon = ICON[a.kind];
            return (
              <li key={a.id} className="flex items-center gap-3 px-5 py-3" data-testid={`my-action-${a.kind}`}>
                <span aria-hidden className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${TONE[a.urgency]}`}><Icon size={18} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{a.title}</span>
                  <span className={`block text-xs ${a.urgency === 2 ? 'text-rose-700 dark:text-rose-300' : 'text-slate-500 dark:text-slate-400'}`}>{a.detail}</span>
                </span>
                <Link to={a.link} className={`${ui.button.secondarySm} shrink-0`}>{a.action}</Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
