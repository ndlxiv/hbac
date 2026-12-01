import { Menu, PanelLeftClose, PanelLeftOpen, Plus, X } from 'lucide-react';
import { AccountMenu } from './components/AccountMenu';
import { legacyPath } from '@hbac/contract';
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AppSkeleton } from './components/AppSkeleton';
import { afterSheetClosed, BottomSheet, sheetRow } from './components/ui/BottomSheet';
import { LiveChannel } from './contexts/live';
import { NavIcon } from './components/ui/NavIcon';
import { ThemeToggle } from './components/ui/ThemeToggle';
import { useAuth } from './contexts/auth';
import { NotificationBell } from './pages/notifications/NotificationBell';
import { createEntries } from './routes/create-menu';
import { navFor, paths, type NavItem } from './routes/paths';
import { useSidebarState } from './routes/sidebar-state';
import { useMyProfile, usePendingCounts, usePrefetchTasks } from './services/queries';
import { prefetchMemberArea } from './routes/lazy-pages';
import { runPrefetch, screenPrefetch } from './routes/screen-prefetch';
import { useQueryClient } from '@tanstack/react-query';
import * as ui from './components/ui/styles';
import { useAccountDialog } from './hooks/use-account-dialog';
import { useModal } from './hooks/use-modal';
import { OPEN_DIALOGS } from './hooks/use-selection';
import { visibleGroups } from './pages/settings/settings-sections';
import { PageTitleContext } from './components/ui/PageHeader';

/** Account settings, a dialog over any screen while the address holds ?settings= (Plan BI); its own chunk. */
const AccountDialog = lazy(() => import('./pages/settings/AccountDialog').then((m) => ({ default: m.AccountDialog })));

/** The folded sidebar opens over the page after the pointer rests this long, and folds this long after it leaves. */
const PEEK_OPEN_MS = 200;
const PEEK_CLOSE_MS = 300;
/** Only a mouse or a pen hovers; a finger's emulated mouseenter must not open the sidebar (Plan CF). */
const peekPointer = (type: string) => type === 'mouse' || type === 'pen';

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
  // Screens with their own action bar at the bottom: Tạo bill, a mail campaign (Plan AW), and writing a document
  // (Plan CE D: the phone's bar took the room of the words).
  const actionScreen = location.pathname === paths.create || /^\/mail\/[^/]+$/.test(location.pathname) || /^\/docs\/(new|[^/]+\/edit)$/.test(location.pathname);
  // The task board takes every pixel of a wide screen (Plan AQ 1b); other pages keep a readable width.
  // The task board and Tài liệu (28/11/2026: read like a docs site, its tree and outline at the screen's edges) go edge to
  // edge, and Bài viết's, Gửi mail's and Thông báo's lists, laid out as the same hub (Plans CQ 2, CR, CU).
  const fullWidth = location.pathname === paths.tasks || location.pathname === '/docs' || location.pathname.startsWith('/docs/') || location.pathname === paths.posts || location.pathname === '/mail' || location.pathname === paths.notifications;

  // Narrow or full by screen width and page (routes/sidebar-state.ts); a click wins where it was made.
  const { collapsed, toggle: toggleSidebar } = useSidebarState(location.pathname);
  // Folded, the sidebar opens over the page while the pointer (or keyboard focus) is on it and
  // folds again when it leaves, as it always did (kept on the user's word, 17/10/2026).
  // Plan CF: only a real pointer opens it (a tap on a touch screen fires mouseenter too, and left it
  // lying over the page just opened); focus opens it only from the keyboard (:focus-visible), so
  // coming back to the tab after a click does not; leaving waits 300 ms, so a pointer slipping past
  // the edge for a moment does not fold it; Esc folds it (WCAG 1.4.13).
  const [peek, setPeek] = useState(false);
  const peekTimer = useRef<number | undefined>(undefined);
  const startPeek = () => {
    window.clearTimeout(peekTimer.current);
    if (collapsed && !peek) peekTimer.current = window.setTimeout(() => setPeek(true), PEEK_OPEN_MS);
  };
  const endPeek = () => {
    window.clearTimeout(peekTimer.current);
    setPeek(false);
  };
  const leavePeek = () => {
    window.clearTimeout(peekTimer.current);
    peekTimer.current = window.setTimeout(() => setPeek(false), peek ? PEEK_CLOSE_MS : 0);
  };
  useEffect(() => () => window.clearTimeout(peekTimer.current), []);
  // Drawn narrow: folded and not opened by the pointer.
  const narrow = collapsed && !peek;
  const [showMore, setShowMore] = useState(false);
  const moreRef = useModal<HTMLDivElement>(() => setShowMore(false), showMore);
  const settingsDialog = useAccountDialog();
  const [showCreate, setShowCreate] = useState(false);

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

  // Opened straight from a link: the screen's data is asked for now, while its chunk still downloads (Plan DL 4).
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!auth.member) return;
    runPrefetch(queryClient, screenPrefetch(window.location.pathname, window.location.search, { me: auth.member.memberId, isAlumni: auth.isAlumni, can: auth.can as (p: string) => boolean }, queryClient));
    // Only the address the shell mounted on: later moves are in-app, whose chunk is warm and whose screen asks at once.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The screens a member opens next, fetched while the browser is idle.
  // After the screen opened has shown and the network is quiet, so they do not compete with its own files and data (Plan DL 5).
  useEffect(() => prefetchMemberArea(() => (document.getElementById('main')?.textContent?.trim().length ?? 0) > 0), []);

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
    if (screenTitle) document.title = `${screenTitle} | HBAC`;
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
    if (document.querySelector(OPEN_DIALOGS)) return;
    if (first && document.activeElement && document.activeElement !== document.body) return;
    mainRef.current?.focus({ preventScroll: true });
  }, [location.pathname, hasMember]);

  if (!auth.member) return <AppSkeleton />;

  const { can } = auth;
  const approver = can('bills.approve');
  const visibleNav = navFor(can, auth.isAlumni);
  // Phones: every screen is in the ☰ menu at the top; the bottom bar keeps four
  // frequent ones, two each side of "+" (Tạo bill) so the button sits in the middle.
  const barSides = BAR_ORDER.flatMap((k) => visibleNav.filter((i) => i.key === k)).slice(0, 4);
  // The middle "+" (Plan BY): what this member may create, in a sheet, the screen's own first; with only
  // a khoản to create it opens the form at once (Plan BT). The menu's Thu/Chi is the list. A former member has no form.
  const creatable = createEntries(can, location.pathname);
  const createItem: NavItem | undefined = auth.isAlumni ? undefined : { key: 'create', path: paths.create, icon: Plus, label: 'Tạo' };
  const mobileBar = createItem ? [...barSides.slice(0, 2), createItem, ...barSides.slice(2)] : barSides;

  const activeLabel = screenTitle ?? 'HBAC';

  // Cài đặt opens over the screen you are on (Plan BY): the club's first section on a computer, the list on a phone.
  const settingsOpen = new URLSearchParams(location.search).has('settings');
  const settingsLink = settingsDialog.link(window.matchMedia('(min-width: 1024px)').matches ? visibleGroups(can)[0]?.sections[0]?.key ?? 'profile' : 'menu');
  const navTo = (item: NavItem) => (item.key === 'settings' ? settingsLink : { to: item.path });
  const lit = (item: NavItem, here: boolean) => (item.key === 'settings' ? settingsOpen : (here && !settingsOpen) || litFor(item, location.pathname));

  /**
   * Dot on Duyệt: the work waiting on the viewer, as the Cần xử lý tab lists it (Plan BV): shares
   * reported as paid on a khoản they fronted, and for an approver the khoản awaiting approval and
   * the club's reimbursements still to pay back (never their own). Only a dot at the corner of the
   * icon, never a number: the numbers are on the screen inside.
   */
  const badgeFor = (key: NavItem['key']) => {
    if (!counts) return 0;
    if (key === 'notifications') return counts.acknowledgements ?? 0;
    if (key === 'portal') return counts.unpaidForMe ?? 0;
    if (key === 'mail') return counts.campaignsToApprove ?? 0;
    if (key === 'tasks') return counts.tasksForMe;
    if (key !== 'approvals') return 0;
    // The reimbursements to pay back come counted for holders of fund.pay only (Plan AR).
    return counts.ownerPending + (approver ? counts.pendingBills : 0) + (counts.reimbursePending ?? 0);
  };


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
      {/* As Cloudflare's dashboard (17/10/2026): the screens in groups under small headings, the
          button that folds the sidebar at its foot; folded, icons only, each named in a tooltip.
          Who is signed in, and signing out, sit top right (AccountMenu). */}
      {/* The outer box holds the sidebar's place; opened by the pointer while folded, the
          sidebar lies over the page instead of pushing it. */}
      <div className={`relative hidden shrink-0 transition-[width] duration-200 ease-out motion-reduce:transition-none md:block ${collapsed ? 'w-16' : 'w-60'}`}>
      <aside
        aria-label="Thanh bên"
        onPointerEnter={(e) => peekPointer(e.pointerType) && startPeek()}
        onPointerLeave={(e) => peekPointer(e.pointerType) && leavePeek()}
        onFocus={(e) => e.target.matches(':focus-visible') && startPeek()}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && endPeek()}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && peek) {
            e.stopPropagation();
            endPeek();
          }
        }}
        className={`absolute inset-y-0 left-0 z-40 flex flex-col border-r border-slate-200 bg-white text-slate-700 transition-[width,box-shadow] duration-200 ease-out motion-reduce:transition-none dark:border-navy-800 dark:bg-navy-900 dark:text-white ${
          narrow ? 'w-16' : 'w-60'
        } ${collapsed && peek ? 'shadow-2xl' : ''}`}
      >
        {/* One layout folded or open (18/10/2026): only the width moves and what does not fit is
            clipped, so opening slides instead of jumping (icons kept in place, names fading in). */}
        <div className="flex h-16 shrink-0 items-center gap-2.5 overflow-hidden border-b border-slate-100 px-4 dark:border-navy-800">
          <img src="/logo/ava.webp" alt="HBAC" width={32} height={32} loading="lazy" decoding="async" className="h-8 w-8 max-w-none shrink-0 rounded-full dark:hidden" />
          <img src="/logo/ava-white.webp" alt="HBAC" width={32} height={32} loading="lazy" decoding="async" className="hidden h-8 w-8 max-w-none shrink-0 rounded-full dark:block" />
          <p aria-hidden={narrow} className={`whitespace-nowrap text-[17px] font-extrabold tracking-tight text-slate-900 transition-opacity duration-200 dark:text-white ${narrow ? 'opacity-0' : 'opacity-100'}`}>HBAC</p>
        </div>

        <nav aria-label="Menu chính" className="flex-1 overflow-y-auto overflow-x-hidden px-3 pb-3">
          {NAV_GROUPS.map((g, gi) => {
            const items = visibleNav.filter((it) => NAV_GROUP[it.key] === g.key);
            if (items.length === 0) return null;
            return (
              <div key={g.key}>
                {/* The group's name open, a rule folded, in the same box: nothing below moves. */}
                <div className="relative h-9 [@media(max-height:800px)]:h-7">
                  <p aria-hidden={narrow} className={`absolute bottom-1.5 left-3 whitespace-nowrap text-xs font-bold uppercase tracking-wider text-slate-500 transition-opacity duration-200 dark:text-slate-400 ${narrow ? 'opacity-0' : 'opacity-100'}`}>{g.label}</p>
                  {gi > 0 && <div aria-hidden className={`absolute left-1 top-1/2 w-8 border-t border-slate-200 transition-opacity duration-200 dark:border-navy-700 ${narrow ? 'opacity-100' : 'opacity-0'}`} />}
                </div>
                <ul className="space-y-0.5">
                  {items.map((item) => (
                    <li key={item.key}>
                      <NavLink
                        {...navTo(item)}
                        {...warm(item.key)}
                        className={({ isActive: here }) => { const isActive = lit(item, here); return (
                          `flex h-10 items-center gap-3 rounded-lg text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 [@media(max-height:800px)]:h-9 [@media(max-height:700px)]:!h-8 ${
                            'px-3'
                          } ${
                            isActive
                              ? 'bg-brand-50 font-semibold text-brand-700 dark:bg-brand-500/15 dark:text-brand-200'
                              : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white'
                          }`
                        ); }}
                      >
                        {({ isActive: here }) => { const isActive = lit(item, here); return (
                          <>
                            {/* Folded, a dot on the icon; open, the count at the end of the row (canvas, 17/10/2026). */}
                            <NavIcon icon={item.icon} size={18} strokeWidth={isActive ? 2.4 : 2} badge={narrow ? badgeFor(item.key) : 0} />
                            <span className={`min-w-0 flex-1 whitespace-nowrap transition-opacity duration-200 ${narrow ? 'opacity-0' : 'opacity-100'}`}>
                              {item.label}
                              {item.key === 'approvals' && badgeFor(item.key) > 0 && <span className="sr-only"> cần xử lý</span>}
                            </span>
                            {badgeFor(item.key) > 0 && (
                              <span aria-hidden={narrow} className={`flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-rose-600 px-1.5 text-xs font-bold tabular-nums leading-none text-white transition-opacity duration-200 ${narrow ? 'opacity-0' : 'opacity-100'}`}>
                                {badgeFor(item.key) > 99 ? '99+' : badgeFor(item.key)}
                                <span className="sr-only"> cần xem</span>
                              </span>
                            )}
                          </>
                        ); }}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-slate-100 p-2 dark:border-navy-800">
          <button
            type="button"
            onClick={() => {
              endPeek();
              toggleSidebar();
            }}
            aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
            aria-expanded={!collapsed}
            title={collapsed ? undefined : 'Thu gọn thanh bên'}
            className={`flex h-9 w-10 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white dark:focus-visible:ring-brand-400 ${
              'ml-1'
            }`}
            data-testid="sidebar-toggle"
          >
            {collapsed ? <PanelLeftOpen size={18} aria-hidden /> : <PanelLeftClose size={18} aria-hidden />}
          </button>
        </div>
      </aside>
      </div>
      {/* ===== Main column ===== */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="sticky top-0 z-20 flex shrink-0 items-center justify-between border-b border-slate-100 bg-white/80 h-[52px] px-4 backdrop-blur-md dark:border-navy-800 dark:bg-navy-900/95 md:h-16 md:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <img src="/logo/ava.webp" alt="HBAC" width={28} height={28} loading="lazy" decoding="async" className="h-7 w-7 rounded-full md:hidden" />
            <div className="min-w-0">
              <h1 className="truncate text-[17px] font-bold tracking-tight text-slate-800 dark:text-slate-100 md:text-xl">
                {activeLabel}
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell className="bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-navy-700" />
            {/* A phone keeps the header to what is used daily (Plan BY): the theme is in Cài đặt, Giao diện. */}
            <ThemeToggle className="hidden bg-slate-100 text-slate-600 hover:bg-slate-200 md:flex dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-navy-700" />
            <AccountMenu />
            <button
              onClick={() => setShowMore((v) => !v)}
              aria-label="Menu"
              aria-expanded={showMore}
              className="relative flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-colors hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-navy-700 md:hidden"
            >
              {showMore ? <X size={18} /> : <Menu size={18} />}
              {!showMore && visibleNav.some((i) => badgeFor(i.key)) && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-600 ring-2 ring-white dark:ring-navy-900" />
              )}
            </button>
          </div>
        </header>

        {/* The scrollbar's room is kept from the start: content arriving and making the page scroll
            no longer pushes everything sideways (CLS 0.1–0.15 on several screens, 17/10/2026).
            `relative`: anything absolutely placed inside (a screen reader's hidden line) stays in this
            scrolling box; without it, one deep in a list made the whole page taller and Safari scrolled
            the frame up, showing bare background under it (24/10/2026). */}
        <main id="main" ref={mainRef} tabIndex={-1} className={`relative flex-1 overflow-y-auto [scrollbar-gutter:stable] focus:outline-none ${actionScreen ? '' : 'pb-[calc(60px+env(safe-area-inset-bottom)+1.5rem)] md:pb-10'}`}>
          {/* key on the path so the fade replays on navigation. */}
          <div key={location.pathname} className={`tab-fade mx-auto w-full px-4 py-4 md:px-6 md:py-6 lg:px-8 ${fullWidth ? '' : 'max-w-screen-2xl'}`}>
            <PageTitleContext.Provider value={activeLabel}>
              <Outlet />
            </PageTitleContext.Provider>
          </div>
        </main>
      </div>

      {new URLSearchParams(location.search).has('settings') && (
        <Suspense fallback={null}>
          <AccountDialog />
        </Suspense>
      )}

      {/* ===== Mobile bottom nav ===== */}
      {/* Hidden on screens that dock their own action bar at the bottom: two stacked bars left a gap content slid through. */}
      <nav className={`fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 pb-safe backdrop-blur dark:border-navy-700 dark:bg-navy-900/95 md:hidden ${actionScreen ? 'hidden' : ''}`}>
        <div className="relative flex h-[60px] items-stretch justify-around px-2">
          {mobileBar.map((item) =>
            item.key === 'create' && creatable.length > 1 ? (
              <button
                key={item.key}
                type="button"
                onClick={() => setShowCreate(true)}
                aria-haspopup="dialog"
                aria-label="Tạo mới"
                data-testid="create-open"
                className="group flex flex-1 flex-col items-center justify-end gap-1 pb-1.5 text-slate-600 focus-visible:outline-none dark:text-slate-400"
              >
                <span className="-mt-6 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-brand-700 shadow-lg shadow-brand-300 transition-transform group-active:scale-90 group-focus-visible:ring-2 group-focus-visible:ring-brand-600 group-focus-visible:ring-offset-2 dark:shadow-brand-900">
                  <Plus size={26} color="white" strokeWidth={3} aria-hidden />
                </span>
                <span className="text-[11px] font-semibold">{item.label}</span>
              </button>
            ) : item.key === 'create' ? (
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
                      className={`-mt-6 flex h-[52px] w-[52px] items-center justify-center rounded-full shadow-lg transition-transform group-active:scale-90 group-focus-visible:ring-2 group-focus-visible:ring-brand-600 group-focus-visible:ring-offset-2 dark:group-focus-visible:ring-brand-400 dark:group-focus-visible:ring-offset-navy-900 ${
                        isActive ? 'bg-brand-900 ring-4 ring-brand-100 dark:ring-brand-500/30' : 'bg-brand-700 shadow-brand-300 dark:shadow-brand-900'
                      }`}
                    >
                      <Plus size={26} color="white" strokeWidth={3} aria-hidden />
                    </span>
                    <span className="text-[11px] font-semibold">{item.label}</span>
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
                    <NavIcon icon={item.icon} size={22} strokeWidth={isActive ? 2.5 : 2} badge={badgeFor(item.key)} />
                    <span className="text-[11px] font-semibold">{item.label}</span>
                  </>
                )}
              </NavLink>
            ),
          )}
        </div>
      </nav>

      {showCreate && (
        <BottomSheet title="Tạo mới" onClose={() => setShowCreate(false)}>
          {creatable.map((e) => (
            <button
              key={e.key}
              type="button"
              onClick={() => {
                afterSheetClosed(() => navigate(e.to));
                setShowCreate(false);
              }}
              className={sheetRow()}
            >
              <e.icon size={20} aria-hidden className="shrink-0 text-brand-700 dark:text-brand-300" />
              {e.label}
            </button>
          ))}
        </BottomSheet>
      )}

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
                  {...navTo(item)}
                  {...warm(item.key)}
                  onClick={() => setShowMore(false)}
                  className={({ isActive: here }) => { const isActive = lit(item, here); return (
                    `flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-xl px-1 py-2 text-center text-[11px] font-semibold leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
                      isActive
                        ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/20 dark:text-white'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5'
                    }`
                  ); }}
                >
                  <NavIcon icon={item.icon} size={22} badge={badgeFor(item.key)} />
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>
        </div>
      )}
    </div>
    </LiveChannel>
  );
}

/** The menu's groups, in order, under their headings. */
const NAV_GROUPS = [
  { key: 'daily', label: 'Hoạt động' },
  { key: 'content', label: 'Nội dung' },
  { key: 'admin', label: 'Quản trị' },
] as const;

/** Thu/Chi stays lit while a khoản is being written: the form is a corner of that screen (Plan BT). */
const litFor = (item: NavItem, pathname: string) => item.key === 'bills' && pathname === paths.create;

/** Which part of the menu a screen belongs to: the club's activity, its content, its administration. */
const NAV_GROUP: Record<NavItem['key'], 'daily' | 'content' | 'admin'> = {
  portal: 'daily', notifications: 'daily', tasks: 'daily', events: 'daily', bills: 'daily', create: 'daily', approvals: 'daily', dashboard: 'daily',
  docs: 'content', posts: 'content', mail: 'content',
  generations: 'admin', settings: 'admin', logs: 'admin',
} as Record<NavItem['key'], 'daily' | 'content' | 'admin'>;

/** Screens outside the menu, named all the same (a member's profile had "HBAC" as its title). */
const EXTRA_TITLES: Array<[RegExp, string]> = [
  [/^\/members\/[^/]+/, 'Hồ sơ thành viên'],
  [/^\/generations\/new/, 'Chuyển gen'],
  [/^\/checkin/, 'Điểm danh'],
  [/^\/create-bill/, 'Tạo khoản'],
];

function titleFor(path: string, nav: NavItem[]): string {
  return nav.find((i) => path.startsWith(i.path))?.label ?? EXTRA_TITLES.find(([re]) => re.test(path))?.[1] ?? 'HBAC';
}
