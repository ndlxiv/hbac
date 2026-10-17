import { LogOut, Menu, PanelLeftClose, PanelLeftOpen, Plus, ShieldCheck, User, X } from 'lucide-react';
import { legacyPath } from '@hbac/contract';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AppSkeleton } from './components/AppSkeleton';
import { LiveChannel } from './contexts/live';
import { Avatar } from './components/ui/Avatar';
import { NavIcon } from './components/ui/NavIcon';
import { ThemeToggle } from './components/ui/ThemeToggle';
import { useAuth } from './contexts/auth';
import { NotificationBell } from './pages/notifications/NotificationBell';
import { navFor, paths, type NavItem } from './routes/paths';
import { useSidebarState } from './routes/sidebar-state';
import { useMyProfile, usePendingCounts, usePrefetchTasks } from './services/queries';
import { prefetchMemberArea } from './routes/lazy-pages';
import * as ui from './components/ui/styles';
import { useModal } from './hooks/use-modal';
import { PageTitleContext } from './components/ui/PageHeader';

/** The phone bar's four slots around "+", in order of preference among what the member can see. */
const BAR_ORDER: NavItem['key'][] = ['portal', 'tasks', 'approvals', 'dashboard', 'events'];

/**
 * The application shell: sidebar, header, mobile nav, and an <Outlet> for the
 * active route.
 *
 * Data loading lives in the screens (via React Query), not here — the old App
 * component fetched the bootstrap payload, tracked loading, and owned the
 * router, which is why it had grown to 475 lines.
 */
export function AppLayout() {
  const prefetchTasks = usePrefetchTasks();
  // Công việc reads its board ahead the moment it is pointed at, touched or tabbed to (Plan AK 2).
  const warm = (key: string) => (key === 'tasks' ? { onPointerEnter: prefetchTasks.board, onTouchStart: prefetchTasks.board, onFocus: prefetchTasks.board } : {});
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  /** Screens with their own bottom action bar (Tạo bill): no mobile menu under it, no padding for one. */
  // Screens with their own action bar at the bottom: Tạo bill, and a mail campaign (Plan AW).
  const actionScreen = location.pathname === paths.create || /^\/mail\/\d+$/.test(location.pathname);
  // The task board takes every pixel of a wide screen (Plan AQ 1b); other pages keep a readable width.
  const fullWidth = location.pathname === paths.tasks;

  // Narrow or full by screen width and page (routes/sidebar-state.ts); a click wins where it was made.
  const { collapsed, toggle: toggleSidebar } = useSidebarState(location.pathname);
  // A narrow sidebar opens over the page while the pointer (or keyboard focus) is on it.
  const [peek, setPeek] = useState(false);
  const peekTimer = useRef<number | undefined>(undefined);
  const startPeek = () => {
    window.clearTimeout(peekTimer.current);
    if (collapsed) peekTimer.current = window.setTimeout(() => setPeek(true), 200);
  };
  const endPeek = () => {
    window.clearTimeout(peekTimer.current);
    setPeek(false);
  };
  const narrow = collapsed && !peek;
  const [showMore, setShowMore] = useState(false);
  const moreRef = useModal<HTMLDivElement>(() => setShowMore(false), showMore);

  const { data: counts } = usePendingCounts();
  const { data: freshProfile } = useMyProfile();

  // Roles can change while this tab is open. Adopt the server's view so the
  // nav matches what the API will actually allow.
  const { member, setMember } = auth;
  useEffect(() => {
    if (freshProfile && JSON.stringify(freshProfile) !== JSON.stringify(member)) setMember(freshProfile);
  }, [freshProfile, member, setMember]);

  /**
   * Compatibility with links already sent by email.
   *
   * Reminder emails going back months contain `#/portal?bill=12` from the old
   * hash router. Those inboxes cannot be rewritten, so translate the hash into
   * a real route once on load rather than breaking every historical link.
   */
  useEffect(() => {
    const hash = window.location.hash;
    // Only the old app-tab hashes, never the landing page's section anchors
    // (#ve-hbac, #tin-tuc…) which are legitimate and must keep working.
    if (!hash.startsWith('#/')) return;
    const [tab, query] = hash.slice(2).split('?');
    if (!tab) return;
    // Old tab names were renamed to English paths; map them the same way the
    // Worker does for full page loads.
    const target = `${legacyPath(`/${tab}`) ?? `/${tab}`}${query ? `?${query}` : ''}`;
    window.history.replaceState(null, '', target);
    navigate(target, { replace: true });
  }, [navigate]);

  // The screens a member opens next, fetched while the browser is idle.
  useEffect(() => prefetchMemberArea(), []);

  // Close the mobile sheet whenever the route changes.
  useEffect(() => {
    setShowMore(false);
    setPeek(false);
  }, [location.pathname]);



  // Auth is handled by RequireAuth above this layout; by the time we render,
  // a token exists. A missing profile only means the payload is still loading.
  // The screen's name: in the header, the tab title and the page's one h1 (UX audit,
  // 17/10/2026: 37 of 39 screens were all "HBAC Hub" in the tab). A layout effect, so a
  // screen naming itself more precisely (a document's title) still wins, after it.
  const screenTitle = auth.member ? titleFor(location.pathname, navFor(auth.can, auth.isAlumni)) : null;
  useLayoutEffect(() => {
    if (screenTitle) document.title = `${screenTitle} · HBAC Hub`;
  }, [screenTitle, location.pathname]);

  // Moving to another screen puts focus at the start of its content, as a page load
  // would: a screen reader hears the new screen, and PageDown or Space scroll it
  // (the member area scrolls inside <main>, which nothing focused before).
  const mainRef = useRef<HTMLElement>(null);
  const hasMember = Boolean(auth.member);
  const mounted = useRef(false);
  useEffect(() => {
    if (!hasMember) return;
    const first = !mounted.current;
    mounted.current = true;
    // A dialog opened by the address (a task, a bill) takes focus itself.
    if (document.querySelector('[aria-modal="true"]')) return;
    if (first && document.activeElement && document.activeElement !== document.body) return;
    mainRef.current?.focus({ preventScroll: true });
  }, [location.pathname, hasMember]);

  if (!auth.member) return <AppSkeleton />;

  const { can, isAdministrator } = auth;
  const approver = can('bills.approve');
  const visibleNav = navFor(can, auth.isAlumni);
  // Phones: every screen is in the ☰ menu at the top; the bottom bar keeps four
  // frequent ones, two each side of "+" (Tạo bill) so the button sits in the middle.
  const barSides = BAR_ORDER.flatMap((k) => visibleNav.filter((i) => i.key === k)).slice(0, 4);
  const createItem = visibleNav.find((i) => i.key === 'create');
  const mobileBar = createItem ? [...barSides.slice(0, 2), createItem, ...barSides.slice(2)] : barSides;
  // What the sidebar says you are: your first role, or plain member.
  const roleLabel = auth.member.roles?.[0]?.name ?? 'Thành viên';

  const activeLabel = screenTitle ?? 'HBAC Hub';

  /**
   * Dot on Duyệt: the work waiting on the viewer, the same counts as the red dots
   * on that screen's tabs (02/10/2026): payments awaiting their own approval as
   * bill owner, and for an approver the bills awaiting approval and the club's
   * reimbursements still to pay back. Other owners' pending payments are only to
   * watch (Chờ người khác), so they no longer light it.
   */
  const badgeFor = (key: NavItem['key']) => {
    if (!counts) return 0;
    if (key === 'notifications') return counts.unreadNotifications;
    if (key === 'tasks') return counts.tasksForMe;
    if (key !== 'approvals') return 0;
    return counts.ownerPending + (approver ? counts.pendingBills + (counts.reimbursePending ?? 0) : 0);
  };

  const sidebarLinkClass = (active: boolean) =>
    `flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold [@media(max-height:800px)]:py-2 [@media(max-height:700px)]:!py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
      active
        ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/20 dark:text-white'
        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white'
    }`;

  return (
    <LiveChannel>
    <div className="h-app flex overflow-hidden bg-slate-50 dark:bg-navy-950">
      {/* Skip the menu (WCAG 2.4.1): the first stop of the keyboard, shown only when focused. */}
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          mainRef.current?.focus();
        }}
        className="sr-only z-[200] rounded-xl bg-brand-700 px-4 py-3 text-sm font-bold text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Bỏ qua tới nội dung
      </a>
      {/* ===== Desktop sidebar ===== */}
      {/* The outer box holds the sidebar's place in the layout; the sidebar itself can
          open wider than it (peek) and then lies over the page instead of pushing it. */}
      <div className={`relative hidden shrink-0 transition-[width] duration-300 ease-in-out md:block ${collapsed ? 'w-[76px]' : 'w-60 lg:w-64'}`}>
      <aside
        aria-label="Thanh bên"
        onMouseEnter={startPeek}
        onMouseLeave={endPeek}
        onFocus={startPeek}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && endPeek()}
        className={`absolute inset-y-0 left-0 z-40 flex flex-col border-r border-slate-200 bg-white text-slate-700 transition-[width,box-shadow] duration-300 ease-in-out dark:border-navy-800 dark:bg-navy-900 dark:text-white ${
          narrow ? 'w-[76px]' : 'w-60 lg:w-64'
        } ${collapsed && peek ? 'shadow-2xl' : ''}`}
      >
        <div className={`flex items-center gap-3 overflow-hidden py-6 transition-[padding] duration-300 [@media(max-height:800px)]:py-4 ${narrow ? 'px-4' : 'px-[18px]'}`}>
          <img src="/logo/ava.webp" alt="HBAC" width={44} height={44} decoding="async" className="h-11 w-11 max-w-none shrink-0 rounded-full dark:hidden" />
          <img src="/logo/ava-white.webp" alt="HBAC" width={44} height={44} decoding="async" className="hidden h-11 w-11 max-w-none shrink-0 rounded-full dark:block" />
          <div className={`min-w-0 transition-opacity duration-200 ${narrow ? 'pointer-events-none opacity-0' : 'opacity-100'}`}>
            <p className="truncate text-base font-bold leading-tight text-slate-800 dark:text-white">HBAC Hub</p>
            <p className="truncate text-xs font-medium leading-snug text-slate-500 dark:text-brand-200/80">
              HUST Business Analytics Club
            </p>
          </div>
        </div>

        <button
          onClick={toggleSidebar}
          aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
          title={collapsed ? 'Mở rộng' : 'Thu gọn'}
          className="absolute -right-3 top-1/2 z-30 hidden h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm transition-colors hover:bg-slate-50 hover:text-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 md:flex dark:border-navy-700 dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-navy-700"
        >
          {collapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
        </button>

        {/* Narrow, icons only (decided 17/10/2026: a name under each icon looked crowded): each
            keeps its name for screen readers and the browser's tooltip, and the whole sidebar opens
            over the page while the pointer or the keyboard is on it, names fading in once it has.
            The active item carries a bar on its left; thin rules part the everyday screens, the
            club's content and its administration, so a row of icons is quicker to scan. */}
        <nav aria-label="Menu chính" className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-2">
          {visibleNav.map((item, i) => {
            const prev = visibleNav[i - 1];
            const parted = prev !== undefined && NAV_GROUP[prev.key] !== NAV_GROUP[item.key];
            return (
              <div key={item.key} className={parted ? 'mt-2 border-t border-slate-100 pt-2 dark:border-white/10 [@media(max-height:700px)]:mt-1 [@media(max-height:700px)]:pt-1' : 'mt-1 first:mt-0 [@media(max-height:700px)]:mt-0.5'}>
                <NavLink
                  to={item.path}
                  {...warm(item.key)}
                  title={narrow ? item.label : undefined}
                  className={({ isActive }) => `relative ${sidebarLinkClass(isActive)}`}
                >
                  {({ isActive }) => (
                    <>
                      {isActive && <span aria-hidden className="absolute -left-3 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-brand-700 dark:bg-brand-300" />}
                      <NavIcon
                        icon={item.icon}
                        size={20}
                        strokeWidth={isActive ? 2.5 : 2}
                        className={isActive ? 'text-brand-700 dark:text-brand-300' : ''}
                        badge={badgeFor(item.key)}
                      />
                      <span className={`whitespace-nowrap transition-opacity ${narrow ? 'opacity-0 duration-100' : 'opacity-100 delay-150 duration-200'}`}>
                        {item.label}
                      </span>
                    </>
                  )}
                </NavLink>
              </div>
            );
          })}
        </nav>

        <div className="overflow-hidden border-t border-slate-200 px-4 py-3 dark:border-white/10">
          {narrow ? (
            <button
              onClick={auth.logout}
              title={`Đăng xuất (${auth.member.fullName})`}
              aria-label="Đăng xuất"
              className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-colors hover:bg-rose-100 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-rose-500/20 dark:hover:text-rose-300"
            >
              <LogOut size={16} />
            </button>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-2.5 dark:bg-white/5">
              <div className="flex min-w-0 items-center gap-2">
                {auth.member.avatarUrl ? (
                  <NavLink to={`/members/${auth.member.memberId}`} title="Hồ sơ của bạn" className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400">
                    <Avatar name={auth.member.fullName} url={auth.member.avatarUrl} className="h-8 w-8 text-xs" />
                  </NavLink>
                ) : (
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${isAdministrator ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' : 'bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300'}`}
                  >
                    {isAdministrator ? <ShieldCheck size={16} /> : <User size={16} />}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-slate-700 dark:text-slate-100">{auth.member.fullName}</p>
                  <p className="truncate text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400" title={auth.member.roles?.map((r) => r.name).join(', ')}>
                    {roleLabel}
                    {(auth.member.roles?.length ?? 0) > 1 && ` +${auth.member.roles.length - 1}`}
                  </p>
                </div>
              </div>
              <button
                onClick={auth.logout}
                title="Đăng xuất"
                aria-label="Đăng xuất"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 transition-colors hover:bg-rose-100 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:hover:bg-rose-500/20 dark:hover:text-rose-300"
              >
                <LogOut size={16} />
              </button>
            </div>
          )}
        </div>
      </aside>
      </div>

      {/* ===== Main column ===== */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-100 bg-white/80 px-4 py-3 backdrop-blur-md dark:border-navy-700 dark:bg-navy-900/80 md:px-8 md:py-4">
          <div className="flex items-center gap-3">
            <img src="/logo/ava.webp" alt="HBAC" width={36} height={36} decoding="async" className="h-9 w-9 rounded-full md:hidden" />
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-800 dark:text-slate-100 md:text-xl">
                {activeLabel}
              </h1>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 md:hidden">HBAC Hub</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell className="bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-navy-700" />
            <ThemeToggle className="bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-navy-700" />
            <button
              onClick={() => setShowMore((v) => !v)}
              aria-label="Menu"
              aria-expanded={showMore}
              className="relative flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-colors hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-navy-700 md:hidden"
            >
              {showMore ? <X size={20} /> : <Menu size={20} />}
              {!showMore && visibleNav.some((i) => badgeFor(i.key)) && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-600 ring-2 ring-white dark:ring-navy-900" />
              )}
            </button>
          </div>
        </header>

        {/* The scrollbar's room is kept from the start: content arriving and making the page scroll
            no longer pushes everything sideways (CLS 0.1–0.15 on several screens, 17/10/2026). */}
        <main id="main" ref={mainRef} tabIndex={-1} className={`flex-1 overflow-y-auto [scrollbar-gutter:stable] focus:outline-none ${actionScreen ? '' : 'pb-28 md:pb-10'}`}>
          {/* key on the path so the fade replays on navigation. */}
          <div key={location.pathname} className={`tab-fade mx-auto w-full px-4 py-4 md:py-6 ${fullWidth ? 'md:px-6' : 'max-w-screen-2xl md:px-8'}`}>
            <PageTitleContext.Provider value={activeLabel}>
              <Outlet />
            </PageTitleContext.Provider>
          </div>
        </main>
      </div>

      {/* ===== Mobile bottom nav ===== */}
      {/* Hidden on screens that dock their own action bar at the bottom: two stacked bars left a gap content slid through. */}
      <nav className={`fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 pb-safe backdrop-blur dark:border-navy-700 dark:bg-navy-900/95 md:hidden ${actionScreen ? 'hidden' : ''}`}>
        <div className="relative flex h-16 items-stretch justify-around px-2">
          {mobileBar.map((item) =>
            item.key === 'create' ? (
              // The middle button says what it does in words too, like the four around it (UX audit, 17/10/2026).
              <NavLink
                key={item.key}
                to={item.path}
                className={({ isActive }) =>
                  `group flex flex-1 flex-col items-center justify-end gap-1 pb-1.5 focus-visible:outline-none ${isActive ? 'text-brand-700 dark:text-brand-400' : 'text-slate-600 dark:text-slate-400'}`
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={`-mt-8 flex h-14 w-14 items-center justify-center rounded-full shadow-lg transition-transform group-active:scale-90 group-focus-visible:ring-2 group-focus-visible:ring-brand-600 group-focus-visible:ring-offset-2 dark:group-focus-visible:ring-brand-400 dark:group-focus-visible:ring-offset-navy-900 ${
                        isActive ? 'bg-brand-900 ring-4 ring-brand-100 dark:ring-brand-500/30' : 'bg-brand-700 shadow-brand-300 dark:shadow-brand-900'
                      }`}
                    >
                      <Plus size={28} color="white" strokeWidth={3} aria-hidden />
                    </span>
                    <span className="text-xs font-semibold">{item.label}</span>
                  </>
                )}
              </NavLink>
            ) : (
              <NavLink
                key={item.key}
                to={item.path}
                {...warm(item.key)}
                className={({ isActive }) =>
                  `flex min-h-[44px] flex-1 flex-col items-center justify-center gap-1 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
                    isActive ? 'text-brand-700 dark:text-brand-400' : 'text-slate-600 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <NavIcon icon={item.icon} size={24} strokeWidth={isActive ? 2.5 : 2} badge={badgeFor(item.key)} />
                    <span className="text-xs font-semibold">{item.label}</span>
                  </>
                )}
              </NavLink>
            ),
          )}
        </div>
      </nav>

      {/* Phones: the whole menu, dropped from the ☰ button in the header. */}
      {showMore && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={() => setShowMore(false)} />
          <div
            ref={moreRef} role="dialog" aria-modal="true"
            aria-label="Menu"
            data-testid="mobile-menu"
            className={`modal-in absolute right-3 top-16 max-h-[calc(100dvh-5rem)] w-[min(22rem,calc(100vw-1.5rem))] overflow-y-auto ${ui.popover}`}
          >
            <nav className="grid grid-cols-3 gap-1">
              {visibleNav.map((item) => (
                <NavLink
                  key={item.key}
                  to={item.path}
                  {...warm(item.key)}
                  className={({ isActive }) =>
                    `flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-xl px-1 py-2 text-center text-xs font-semibold leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
                      isActive
                        ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/20 dark:text-white'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5'
                    }`
                  }
                >
                  <NavIcon icon={item.icon} size={22} badge={badgeFor(item.key)} />
                  {item.label}
                </NavLink>
              ))}
            </nav>
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-100 px-2 pt-2 dark:border-navy-700">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-700 dark:text-slate-100">{auth.member.fullName}</p>
                <p className="truncate text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{roleLabel}</p>
              </div>
              <button
                onClick={auth.logout}
                className="flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:text-slate-300 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
              >
                <LogOut size={16} /> Đăng xuất
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </LiveChannel>
  );
}

/** Which part of the menu a screen belongs to: everyday, the club's content, its administration. */
const NAV_GROUP: Record<NavItem['key'], 'daily' | 'content' | 'admin'> = {
  portal: 'daily', notifications: 'daily', tasks: 'daily', events: 'daily', create: 'daily', approvals: 'daily', dashboard: 'daily',
  docs: 'content', posts: 'content', mail: 'content',
  generations: 'admin', settings: 'admin', logs: 'admin',
} as Record<NavItem['key'], 'daily' | 'content' | 'admin'>;

/** Screens outside the menu, named all the same (a member's profile had "HBAC" as its title). */
const EXTRA_TITLES: Array<[RegExp, string]> = [
  [/^\/members\/\d+/, 'Hồ sơ thành viên'],
  [/^\/generations\/new/, 'Chuyển gen'],
];

function titleFor(path: string, nav: NavItem[]): string {
  return nav.find((i) => path.startsWith(i.path))?.label ?? EXTRA_TITLES.find(([re]) => re.test(path))?.[1] ?? 'HBAC Hub';
}
