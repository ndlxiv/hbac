import { ChevronDown, MoreHorizontal, Plus, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, useCallback, useLayoutEffect } from 'react';
import { afterSheetClosed, BottomSheet, sheetRow } from './BottomSheet';
import * as ui from './styles';

export interface MoreMenuItem {
  label: string;
  icon?: LucideIcon;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
  /** A second line under the label, for why it is off or what it will do. */
  hint?: string;
}

/**
 * Actions a screen offers less often, in a "⋯" menu: away from the main ones
 * and from close (Plan AT 1, shared since Plan AW). Keyboard as in the APG menu
 * button (UX audit, 17/10/2026): opening puts focus on the first item, ↑/↓ move,
 * Home/End jump, Esc or Tab closes; choosing or closing gives focus back to the
 * button, so a confirmation opened from the menu returns there too. Esc closes the
 * menu only, never the dialog it sits in. On a phone the same items rise in a bottom sheet
 * named by `label` (Plan BY): a small menu beside a small button is hard to press.
 */
export function MoreMenu({ items, label = 'Thêm thao tác', triggerLabel, prominent = false }: { items: MoreMenuItem[]; label?: string; /** A word on the button instead of the three dots, for a menu that is the main way to act ("Thao tác"). */ triggerLabel?: string; /** The screen's one main action: a solid brand button with a plus before the word ("+ Tạo"). */ prominent?: boolean }) {
  const [open, setOpen] = useState(false);
  // Read when it opens: a list of many rows need not listen for the window's size.
  const [sheet, setSheet] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  // Where the menu stands (Plan CH, 27/11/2026): fixed to the screen, so a list or card that clips (overflow-clip for
  // its sticky head) never cuts it off, below its button, or above it when there is no room below.
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const place = useCallback(() => {
    const t = trigger.current?.getBoundingClientRect();
    const m = menu.current;
    if (!t || !m) return;
    const h = m.offsetHeight;
    const w = m.offsetWidth;
    const below = t.bottom + 4;
    const top = below + h > window.innerHeight - 8 && t.top - 4 - h >= 8 ? t.top - 4 - h : below;
    const left = Math.max(8, Math.min(t.right - w, window.innerWidth - w - 8));
    // An ancestor with a transform (a dialog's opening) becomes what "fixed" is measured from: take its offset out.
    m.style.top = `${top}px`;
    m.style.left = `${left}px`;
    const r = m.getBoundingClientRect();
    setPos({ top: top + (top - r.top), left: left + (left - r.left) });
  }, []);
  useLayoutEffect(() => {
    if (!open || sheet) return;
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open, sheet, place]);

  useEffect(() => {
    if (!open || sheet) return;
    const away = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', away);
    menu.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not([disabled])')?.focus({ preventScroll: true });
    return () => document.removeEventListener('pointerdown', away);
  }, [open, sheet]);

  const show = () => {
    setSheet(window.matchMedia('(max-width: 639px)').matches);
    setOpen(true);
  };

  const close = (refocus = true) => {
    setOpen(false);
    setPos(null);
    if (refocus) trigger.current?.focus();
  };

  const move = (e: KeyboardEvent) => {
    const list = [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ?? [])];
    if (list.length === 0) return;
    const i = list.indexOf(document.activeElement as HTMLButtonElement);
    const to = { ArrowDown: (i + 1) % list.length, ArrowUp: (i - 1 + list.length) % list.length, Home: 0, End: list.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    list[to]?.focus();
  };

  return (
    <div
      ref={root}
      className="relative"
      onKeyDown={(e) => {
        // A sheet is a native dialog that answers the keyboard itself, and React brings its keys here through the tree.
        if (sheet) return;
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          e.preventDefault();
          close();
        } else if (e.key === 'Tab' && open) {
          close(false);
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={(e) => {
          if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !open) {
            e.preventDefault();
            show();
          }
        }}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        className={triggerLabel ? (prominent ? `${ui.button.primary} gap-1.5 shadow-sm shadow-brand-700/25` : ui.button.secondarySm) : `${ui.iconButton} h-10 w-10`}
      >
        {triggerLabel ? <>{prominent && <Plus size={17} aria-hidden />}{triggerLabel}{!prominent && <> <ChevronDown size={16} aria-hidden /></>}</> : <MoreHorizontal size={18} />}
      </button>
      {open && sheet && (
        <BottomSheet title={label} onClose={() => setOpen(false)}>
          {items.map((it, i) => (
            <div key={it.label} className={it.danger && i > 0 && !items[i - 1]!.danger ? 'mt-1 border-t border-slate-100 pt-1 dark:border-navy-700' : undefined}>
              <button
                type="button"
                disabled={it.disabled}
                onClick={() => {
                  afterSheetClosed(it.onClick);
                  setOpen(false);
                }}
                className={sheetRow(it.danger)}
              >
                {it.icon && <it.icon size={18} aria-hidden className="shrink-0" />}
                <span className="min-w-0">
                  {it.label}
                  {it.hint && <span className="block text-[13px] font-normal text-slate-500 dark:text-slate-400">{it.hint}</span>}
                </span>
              </button>
            </div>
          ))}
        </BottomSheet>
      )}
      {open && !sheet && (
        <div ref={menu} role="menu" aria-label={label} onKeyDown={move} style={pos ? { top: pos.top, left: pos.left } : { opacity: 0 }} className={`${ui.popover} fixed z-[150] w-64`}>
          {items.map((it, i) => (
            <div key={it.label} role="none" className={it.danger && i > 0 && !items[i - 1]!.danger ? 'mt-1 border-t border-slate-100 pt-1 dark:border-navy-700' : undefined}>
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                disabled={it.disabled}
                onClick={() => {
                  close();
                  it.onClick();
                }}
                className={`flex min-h-10 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold focus:outline-none disabled:opacity-50 ${
                  it.danger
                    ? 'text-rose-700 hover:bg-rose-50 focus:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10 dark:focus:bg-rose-500/10'
                    : 'text-slate-700 hover:bg-slate-100 focus:bg-slate-100 dark:text-slate-200 dark:hover:bg-navy-700 dark:focus:bg-navy-700'
                }`}
              >
                {it.icon && <it.icon size={16} aria-hidden className="shrink-0" />}
                <span className="min-w-0">
                  {it.label}
                  {it.hint && <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">{it.hint}</span>}
                </span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
