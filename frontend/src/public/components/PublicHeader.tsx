import { LogIn, Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import { useAuth } from '../../contexts/auth';
import { loaders, prefetchMemberArea } from '../../routes/lazy-pages';
import { homeAnchors, paths, publicPaths } from '../../routes/paths';
import { usePublicSiteContent } from '../../services/public-queries';

/**
 * Header for the public site.
 *
 * On the home page the links are anchors into the one-page layout; anywhere
 * else they have to navigate home first, so they become `/#anchor`. Getting
 * that wrong is the usual bug with anchor navigation on a multi-page site.
 */
export function PublicHeader() {
  const { pathname } = useLocation();
  const { token } = useAuth();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // A signed-in member reading the news will likely go back to the portal.
  useEffect(() => {
    if (token) prefetchMemberArea();
  }, [token]);
  // Start the download on hover so the click lands on a loaded screen.
  const warmLogin = () => void (token ? loaders.AppLayout() : loaders.LoginScreen()).catch(() => undefined);
  const { content } = usePublicSiteContent();

  // The recruitment link only exists while its section does.
  const anchors = homeAnchors.filter((a) => a.id !== 'join' || Boolean(content?.recruitment.enabled));

  const onHome = pathname === publicPaths.home;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => setOpen(false), [pathname]);

  const anchorHref = (id: string) => (onHome ? `#${id}` : `${publicPaths.home}#${id}`);

  const navLink =
    'text-sm font-semibold text-slate-600 transition-colors hover:text-brand-600 dark:text-slate-300 dark:hover:text-brand-400';

  return (
    <header
      className={`sticky top-0 z-40 border-b transition-colors ${
        scrolled
          ? 'border-slate-200 bg-white/90 backdrop-blur-md dark:border-navy-700 dark:bg-navy-900/90'
          : 'border-transparent bg-transparent'
      }`}
    >
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 md:px-6">
        <Link to={publicPaths.home} className="flex items-center gap-2.5">
          <img src="/logo/ava.webp" alt="" width={36} height={36} decoding="async" className="h-9 w-9 rounded-full dark:hidden" />
          <img src="/logo/ava-white.webp" alt="" width={36} height={36} decoding="async" className="hidden h-9 w-9 rounded-full dark:block" />
          <span className="text-base font-bold tracking-tight text-slate-800 dark:text-white">HBAC</span>
        </Link>

        <nav className="hidden items-center gap-6 md:flex">
          {anchors.map((a) => (
            <a key={a.id} href={anchorHref(a.id)} className={navLink}>
              {a.label}
            </a>
          ))}
          <Link to={publicPaths.competition} className={navLink}>
            HBAAC
          </Link>
        </nav>

        <div className="flex items-center gap-1.5">
          <ThemeToggle className="text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-navy-800" />
          <Link
            to={token ? paths.portal : publicPaths.login}
            onPointerEnter={warmLogin}
            onFocus={warmLogin}
            className="hidden items-center gap-1.5 rounded-xl bg-navy-900 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-navy-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 md:flex dark:bg-brand-600 dark:hover:bg-brand-700"
          >
            <LogIn size={15} /> Đăng nhập
          </Link>
          <button
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={open}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 md:hidden dark:text-slate-300 dark:hover:bg-navy-800"
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 md:hidden dark:border-navy-700 dark:bg-navy-900">
          <div className="flex flex-col gap-1">
            {anchors.map((a) => (
              <a
                key={a.id}
                href={anchorHref(a.id)}
                onClick={() => setOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-navy-800"
              >
                {a.label}
              </a>
            ))}
            <Link
              to={publicPaths.competition}
              className="rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-navy-800"
            >
              HBAAC
            </Link>
            <Link
              to={token ? paths.portal : publicPaths.login}
            onPointerEnter={warmLogin}
            onFocus={warmLogin}
              className="mt-1 flex items-center justify-center gap-1.5 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-bold text-white dark:bg-brand-600"
            >
              <LogIn size={15} /> Đăng nhập
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
