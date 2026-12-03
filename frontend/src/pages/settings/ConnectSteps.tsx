/*
 * Numbered setup steps and a block of text with a copy button (Plan DX). The steps are adapted from Kaneo's
 * integration-steps.tsx and integration-step.tsx (https://github.com/usekaneo/kaneo), MIT License,
 * Copyright (c) 2024 Andrej Acevski; the licence text is in THIRD_PARTY_NOTICES.md.
 */
import { Check, Copy } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as ui from '../../components/ui/styles';
import { copyToClipboard } from '../../lib/format';

export function Steps({ children }: { children: ReactNode }) {
  return <ol>{children}</ol>;
}

/** One step: its number, or a tick once what it asks for is there (said in words too, never by colour alone). */
export function Step({ number, title, done, last = false, children }: { number: number; title: string; done: boolean; last?: boolean; children?: ReactNode }) {
  return (
    <li className="flex gap-3" data-testid={`connect-step-${number}`} data-done={done}>
      <div className="flex w-6 shrink-0 flex-col items-center">
        <span
          aria-hidden
          className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${done ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200' : 'border border-slate-300 text-slate-700 dark:border-navy-600 dark:text-slate-200'}`}
        >
          {done ? <Check size={14} strokeWidth={3} /> : number}
        </span>
        {!last && <span aria-hidden className="mt-1.5 w-px flex-1 bg-slate-200 dark:bg-navy-700" />}
      </div>
      <div className={`min-w-0 flex-1 space-y-3 ${last ? '' : 'pb-6'}`}>
        <h4 className="text-sm font-bold leading-6 text-slate-900 dark:text-slate-100">
          {title}
          {done && <span className="sr-only"> (đã xong)</span>}
        </h4>
        {children}
      </div>
    </li>
  );
}

/** A command or a sample to take to another app, with a button that copies exactly what is shown. */
export function Snippet({ label, value }: { label: string; value: string }) {
  const [said, setSaid] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    const ok = await copyToClipboard(value);
    clearTimeout(timer.current);
    setSaid(ok ? 'Đã sao chép' : 'Không sao chép được');
    timer.current = setTimeout(() => setSaid(''), 2000);
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 font-normal dark:border-navy-700 dark:bg-navy-900/60">
      <div className="flex items-center justify-between gap-2 pl-3">
        <span className="min-w-0 text-xs font-semibold text-slate-600 dark:text-slate-300">{label}</span>
        <span className="flex shrink-0 items-center gap-1">
          <span role="status" className="text-xs text-slate-600 dark:text-slate-300">{said}</span>
          <button type="button" onClick={() => void copy()} aria-label={`Sao chép ${label.toLowerCase()}`} className={ui.iconButton}>
            {said === 'Đã sao chép' ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
          </button>
        </span>
      </div>
      {/* Focusable, so a keyboard can scroll a long line. */}
      <pre tabIndex={0} aria-label={label} className="overflow-x-auto px-3 pb-3 text-xs leading-5 text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:text-slate-100 dark:focus-visible:ring-brand-400">
        <code>{value}</code>
      </pre>
    </div>
  );
}
