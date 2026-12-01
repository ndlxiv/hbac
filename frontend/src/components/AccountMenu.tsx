import { ChevronDown, LogOut, Settings, UserRound, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/auth';
import { useAccountDialog } from '../hooks/use-account-dialog';
import { Avatar } from './ui/Avatar';
import * as ui from './ui/styles';

/**
 * Who is signed in, top right (as Cloudflare's dashboard and most admin consoles place it,
 * 17/10/2026): the member's picture opens a menu with their name, email and roles, their
 * profile, their account settings and signing out. Keyboard as the APG menu button.
 */
export function AccountMenu() {
  const auth = useAuth();
  const navigate = useNavigate();
  const accountDialog = useAccountDialog();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', away);
    menu.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  const me = auth.member;
  if (!me) return null;
  const roles = me.roles?.map((r) => r.name) ?? [];

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  };
  const move = (e: KeyboardEvent) => {
    const list = [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
    const i = list.indexOf(document.activeElement as HTMLButtonElement);
    const to = { ArrowDown: (i + 1) % list.length, ArrowUp: (i - 1 + list.length) % list.length, Home: 0, End: list.length - 1 }[e.key];
    if (to === undefined || list.length === 0) return;
    e.preventDefault();
    list[to]?.focus();
  };
  const item = (label: string, Icon: LucideIcon, onClick: () => void, danger = false) => (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      onClick={() => {
        close(false);
        onClick();
      }}
      className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium focus:outline-none ${
        danger
          ? 'text-rose-700 hover:bg-rose-50 focus:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10 dark:focus:bg-rose-500/10'
          : 'text-slate-700 hover:bg-slate-100 focus:bg-slate-100 dark:text-slate-200 dark:hover:bg-navy-700 dark:focus:bg-navy-700'
      }`}
    >
      <Icon size={16} aria-hidden /> {label}
    </button>
  );

  return (
    <div
      ref={root}
      className="relative"
      onKeyDown={(e) => {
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
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Tài khoản: ${me.fullName}`}
        className="flex h-8 items-center gap-2 rounded-full p-0 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 md:h-9 md:p-0.5 lg:pr-2 dark:hover:bg-navy-800 dark:focus-visible:ring-brand-400"
        data-testid="account-menu"
      >
        {/* Only a picture here, whose initial is not part of the button's name (WCAG 2.5.3). */}
        <span aria-hidden className="contents"><Avatar name={me.fullName} url={me.avatarUrl} className="h-8 w-8 text-xs md:h-9 md:w-9 md:text-sm" /></span>
        <span className="hidden max-w-[10rem] truncate text-sm font-semibold text-slate-700 lg:block dark:text-slate-200">{me.fullName}</span>
        <ChevronDown size={15} className="hidden text-slate-500 lg:block dark:text-slate-400" aria-hidden />
      </button>
      {open && (
        <div ref={menu} role="menu" aria-label="Tài khoản" onKeyDown={move} className={`${ui.popover} absolute right-0 top-full z-50 mt-2 w-72 p-1.5`}>
          <div className="flex items-center gap-3 px-3 pb-3 pt-2">
            <Avatar name={me.fullName} url={me.avatarUrl} className="h-10 w-10 text-sm" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-800 dark:text-slate-100">{me.fullName}</p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">{me.email}</p>
              <p className="mt-0.5 truncate text-xs font-semibold text-brand-700 dark:text-brand-300" title={roles.join(', ')}>
                {roles.length ? roles.join(', ') : 'Thành viên'}
              </p>
            </div>
          </div>
          <div className="border-t border-slate-100 pt-1.5 dark:border-navy-700">
            {item('Hồ sơ của tôi', UserRound, () => navigate(`/members/${me.publicId}`))}
            {item('Cài đặt tài khoản', Settings, () => accountDialog.open())}
          </div>
          <div className="mt-1.5 border-t border-slate-100 pt-1.5 dark:border-navy-700">{item('Đăng xuất', LogOut, auth.logout, true)}</div>
        </div>
      )}
    </div>
  );
}
