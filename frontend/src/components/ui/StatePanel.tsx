import type { ReactNode } from 'react';
import * as ui from './styles';

/** A list with nothing in it: its title, and a line only when it says something the title does not (28/11/2026). */
export function EmptyState({ title, detail, action }: { title: string; detail?: string; action?: ReactNode }) {
  return (
    <section className={`${ui.card} space-y-2 py-6 text-center`}>
      <h2 className="font-semibold">{title}</h2>
      {detail && <p className="text-sm text-slate-600 dark:text-slate-300">{detail}</p>}
      {action && <div>{action}</div>}
    </section>
  );
}

export function ErrorState({ detail, retry }: { detail: string; retry: () => void }) {
  return (
    <div role="alert">
      <EmptyState title="Không tải được dữ liệu" detail={detail}
        action={<button type="button" className={ui.button.secondarySm} onClick={retry}>Thử lại</button>} />
    </div>
  );
}
