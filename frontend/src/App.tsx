import type { AppData, PendingCounts } from '@hbac/contract';
import {
  LogOut, MoreHorizontal, PanelLeftClose, PanelLeftOpen, Plus, ShieldCheck, User,
} from 'lucide-react';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { getApi } from './api';
import { AppSkeleton } from './components/AppSkeleton';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NavIcon } from './components/ui/NavIcon';
import { ThemeToggle } from './components/ui/ThemeToggle';
import { useAuth } from './contexts/auth';
import { Approvals } from './features/approvals/Approvals';
import { LoginScreen } from './features/auth/LoginScreen';
import { CreateBill } from './features/bills/CreateBill';
import { Dashboard } from './features/dashboard/Dashboard';
import { Logs } from './features/logs/Logs';
import { Portal } from './features/portal/Portal';
import { SettingsTab } from './features/settings/SettingsTab';
import { readCachedAppData, writeCachedAppData } from './lib/app-data-cache';
import { bootstrap } from './lib/bootstrap';
import { Tab, parseHash, type TabKey } from './lib/hash-router';
import { MEMBER_TABS, NAV_ITEMS } from './nav';

// Memoised so toggling the sidebar (which re-renders App) does not re-render the
// often list-heavy active tab. Their props are stable — see the useMemo below.
const PortalTab = memo(Portal);
const DashboardTab = memo(Dashboard);
const CreateBillTab = memo(CreateBill);
const ApprovalsTab = memo(Approvals);
const SettingsScreen = memo(SettingsTab);
const LogsTab = memo(Logs);

const EMPTY_COUNTS: PendingCounts = { ownerPending: 0, pendingBills: 0, adminPending: 0 };

export function App() {
  const auth = useAuth();
  const api = getApi();

  const [activeTab, setActiveTab] = useState<TabKey>(() => parseHash().tab ?? Tab.PORTAL);
  const [loading, setLoading] = useState(true);
  const [appData, setAppData] = useState<AppData | null>(readCachedAppData); // lazy: hydrate before first paint
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('hbac-sidebar') === 'collapsed';
    } catch {
      return false;
    }
  });
  const [showMore, setShowMore] = useState(false); // mobile "Thêm" sheet
  const [pendingCounts, setPendingCounts] = useState<PendingCounts>(EMPTY_COUNTS);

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

  // Stable references so the memoised tabs actually skip re-renders.
  // Hooks must all run before the early returns below (Rules of Hooks).
  const membersData = useMemo(() => appData?.members ?? [], [appData]);
  const banksData = useMemo(() => appData?.banks ?? [], [appData]);
  const settingsData = appData?.settings ?? null;

  // activeTab -> URL hash, so a refresh keeps the screen and Back/Forward works.
  useEffect(() => {
    const desired = '#/' + activeTab;
    const current = (window.location.hash || '').split('?')[0];
    if (current === desired) return;
    try {
      // First navigation replaces, so we do not add a history entry for the landing tab.
      if (!window.location.hash) window.history.replaceState(null, '', desired);
      else window.history.pushState(null, '', desired);
    } catch {
      window.location.hash = desired;
    }
  }, [activeTab]);

  // URL hash -> activeTab (Back/Forward, hand-edited URL, email deep link).
  useEffect(() => {
    const onNav = () => {
      const t = parseHash().tab;
      if (t) setActiveTab(t);
    };
    window.addEventListener('hashchange', onNav);
    window.addEventListener('popstate', onNav);
    return () => {
      window.removeEventListener('hashchange', onNav);
      window.removeEventListener('popstate', onNav);
    };
  }, []);

  /**
   * Single writer for the payload, so the fetch effect and reloadData cannot
   * drift: both update state AND the cache. A member add/edit/deactivate
   * refreshes through reloadData; if that skipped the cache, the next reload
   * would flash a stale member list.
   */
  const applyAppData = useCallback((d: AppData) => {
    setAppData(d);
    writeCachedAppData(d);
  }, []);

  const reloadData = useCallback(() => {
    if (auth.token) void api.getData(auth.token).then(applyAppData).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.token, applyAppData]);

  /**
   * Hydrate from cache synchronously, before paint, so a fresh login (where
   * login() already delivered the payload) or a cached re-open shows content
   * with no skeleton frame at all.
   */
  useLayoutEffect(() => {
    if (!auth.token) {
      setAppData(null);
      setLoading(false);
      return;
    }
    const seed = bootstrap.data ?? readCachedAppData(); // in-memory login payload first, then cache
    if (seed) {
      setAppData(seed);
      setLoading(false);
    } else {
      setLoading(true);
    }
  }, [auth.token]);

  /**
   * Revalidate in the background. Skipped ONLY when login delivered the payload
   * in memory (already applied above), so signing in costs one round-trip even
   * if the cache write failed. A reload, or a backend that has not been
   * redeployed, leaves bootstrap.data null and falls through to getData — so
   * the app can never be stranded on the skeleton.
   */
  useEffect(() => {
    if (!auth.token) return;
    if (bootstrap.data) {
      bootstrap.data = null;
      return;
    }
    let cancelled = false;
    void api
      .getData(auth.token)
      .then((data) => {
        if (!cancelled) applyAppData(data);
      })
      .catch((e: unknown) => console.error(e))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.token]);

  /**
   * Counts for the Duyệt nav dot. Re-fetched on tab change so the dot clears
   * after approving or rejecting on the Duyệt screen.
   */
  useEffect(() => {
    if (!auth.token) return;
    let cancelled = false;
    void api
      .getPendingCounts(auth.token)
      .then((c) => {
        if (!cancelled && c) setPendingCounts(c);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.token, activeTab]);

  if (!auth.token) return <LoginScreen />;

  // Only block on a skeleton when there is nothing to show. With a cached
  // payload we render the real app and let the refresh swap data in silently.
  if (loading && !appData) return <AppSkeleton />;

  const isAdmin = auth.isAdmin;
  const visibleNav = isAdmin ? NAV_ITEMS : NAV_ITEMS.filter((i) => MEMBER_TABS.includes(i.key));
  // The mobile bar keeps to 5 slots: frequent tabs on the bar, the rest in "Thêm".
  const mobilePrimaryKeys: TabKey[] = isAdmin
    ? [Tab.PORTAL, Tab.DASHBOARD, Tab.CREATE, Tab.APPROVALS]
    : MEMBER_TABS;
  const mobilePrimary = NAV_ITEMS.filter((i) => mobilePrimaryKeys.includes(i.key));
  const mobileMore = visibleNav.filter((i) => !mobilePrimaryKeys.includes(i.key));

  /** Role guard: a non-admin can only reach their allowed tabs. */
  const renderContent = () => {
    const tab = !isAdmin && !MEMBER_TABS.includes(activeTab) ? Tab.PORTAL : activeTab;
    switch (tab) {
      case Tab.CREATE:
        return <CreateBillTab members={membersData} />;
      case Tab.DASHBOARD:
        return <DashboardTab />;
      case Tab.APPROVALS:
        return <ApprovalsTab />;
      case Tab.SETTINGS:
        return (
          <SettingsScreen
            initialSettings={settingsData}
            members={membersData}
            banks={banksData}
            onMembersChanged={reloadData}
          />
        );
      case Tab.LOGS:
        return <LogsTab />;
      case Tab.PORTAL:
      default:
        return <PortalTab settings={settingsData} />;
    }
  };

  const activeLabel = NAV_ITEMS.find((i) => i.key === activeTab)?.label ?? 'HBAC';

  /**
   * Dot on the Duyệt tab: for an admin, bills awaiting approval plus every
   * pending payment; for a member, only payments awaiting their own approval
   * as bill owner. No other tab carries a dot.
   */
  const badgeFor = (key: TabKey) => {
    if (key !== Tab.APPROVALS) return 0;
    return isAdmin ? pendingCounts.pendingBills + pendingCounts.adminPending : pendingCounts.ownerPending;
  };

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-navy-950">
      {/* ===== Desktop sidebar ===== */}
      <aside
        className={`relative hidden shrink-0 flex-col border-r border-slate-200 bg-white text-slate-700 transition-[width] duration-300 ease-in-out md:flex dark:border-navy-800 dark:bg-navy-900 dark:text-white ${collapsed ? 'w-[76px]' : 'w-60 lg:w-64'}`}
      >
        <div className="flex items-center gap-3 overflow-hidden px-[18px] py-6">
          <img src="/logo/ava.png" alt="HBAC" className="h-11 w-11 shrink-0 rounded-full dark:hidden" />
          <img src="/logo/ava-white.png" alt="HBAC" className="hidden h-11 w-11 shrink-0 rounded-full dark:block" />
          <div
            className={`min-w-0 transition-opacity duration-200 ${collapsed ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
          >
            <p className="truncate text-base font-bold leading-tight text-slate-800 dark:text-white">
              HBAC Finance
            </p>
            <p className="truncate text-[11px] font-medium leading-snug text-slate-400 dark:text-brand-200/80">
              HUST Business Analytics Club
            </p>
          </div>
        </div>

        {/* Collapse toggle — an edge notch centred on the sidebar's vertical middle. */}
        <button
          onClick={toggleSidebar}
          aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
          title={collapsed ? 'Mở rộng' : 'Thu gọn'}
          className="absolute -right-3 top-1/2 z-30 hidden h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-400 shadow-sm transition-colors hover:bg-slate-50 hover:text-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 md:flex dark:border-navy-700 dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-navy-700"
        >
          {collapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
        </button>

        <nav className="flex-1 space-y-1 overflow-x-hidden px-3 py-2">
          {visibleNav.map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                onClick={() => setActiveTab(item.key)}
                title={collapsed ? item.label : undefined}
                className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                  active
                    ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/20 dark:text-white'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white'
                }`}
              >
                <NavIcon
                  icon={item.icon}
                  size={20}
                  strokeWidth={active ? 2.5 : 2}
                  className={active ? 'text-brand-600 dark:text-brand-300' : ''}
                  badge={badgeFor(item.key)}
                />
                <span
                  className={`whitespace-nowrap transition-opacity duration-200 ${collapsed ? 'opacity-0' : 'opacity-100'}`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 overflow-hidden border-t border-slate-200 px-4 py-4 dark:border-white/10">
          {collapsed ? (
            <button
              onClick={auth.logout}
              title={`Đăng xuất (${auth.member?.fullName ?? ''})`}
              aria-label="Đăng xuất"
              className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition-colors hover:bg-rose-100 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-rose-500/20 dark:hover:text-rose-300"
            >
              <LogOut size={16} />
            </button>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-2.5 dark:bg-white/5">
              <div className="flex min-w-0 items-center gap-2">
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${isAdmin ? 'bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300' : 'bg-brand-100 text-brand-600 dark:bg-brand-500/20 dark:text-brand-300'}`}
                >
                  {isAdmin ? <ShieldCheck size={16} /> : <User size={16} />}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-slate-700 dark:text-slate-100">
                    {auth.member?.fullName ?? '—'}
                  </p>
                  <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                    {isAdmin ? 'Admin' : 'Thành viên'}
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
            <img src="/logo/ava.png" alt="HBAC" className="h-9 w-9 rounded-full md:hidden" />
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-800 dark:text-slate-100 md:text-xl">
                {activeLabel}
              </h1>
              <p className="text-xs font-medium text-slate-400 md:hidden">HBAC Finance</p>
            </div>
          </div>
          <div className="flex items-center gap-2 md:hidden">
            <ThemeToggle className="bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-navy-700" />
            <button
              onClick={auth.logout}
              aria-label="Đăng xuất"
              title="Đăng xuất"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-colors hover:bg-rose-100 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-rose-500/20 dark:hover:text-rose-300"
            >
              <LogOut size={18} />
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto pb-28 md:pb-10">
          {/* key={activeTab} remounts this wrapper on each tab change so the fade
              replays AND a crashed tab's error boundary resets on navigation. */}
          <div key={activeTab} className="tab-fade mx-auto w-full max-w-screen-2xl px-4 py-4 md:px-8 md:py-6">
            <ErrorBoundary>{renderContent()}</ErrorBoundary>
          </div>
        </main>
      </div>

      {/* ===== Mobile bottom nav ===== */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 pb-safe backdrop-blur dark:border-navy-700 dark:bg-navy-900/95 md:hidden">
        <div className="relative flex h-16 items-stretch justify-around px-2">
          {mobilePrimary.map((item) => {
            const active = activeTab === item.key;
            if (item.key === Tab.CREATE) {
              return (
                <div key={item.key} className="relative -top-6">
                  <button
                    onClick={() => {
                      setActiveTab(Tab.CREATE);
                      setShowMore(false);
                    }}
                    aria-label="Tạo bill"
                    className={`flex h-14 w-14 items-center justify-center rounded-full shadow-lg transition-transform active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                      active
                        ? 'bg-brand-900 ring-4 ring-brand-100 dark:ring-brand-500/30'
                        : 'bg-brand-600 shadow-brand-300 dark:shadow-brand-900'
                    }`}
                  >
                    <Plus size={28} color="white" strokeWidth={3} />
                  </button>
                </div>
              );
            }
            return (
              <button
                key={item.key}
                onClick={() => {
                  setActiveTab(item.key);
                  setShowMore(false);
                }}
                className={`flex min-h-[44px] flex-1 flex-col items-center justify-center gap-1 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                  active ? 'text-brand-600 dark:text-brand-400' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                }`}
              >
                <NavIcon icon={item.icon} size={24} strokeWidth={active ? 2.5 : 2} badge={badgeFor(item.key)} />
                <span className="text-[11px] font-semibold">{item.label}</span>
              </button>
            );
          })}
          {mobileMore.length > 0 &&
            (() => {
              const moreActive = mobileMore.some((i) => i.key === activeTab);
              return (
                <button
                  onClick={() => setShowMore(true)}
                  aria-label="Thêm"
                  className={`flex min-h-[44px] flex-1 flex-col items-center justify-center gap-1 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                    moreActive
                      ? 'text-brand-600 dark:text-brand-400'
                      : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                  }`}
                >
                  <MoreHorizontal size={24} strokeWidth={moreActive ? 2.5 : 2} />
                  <span className="text-[11px] font-semibold">Thêm</span>
                </button>
              );
            })()}
        </div>
      </nav>

      {showMore && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm"
            onClick={() => setShowMore(false)}
          />
          <div className="modal-in absolute bottom-0 left-0 right-0 rounded-t-3xl border-t border-slate-200 bg-white pb-safe shadow-2xl dark:border-navy-700 dark:bg-navy-900">
            <div className="mx-auto mt-3 h-1.5 w-10 rounded-full bg-slate-200 dark:bg-navy-700" />
            <div className="p-3">
              {mobileMore.map((item) => {
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => {
                      setActiveTab(item.key);
                      setShowMore(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                      active
                        ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/20 dark:text-white'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5'
                    }`}
                  >
                    <NavIcon icon={item.icon} size={20} badge={badgeFor(item.key)} /> {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
