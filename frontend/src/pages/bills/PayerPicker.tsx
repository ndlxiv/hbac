import type { Member } from '@hbac/contract';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Avatar } from '../../components/ui/Avatar';
import * as ui from '../../components/ui/styles';
import { useMediaQuery } from '../../hooks/use-media-query';
import { fold } from '../members/directory-filter';
import { useModal } from '../../hooks/use-modal';

/**
 * Who advanced the money (Plan AX): the whole name with its picture, a search
 * without accents, and those who cannot be the payer yet (no complete bank
 * account, so no transfer QR) shown greyed with the reason instead of missing.
 * A dropdown on a computer, a sheet from the bottom on a phone.
 */
export function PayerPicker({ id, people, ready, value, me, onChange }: {
  id: string;
  people: readonly Member[];
  ready: (m: Member) => boolean;
  value: string;
  me: string | undefined;
  onChange: (memberId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const wide = useMediaQuery('(min-width: 640px)');
  const sheetRef = useModal<HTMLDivElement>(() => setOpen(false), open && !wide);
  const current = people.find((m) => m.memberId === value);

  const list = useMemo(() => {
    const needle = fold(q.trim());
    const given = (s: string) => s.trim().split(/\s+/).pop() ?? '';
    return people
      .filter((m) => !needle || fold(m.fullName).includes(needle))
      .map((m) => ({ m, ok: ready(m) }))
      .sort((a, b) =>
        Number(b.ok) - Number(a.ok) ||
        Number(b.m.memberId === me) - Number(a.m.memberId === me) ||
        given(a.m.fullName).localeCompare(given(b.m.fullName), 'vi') ||
        a.m.fullName.localeCompare(b.m.fullName, 'vi'),
      );
  }, [people, q, ready, me]);

  useEffect(() => {
    if (!open) return;
    setQ('');
    if (wide) search.current?.focus();
    const away = (e: PointerEvent) => wide && !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open, wide]);

  const pick = (memberId: string) => {
    onChange(memberId);
    setOpen(false);
    document.getElementById(id)?.focus();
  };

  // Up and down move between the people who can be picked; Esc closes the list only.
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      setOpen(false);
      document.getElementById(id)?.focus();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...(root.current?.querySelectorAll<HTMLButtonElement>('[role="option"]:not([disabled])') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === 'ArrowDown' ? Math.min(at + 1, items.length - 1) : at <= 0 ? -1 : at - 1;
    if (next < 0) search.current?.focus();
    else items[next]?.focus();
  };

  const panel = (
    <div onKeyDown={onKey} className="flex min-h-0 flex-col">
      <label className="relative block p-2">
        <span className="sr-only">Tìm người ứng</span>
        <Search size={15} className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
        <input ref={search} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên" className={`${ui.field} pl-9`} />
      </label>
      <div role="listbox" aria-label="Người ứng tiền" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1.5 pb-1.5">
        {list.map(({ m, ok }) => {
          const on = m.memberId === value;
          return (
            <button
              key={m.memberId}
              type="button"
              role="option"
              aria-selected={on}
              disabled={!ok}
              onClick={() => pick(m.memberId)}
              className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:cursor-not-allowed ${on ? 'bg-brand-50 dark:bg-brand-500/15' : 'hover:bg-slate-50 dark:hover:bg-navy-700/60'}`}
            >
              <Avatar name={m.fullName} url={m.avatarUrl} className={`h-8 w-8 text-xs ${ok ? '' : 'opacity-50'}`} />
              <span className="min-w-0 flex-1">
                <span className={`block break-words text-sm font-semibold ${ok ? 'text-slate-800 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400'}`}>
                  {m.fullName}
                  {m.memberId === me && <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">(bạn)</span>}
                </span>
                {!ok && <span className="block text-xs text-slate-500 dark:text-slate-400">Chưa đủ tài khoản ngân hàng</span>}
              </span>
              {on && <Check size={16} className="shrink-0 text-brand-700 dark:text-brand-400" />}
            </button>
          );
        })}
        {list.length === 0 && <p className="px-3 py-6 text-center text-sm text-slate-500 dark:text-slate-400">Không tìm thấy ai</p>}
      </div>
    </div>
  );

  return (
    <div ref={root} className="relative">
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`${ui.fieldBox} flex w-full items-center gap-2.5 text-left`}
        data-testid="payer-picker"
      >
        {current ? (
          <>
            <Avatar name={current.fullName} url={current.avatarUrl} className="h-6 w-6 text-[11px]" />
            <span className="min-w-0 flex-1 break-words font-semibold text-slate-800 dark:text-slate-100">{current.fullName}</span>
          </>
        ) : (
          <span className="flex-1 text-slate-500 dark:text-slate-400">Chọn người ứng tiền</span>
        )}
        <ChevronDown size={16} className={`shrink-0 text-slate-500 dark:text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && wide && (
        <div className={`${ui.popover} absolute left-0 right-0 top-full z-30 mt-1.5 flex max-h-80 flex-col !p-0`}>{panel}</div>
      )}
      {open && !wide && (
        <div className="fixed inset-0 z-[120] flex items-end">
          <div className="overlay-in absolute inset-0 bg-navy-950/50" onClick={() => setOpen(false)} />
          <div ref={sheetRef} role="dialog" aria-modal="true" aria-label="Chọn người ứng tiền" className="modal-in relative flex max-h-[80dvh] w-full flex-col rounded-t-3xl bg-white pb-safe shadow-2xl dark:bg-navy-800">
            <div className="flex items-center justify-between px-4 pb-1 pt-4">
              <p className="text-base font-bold text-slate-800 dark:text-slate-100">Ai đã ứng tiền?</p>
              <button type="button" onClick={() => setOpen(false)} aria-label="Đóng" className={ui.iconButton}><X size={18} /></button>
            </div>
            {panel}
          </div>
        </div>
      )}
    </div>
  );
}
