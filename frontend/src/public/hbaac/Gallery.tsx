import type { CaptionedImage } from '@hbac/contract';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pic } from './ui';

const ARROW =
  'flex h-11 w-11 items-center justify-center rounded-full bg-hbaac-ink/75 text-white backdrop-blur transition-colors hover:bg-hbaac-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';

/** Left and right swipes on a touch screen; taps and vertical scrolls pass through. */
function useSwipe(onPrev: () => void, onNext: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0];
      start.current = t ? { x: t.clientX, y: t.clientY } : null;
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const s = start.current;
      const t = e.changedTouches[0];
      start.current = null;
      if (!s || !t) return;
      const dx = t.clientX - s.x;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(t.clientY - s.y)) (dx > 0 ? onPrev : onNext)();
    },
  };
}

/**
 * The pictures beside the introduction: one large, the others as thumbnails.
 * Never moves by itself (a moving picture competes with the text being read);
 * arrows, thumbnails, swipes and the arrow keys move it.
 */
export function PhotoCarousel({ photos }: { photos: CaptionedImage[] }) {
  const [i, setI] = useState(0);
  const n = photos.length;
  const prev = () => setI((k) => (k + n - 1) % n);
  const next = () => setI((k) => (k + 1) % n);
  const swipe = useSwipe(prev, next);
  const cur = photos[Math.min(i, n - 1)];
  if (!cur) return null;

  return (
    <div
      className="flex flex-col gap-3"
      role="region"
      aria-roledescription="carousel"
      aria-label="Ảnh cuộc thi"
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') prev();
        if (e.key === 'ArrowRight') next();
      }}
    >
      <div className="relative aspect-[16/10] overflow-hidden rounded-3xl ring-1 ring-hbaac-soft/35" {...swipe}>
        <Pic
          key={cur.image}
          image={cur.image}
          alt={cur.caption || `Ảnh ${i + 1}`}
          sizes="(min-width: 768px) 560px, 100vw"
          widths={[640, 960]}
          className="h-full w-full object-cover"
        />
        {cur.caption && (
          <p className="absolute bottom-3 left-3 max-w-[80%] rounded-lg bg-hbaac-ink/80 px-3 py-1.5 text-xs font-semibold sm:text-sm" aria-live="polite">
            {cur.caption}
          </p>
        )}
        {n > 1 && (
          <>
            <span className="absolute right-3 top-3 rounded-full bg-hbaac-ink/80 px-2.5 py-1 text-xs font-bold tabular-nums">
              {i + 1} / {n}
            </span>
            <button type="button" onClick={prev} aria-label="Ảnh trước" className={`${ARROW} absolute left-3 top-1/2 -translate-y-1/2`}>
              <ChevronLeft size={20} />
            </button>
            <button type="button" onClick={next} aria-label="Ảnh sau" className={`${ARROW} absolute right-3 top-1/2 -translate-y-1/2`}>
              <ChevronRight size={20} />
            </button>
          </>
        )}
      </div>
      {n > 1 && (
        <div className="grid grid-cols-4 gap-2 sm:gap-3">
          {photos.slice(0, 8).map((p, k) => (
            <button
              key={p.image + k}
              type="button"
              onClick={() => setI(k)}
              aria-label={`Xem ảnh ${k + 1}${p.caption ? `: ${p.caption}` : ''}`}
              aria-current={k === i}
              className={`aspect-[16/10] overflow-hidden rounded-xl transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                k === i ? 'ring-2 ring-hbaac-pink' : 'opacity-60 hover:opacity-100'
              }`}
            >
              <Pic image={p.image} alt="" widths={[240]} sizes="140px" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * "Khoảnh khắc chung kết": the first picture large, the rest around it, each
 * opening in a full-screen viewer. Rows have a fixed height, so every picture
 * is cropped to its cell (centred on people, not on the logo strip above them).
 */
export function MomentsGrid({ moments }: { moments: CaptionedImage[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <ul className="grid auto-rows-[9.5rem] grid-cols-2 gap-3 sm:auto-rows-[12rem] md:auto-rows-[13.5rem] md:grid-cols-4">
        {moments.map((m, k) => (
          <li key={m.image + k} className={k === 0 ? 'col-span-2 row-span-2' : ''}>
            <button
              type="button"
              onClick={() => setOpen(k)}
              aria-label={`Xem lớn${m.caption ? `: ${m.caption}` : ''}`}
              className="group relative block h-full w-full overflow-hidden rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <Pic
                image={m.image}
                alt={m.caption}
                widths={k === 0 ? [640, 960] : [480]}
                sizes={k === 0 ? '(min-width: 768px) 560px, 100vw' : '(min-width: 768px) 280px, 50vw'}
                className="h-full w-full object-cover object-[center_60%] transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"
              />
              {m.caption && (
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-hbaac-ink/90 to-transparent px-3 pb-2.5 pt-8 text-left text-xs font-semibold sm:text-sm">
                  {m.caption}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {open !== null && <Lightbox items={moments} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </>
  );
}

/** A full-screen viewer: Esc closes, arrows move, focus returns where it was. */
function Lightbox({ items, index, onIndex, onClose }: { items: CaptionedImage[]; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const n = items.length;
  const close = useRef<HTMLButtonElement>(null);
  const prev = () => onIndex((index + n - 1) % n);
  const next = () => onIndex((index + 1) % n);
  const swipe = useSwipe(prev, next);

  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const body = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = body;
      back?.focus();
    };
  }, []);

  const cur = items[index];
  if (!cur) return null;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={cur.caption || 'Ảnh'}
      className="fixed inset-0 z-[130] flex flex-col bg-hbaac-ink/95 text-white backdrop-blur"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
        if (e.key === 'ArrowLeft') prev();
        if (e.key === 'ArrowRight') next();
      }}
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <span className="text-sm font-bold tabular-nums text-hbaac-lilac">
          {index + 1} / {n}
        </span>
        <button ref={close} type="button" onClick={onClose} aria-label="Đóng" className={ARROW}>
          <X size={20} />
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-4 sm:px-16" {...swipe} onClick={(e) => e.target === e.currentTarget && onClose()}>
        <Pic key={cur.image} image={cur.image} alt={cur.caption} widths={[960, 1600]} sizes="100vw" className="max-h-full max-w-full rounded-xl object-contain" />
        {n > 1 && (
          <>
            <button type="button" onClick={prev} aria-label="Ảnh trước" className={`${ARROW} absolute left-3 top-1/2 hidden -translate-y-1/2 sm:flex`}>
              <ChevronLeft size={20} />
            </button>
            <button type="button" onClick={next} aria-label="Ảnh sau" className={`${ARROW} absolute right-3 top-1/2 hidden -translate-y-1/2 sm:flex`}>
              <ChevronRight size={20} />
            </button>
          </>
        )}
      </div>
      {cur.caption && <p className="px-4 pb-6 text-center text-sm font-semibold text-hbaac-mist">{cur.caption}</p>}
    </div>,
    document.body,
  );
}
