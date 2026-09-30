import type { CaptionedImage } from '@hbac/contract';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { revealDelay } from '../components/motion';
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
        {/* Every picture is stacked in place and the current one fades in over the
            last: a cross-fade, and the next picture is already loaded when asked for. */}
        {photos.map((p, k) => (
          <div
            key={p.image + k}
            aria-hidden={k !== i}
            className={`absolute inset-0 transition-opacity duration-500 ease-out motion-reduce:transition-none ${k === i ? 'opacity-100' : 'opacity-0'}`}
          >
            <Pic image={p.image} alt={k === i ? p.caption || `Ảnh ${k + 1}` : ''} sizes="(min-width: 768px) 640px, 100vw" widths={[640, 960]} className="h-full w-full object-cover" />
          </div>
        ))}
        {cur.caption && (
          <p key={i} className="hbaac-caption absolute bottom-3 left-3 max-w-[80%] rounded-lg bg-hbaac-ink/80 px-3 py-1.5 text-xs font-semibold sm:text-sm" aria-live="polite">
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
              className={`aspect-[16/10] overflow-hidden rounded-xl transition-[opacity,box-shadow] duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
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
 * "Khoảnh khắc chung kết", laid out as in the mock: one large picture with its
 * caption and second line, two stacked beside it, three below; any more follow
 * three to a row. Every picture opens in a full-screen viewer. Heights are fixed
 * per row, so each picture is cropped to its frame around the people in it.
 */
export function MomentsGrid({ moments }: { moments: CaptionedImage[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const [lead, ...rest] = moments;
  if (!lead) return null;
  const side = rest.slice(0, 2);
  const below = rest.slice(2);

  const tile = (m: CaptionedImage, k: number, cls: string, pos: string, sizes: string) => (
    <button
      key={m.image + k}
      type="button"
      onClick={() => setOpen(k)}
      aria-label={`Xem lớn${m.caption ? `: ${m.caption}` : ''}`}
      data-reveal
      style={revealDelay(k)}
      className={`group relative block overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${cls}`}
    >
      <Pic
        image={m.image}
        alt={m.caption}
        widths={k === 0 ? [640, 960, 1280] : [480, 800]}
        sizes={sizes}
        className={`absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none ${pos}`}
      />
    </button>
  );

  return (
    <>
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-3.5 md:h-[420px] md:flex-row">
          <div className="relative aspect-[16/10] overflow-hidden rounded-[22px] md:aspect-auto md:h-full md:w-[61%] md:shrink-0">
            {tile(lead, 0, 'absolute inset-0 h-full w-full', 'object-[center_62%]', '(min-width: 768px) 780px, 100vw')}
            <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[120px] bg-gradient-to-t from-hbaac-ink/85 to-transparent" />
            {(lead.caption || lead.note) && (
              <span className="pointer-events-none absolute bottom-5 left-6 flex flex-col gap-1">
                {lead.caption && <span className="text-lg font-extrabold md:text-xl">{lead.caption}</span>}
                {lead.note && <span className="text-sm text-hbaac-mist">{lead.note}</span>}
              </span>
            )}
          </div>
          {side.length > 0 && (
            <div className="grid grid-cols-2 gap-3.5 md:flex md:h-full md:flex-1 md:flex-col">
              {side.map((m, j) => tile(m, j + 1, 'aspect-[4/3] rounded-[18px] md:aspect-auto md:flex-1', 'object-[center_56%]', '(min-width: 768px) 486px, 50vw'))}
            </div>
          )}
        </div>
        {below.length > 0 && (
          <div className="grid grid-cols-2 gap-3.5 md:grid-cols-3">
            {below.map((m, j) => tile(m, j + 3, 'aspect-[4/3] rounded-[18px] md:aspect-auto md:h-[220px]', 'object-[center_50%]', '(min-width: 768px) 418px, 50vw'))}
          </div>
        )}
      </div>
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
      className="overlay-in fixed inset-0 z-[130] flex flex-col bg-hbaac-ink/95 text-white backdrop-blur"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
        if (e.key === 'ArrowLeft') prev();
        if (e.key === 'ArrowRight') next();
        // Tab stays inside the viewer while it is open.
        if (e.key === 'Tab') {
          const stops = [...e.currentTarget.querySelectorAll<HTMLElement>('button')].filter((b) => b.offsetParent !== null);
          const first = stops[0];
          const last = stops[stops.length - 1];
          if (e.shiftKey && document.activeElement === first) (e.preventDefault(), last?.focus());
          else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first?.focus());
        }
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
        <Pic key={cur.image} image={cur.image} alt={cur.caption} widths={[960, 1600]} sizes="100vw" className="modal-in max-h-full max-w-full rounded-xl object-contain" />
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
