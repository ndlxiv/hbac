import { LogOut, MoreHorizontal, PanelLeftClose, PanelLeftOpen, Plus, ShieldCheck, User } from 'lucide-react';
import { legacyPath } from '@hbac/contract';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AppSkeleton } from './components/AppSkeleton';
import { NavIcon } from './components/ui/NavIcon';
import { ThemeToggle } from './components/ui/ThemeToggle';
import { useAuth } from './contexts/auth';
import { NotificationBell } from './pages/notifications/NotificationBell';
import { navFor, paths, type NavItem } from './routes/paths';
import { useMyProfile, usePendingCounts } from './services/queries';
import { prefetchMemberArea } from './routes/lazy-pages';

/**
 * The application shell: sidebar, header, mobile nav, and an <Outlet> for the
 * active route.
 *
 * Data loading lives in the screens (via React Query), not here — the old App
 * component fetched the bootstrap payload, tracked loading, and owned the
 * router, which is why it had grown to 475 lines.
 */
export function AppLayout() {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('hbac-sidebar') === 'collapsed';
    } catch {
      return false;
    }
  });
  const [showMore, setShowMore] = useState(false);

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
  useEffect(() => setShowMore(false), [location.pathname]);

  const toggleSidebar = () =>
    setCollapsed((c) => {
      const next = !c;
      try {
        localStorage.setItem('hbac-sidebar', next ? 'collapsed' : 'expanded');
      } catch {
        // Blocked storage: the choice just does not persist.
      }
      return next;
    });

  // Auth is handled by RequireAuth above this layout; by the time we render,
  // a token exists. A missing profile only means the payload is still loading.
  if (!auth.member) return <AppSkeleton />;

  const { can, isAdministrator } = auth;
  const approver = can('bills.approve');
  const visibleNav = navFor(can, auth.isAlumni);
  // The mobile bar keeps to 5 slots; the rest go in "Thêm".
  const primaryKeys: NavItem['key'][] = can('reports.view')
    ? ['portal', 'dashboard', 'create', 'approvals']
    : ['portal', 'create', 'approvals', 'settings'];
  // What the sidebar says you are: your first role, or plain member.
  const roleLabel = auth.member.roles?.[0]?.name ?? 'Thành viên';
  const mobilePrimary = visibleNav.filter((i) => primaryKeys.includes(i.key));
  const mobileMore = visibleNav.filter((i) => !primaryKeys.includes(i.key));

  const activeLabel = visibleNav.find((i) => location.pathname.startsWith(i.path))?.label ?? 'HBAC';

  /**
   * Dot on the Duyệt tab: for an approver, bills awaiting approval plus every
   * pending payment; for anyone else, only payments awaiting their own
   * approval as bill owner.
   */
  const badgeFor = (key: NavItem['key']) => {
    if (!counts) return 0;
    if (key === 'notifications') return counts.unreadNotifications;
    if (key !== 'approvals') return 0;
    return approver ? counts.pendingBills + counts.adminPending : counts.ownerPending;
  };

  const sidebarLinkClass = (active: boolean) =>
    `flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
      active
        ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/20 dark:text-white'
        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white'
    }`;

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-navy-950">
      {/* ===== Desktop sidebar ===== */}
      <aside
        className={`relative hidden shrink-0 flex-col border-r border-slate-200 bg-white text-slate-700 transition-[width] duration-300 ease-in-out md:flex dark:border-navy-800 dark:bg-navy-900 dark:text-white ${collapsed ? 'w-[76px]' : 'w-60 lg:w-64'}`}
      >
        <div className="flex items-center gap-3 overflow-hidden px-[18px] py-6">
          <img src="/logo/ava.webp" alt="HBAC" width={44} height={44} decoding="async" className="h-11 w-11 shrink-0 rounded-full dark:hidden" />
          <img src="/logo/ava-white.webp" alt="HBAC" width={44} height={44} decoding="async" className="hidden h-11 w-11 shrink-0 rounded-full dark:block" />
          <div className={`min-w-0 transition-opacity duration-200 ${collapsed ? 'pointer-events-none opacity-0' : 'opacity-100'}`}>
            <p className="truncate text-base font-bold leading-tight text-slate-800 dark:text-white">HBAC Hub</p>
            <p className="truncate text-[11px] font-medium leading-snug text-slate-400 dark:text-brand-200/80">
              HUST Business Analytics Club
            </p>
          </div>
        </div>

        <button
          onClick={toggleSidebar}
          aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
          title={collapsed ? 'Mở rộng' : 'Thu gọn'}
          className="absolute -right-3 top-1/2 z-30 hidden h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-400 shadow-sm transition-colors hover:bg-slate-50 hover:text-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 md:flex dark:border-navy-700 dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-navy-700"
        >
          {collapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
        </button>

        <nav className="flex-1 space-y-1 overflow-x-hidden px-3 py-2">
          {visibleNav.map((item) => (
            <NavLink
              key={item.key}
              to={item.path}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) => sidebarLinkClass(isActive)}
            >
              {({ isActive }) => (
                <>
                  <NavIcon
                    icon={item.icon}
                    size={20}
                    strokeWidth={isActive ? 2.5 : 2}
                    className={isActive ? 'text-brand-600 dark:text-brand-300' : ''}
                    badge={badgeFor(item.key)}
                  />
                  <span className={`whitespace-nowrap transition-opacity duration-200 ${collapsed ? 'opacity-0' : 'opacity-100'}`}>
                    {item.label}
                  </span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="space-y-3 overflow-hidden border-t border-slate-200 px-4 py-4 dark:border-white/10">
          {collapsed ? (
            <button
              onClick={auth.logout}
              title={`Đăng xuất (${auth.member.fullName})`}
              aria-label="Đăng xuất"
              className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition-colors hover:bg-rose-100 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-rose-500/20 dark:hover:text-rose-300"
            >
              <LogOut size={16} />
            </button>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-2.5 dark:bg-white/5">
              <div className="flex min-w-0 items-center gap-2">
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${isAdministrator ? 'bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300' : 'bg-brand-100 text-brand-600 dark:bg-brand-500/20 dark:text-brand-300'}`}
                >
                  {isAdministrator ? <ShieldCheck size={16} /> : <User size={16} />}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-slate-700 dark:text-slate-100">{auth.member.fullName}</p>
                  <p className="truncate text-[10px] font-medium uppercase tracking-wide text-slate-400" title={auth.member.roles?.map((r) => r.name).join(', ')}>
                    {roleLabel}
                    {(auth.member.roles?.length ?? 0) > 1 && ` +${auth.member.roles.length - 1}`}
                  </p>
                </div>
              </div>
              <button
                onClick={auth.logout}
                title="Đăng xuất"
                aria-label="Đăng xuất"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-100 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 dark:hover:bg-rose-500/20 dark:hover:text-rose-300"
              >
                <LogOut size={16} />
              </button>
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <p
              className={`overflow-hidden whitespace-nowrap text-[11px] font-semibold uppercase tracking-wider text-slate-400 transition-all duration-200 dark:text-brand-200/70 ${collapsed ? 'w-0 opacity-0' : 'w-auto opacity-100'}`}
            >
              Data speak, we listen
            </p>
            <ThemeToggle className="shrink-0 bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/10 dark:text-white dark:hover:bg-white/20" />
          </div>
        </div>
      </aside>

      {/* ===== Main column ===== */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-100 bg-white/80 px-4 py-3 backdrop-blur-md dark:border-navy-700 dark:bg-navy-900/80 md:px-8 md:py-4">
          <div className="flex items-center gap-3">
            <img src="/logo/ava.webp" alt="HBAC" width={36} height={36} decoding="async" className="h-9 w-9 rounded-full md:hidden" />
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-800 dark:text-slate-100 md:text-xl">
                {activeLabel}
              </h1>
              <p className="text-xs font-medium text-slate-400 md:hidden">HBAC Hub</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell className="bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-navy-700" />
            <ThemeToggle className="bg-slate-100 text-slate-600 hover:bg-slate-200 md:hidden dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-navy-700" />
            <button
              onClick={auth.logout}
              aria-label="Đăng xuất"
              title="Đăng xuất"
              className="flex h-10 w-10 items-center md:hidden justify-center rounded-full bg-slate-100 text-slate-600 transition-colors hover:bg-rose-100 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-rose-500/20 dark:hover:text-rose-300"
            >
              <LogOut size={18} />
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto pb-28 md:pb-10">
          {/* key on the path so the fade replays on navigation. */}
          <div key={location.pathname} className="tab-fade mx-auto w-full max-w-screen-2xl px-4 py-4 md:px-8 md:py-6">
            <Outlet />
          </div>
        </main>
      </div>

      {/* ===== Mobile bottom nav ===== */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 pb-safe backdrop-blur dark:border-navy-700 dark:bg-navy-900/95 md:hidden">
        <div className="relative flex h-16 items-stretch justify-around px-2">
          {mobilePrimary.map((item) =>
            item.key === 'create' ? (
              <div key={item.key} className="relative -top-6">
                <NavLink
                  to={item.path}
                  aria-label="Tạo bill"
                  className={({ isActive }) =>
                    `flex h-14 w-14 items-center justify-center rounded-full shadow-lg transition-transform active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                      isActive
                        ? 'bg-brand-900 ring-4 ring-brand-100 dark:ring-brand-500/30'
                        : 'bg-brand-600 shadow-brand-300 dark:shadow-brand-900'
                    }`
                  }
                >
                  <Plus size={28} color="white" strokeWidth={3} />
                </NavLink>
              </div>
            ) : (
              <NavLink
                key={item.key}
                to={item.path}
                className={({ isActive }) =>
                  `flex min-h-[44px] flex-1 flex-col items-center justify-center gap-1 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                    isActive ? 'text-brand-600 dark:text-brand-400' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <NavIcon icon={item.icon} size={24} strokeWidth={isActive ? 2.5 : 2} badge={badgeFor(item.key)} />
                    <span className="text-[11px] font-semibold">{item.label}</span>
                  </>
                )}
              </NavLink>
            ),
          )}
          {mobileMore.length > 0 && (
            <button
              onClick={() => setShowMore(true)}
              aria-label="Thêm"
              className={`flex min-h-[44px] flex-1 flex-col items-center justify-center gap-1 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                mobileMore.some((i) => location.pathname.startsWith(i.path))
                  ? 'text-brand-600 dark:text-brand-400'
                  : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
              }`}
            >
              <MoreHorizontal size={24} />
              <span className="text-[11px] font-semibold">Thêm</span>
            </button>
          )}
        </div>
      </nav>

      {showMore && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={() => setShowMore(false)} />
          <div className="modal-in absolute bottom-0 left-0 right-0 rounded-t-3xl border-t border-slate-200 bg-white pb-safe shadow-2xl dark:border-navy-700 dark:bg-navy-900">
            <div className="mx-auto mt-3 h-1.5 w-10 rounded-full bg-slate-200 dark:bg-navy-700" />
            <div className="p-3">
              {mobileMore.map((item) => (
                <NavLink
                  key={item.key}
                  to={item.path}
                  className={({ isActive }) =>
                    `flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                      isActive
                        ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/20 dark:text-white'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5'
                    }`
                  }
                >
                  <NavIcon icon={item.icon} size={20} badge={badgeFor(item.key)} /> {item.label}
                </NavLink>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
