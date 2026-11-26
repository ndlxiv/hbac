import { SITE_CONTENT, type SiteContent } from '@hbac/contract';
import { ArrowLeft, ExternalLink, Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useNow } from '../../hooks/use-now';
import { publicPaths } from '../../routes/paths';
import { BackHome } from '../components/BackHome';
import { hbaacLayout, hbaacPhase, type HbaacPart } from './phase';

/**
 * The HBAAC page's own header and footer (Plan AN), as in the mock: the page
 * is a competition's site, so its menu lists the page's parts rather than the
 * club's, and it keeps the page's dark ground from top to bottom.
 */

/** Menu entries, in reading order; each shows only when its part is on the page. */
const NAV: Array<{ id: HbaacPart; label: string }> = [
  { id: 'about', label: 'Thông tin' },
  { id: 'agenda', label: 'Agenda' },
  { id: 'prizes', label: 'Giải thưởng' },
  { id: 'sponsors', label: 'Nhà tài trợ' },
];

const LOGO = '/logo/ava-white.webp';
/** The club's logo on its white disc (the favicon), clear on this page's dark ground. */
const CLUB_BADGE = '/logo/icon-96.png';

export function HbaacHeader() {
  const content: SiteContent | null = SITE_CONTENT;
  const now = useNow();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState<string | null>(null);

  const c = content?.competition;
  const phase = c ? hbaacPhase(c, now) : null;
  const parts = c && phase ? hbaacLayout(c, phase) : [];
  const items = NAV.filter((n) => parts.includes(n.id));
  const partsKey = parts.join(',');

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => setOpen(false), [pathname]);

  // The part in the middle of the screen is the current menu entry.
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id);
      },
      { rootMargin: '-45% 0px -50% 0px' },
    );
    // Every part is watched, so no entry stays lit while an unlisted part is on screen.
    ['top', ...partsKey.split(',')].forEach((id) => {
      const el = id && document.getElementById(id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, [partsKey]);

  // The phone menu is a disclosure (APG): Esc closes it and gives focus back to its button (Plan CF).
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      toggle.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  // The pink button goes back to the club (decided 30/09/2026); while sign-ups
  // are open it is the form, and the way back sits beside it.
  const register = c && phase === 'open' ? c.registerUrl : null;

  const link = (isActive: boolean) =>
    `relative py-1 text-[15px] font-medium transition-colors after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:rounded-full after:bg-hbaac-pink after:transition-transform after:duration-300 hover:text-white hover:after:scale-x-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
      isActive ? 'text-white after:scale-x-100' : 'text-hbaac-lilac after:scale-x-0'
    }`;

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 text-white transition-[background-color,border-color,backdrop-filter] duration-300 ${
        scrolled || open ? 'border-b border-white/10 bg-hbaac-ink/90 backdrop-blur-md' : 'border-b border-transparent bg-transparent'
      }`}
    >
      <div className="mx-auto flex h-16 w-full max-w-[1328px] items-center justify-between gap-4 px-4 md:h-[76px] md:px-6">
        {/* The competition's own logo (the three columns and its wordmark), not the club's. */}
        <a href="#top" className="flex items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white" aria-label="HBAAC, về đầu trang">
          <img src="/logo/hbaac-lockup-white.png" alt="" width={139} height={44} decoding="async" className="h-9 w-auto md:h-11" />
        </a>

        <nav aria-label="Các phần của trang HBAAC" className="hidden items-center gap-8 lg:flex">
          {items.map((n) => (
            <a key={n.id} href={`#${n.id}`} aria-current={active === n.id ? 'location' : undefined} className={link(active === n.id)}>
              {n.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <span className="mr-2 hidden sm:inline">
            <BackHome tone="onDark" />
          </span>
          {register && (
            <a
              href={register}
              target="_blank"
              rel="noreferrer noopener"
              className="hidden h-11 items-center justify-center rounded-full bg-hbaac-hot px-5 text-center text-sm font-bold text-white transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:inline-flex"
            >
              Đăng ký dự thi
            </a>
          )}
          {/* The way back to the club is the club's own logo (decided 30/09/2026); in the
              view transition it glides to where the club's header keeps it. */}
          <Link
            to={publicPaths.home}
            viewTransition
            aria-label="HBAC, trang chủ câu lạc bộ"
            className="hidden items-center gap-2.5 rounded-full py-1 pl-1 pr-3 transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:flex"
          >
            <img src={CLUB_BADGE} alt="" width={40} height={40} decoding="async" className="vt-logo h-10 w-10 rounded-full" />
            <span className="font-display text-lg font-extrabold tracking-tight text-white">HBAC</span>
          </Link>
          <button
            ref={toggle}
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={open}
            aria-controls="hbaac-menu"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white lg:hidden"
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {open && (
        <nav id="hbaac-menu" aria-label="Các phần của trang HBAAC" className="hbaac-menu border-t border-white/10 bg-hbaac-ink px-4 pb-5 pt-2 lg:hidden">
          <ul className="flex flex-col">
            {items.map((n) => (
              <li key={n.id}>
                <a
                  href={`#${n.id}`}
                  onClick={() => setOpen(false)}
                  aria-current={active === n.id ? 'location' : undefined}
                  className={`flex min-h-12 items-center border-b border-white/5 text-base font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white ${active === n.id ? 'text-hbaac-pink' : 'text-white'}`}
                >
                  {n.label}
                </a>
              </li>
            ))}
          </ul>
          {register && (
            <a
              href={register}
              onClick={() => setOpen(false)}
              target="_blank"
              rel="noreferrer noopener"
              className="mt-3 flex min-h-12 items-center justify-center gap-2 rounded-full bg-hbaac-hot text-base font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              Đăng ký dự thi <ExternalLink size={16} />
            </a>
          )}
          <Link
            to={publicPaths.home}
            viewTransition
            className="mt-3 flex min-h-12 items-center justify-center gap-2 rounded-full text-base font-semibold text-white ring-1 ring-inset ring-white/25"
          >
            <ArrowLeft size={16} aria-hidden /> Về trang chủ
          </Link>
        </nav>
      )}
    </header>
  );
}

/** As in the mock: one line under the page, who organises it and the way back to the club. */
export function HbaacFooter() {
  return (
    <footer className="bg-hbaac-ink text-white">
      <div className="mx-auto w-full max-w-[1328px] px-4 md:px-6">
        <div className="flex flex-col gap-4 border-t border-hbaac-lilac/20 py-7 sm:min-h-[88px] sm:flex-row sm:items-center sm:justify-between sm:py-0">
          <div className="flex items-center gap-3">
            <img src={LOGO} alt="" width={36} height={36} loading="lazy" decoding="async" className="h-9 w-9 shrink-0 rounded-full" />
            <span className="text-sm text-hbaac-lilac">Tổ chức bởi HBAC, CLB Phân tích Kinh doanh Bách khoa</span>
          </div>
          <div className="flex items-center gap-6">
            <Link to={publicPaths.home}
            viewTransition className="-my-2 inline-flex shrink-0 items-center gap-1 py-2 text-sm font-semibold text-hbaac-soft hover:text-hbaac-pale">
              <ArrowLeft size={14} aria-hidden /> Về trang chủ
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
