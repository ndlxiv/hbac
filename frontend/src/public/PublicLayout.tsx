import { useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { PublicFooter } from './components/PublicFooter';
import { PublicHeader } from './components/PublicHeader';
import { useRevealOnScroll } from './components/motion';
import { prefetchPublicPages } from '../routes/lazy-pages';

export function PublicLayout() {
  const { pathname, hash } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  useRevealOnScroll(mainRef, pathname);
  useEffect(() => prefetchPublicPages(), []);

  /**
   * Scroll behaviour for a site that mixes pages and in-page anchors.
   *
   * Navigating to a new page starts at the top; arriving with a hash scrolls
   * to that section instead. Without this, following `/#tin-tuc` from another
   * page lands mid-document at whatever offset the previous page had.
   */
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1));
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    window.scrollTo({ top: 0 });
  }, [pathname, hash]);

  return (
    <div className="min-h-app flex flex-col bg-white dark:bg-navy-900">
      <PublicHeader />
      {/* At least a screen tall, so the footer starts below the fold and is not
          pushed down (a layout shift) when the page's data arrives. */}
      <main ref={mainRef} className="min-h-[100svh] flex-1">
        <Outlet />
      </main>
      <PublicFooter />
    </div>
  );
}
