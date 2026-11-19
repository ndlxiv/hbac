import { mediaUrl, type CaptionedImage } from '@hbac/contract';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { srcSetFor } from '../../lib/image-variants';
import { revealDelay } from '../components/motion';
import { Pic } from './ui';

const ARROW =
  'flex h-11 w-11 items-center justify-center rounded-full bg-hbaac-ink/75 text-white backdrop-blur transition-colors hover:bg-hbaac-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';

/** The full-screen viewer's picture: the same copies and sizes wherever it is asked for, so a picture loaded ahead is the one shown. */
const BIG = { widths: [1280, 1920], sizes: '100vw', original: 2048 } as const;
const preloaded = new Set<string>();

/** Starts downloading a picture as the viewer will show it; each picture once. */
function preloadBig(image: string | undefined) {
  if (!image || preloaded.has(image) || typeof Image === 'undefined') return;
  preloaded.add(image);
  const src = mediaUrl(image);
  const img = new Image();
  img.decoding = 'async';
  img.sizes = BIG.sizes;
  const set = srcSetFor(src, BIG.widths, BIG.original);
  if (set) img.srcset = set;
  img.src = src;
}

/** A click beside the picture: on the frame itself, or on the empty part of a picture fitted with object-contain. */
function besidePicture(e: React.MouseEvent): boolean {
  const t = e.target as HTMLElement;
  if (t === e.currentTarget) return true;
  if (!(t instanceof HTMLImageElement) || !t.naturalWidth) return false;
  const r = t.getBoundingClientRect();
  const k = Math.min(r.width / t.naturalWidth, r.height / t.naturalHeight);
  const w = t.naturalWidth * k;
  const h = t.naturalHeight * k;
  const x = r.left + (r.width - w) / 2;
  const y = r.top + (r.height - h) / 2;
  return e.clientX < x || e.clientX > x + w || e.clientY < y || e.clientY > y + h;
}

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
 * The pictures beside the introduction: one at a time, with no thumbnails,
 * caption or counter over it (decided 30/09/2026). Never moves by itself (a moving picture
 * competes with the text being read); arrows, swipes and the arrow keys move it.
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
        {n > 1 && (
          <>
            <button type="button" onClick={prev} aria-label="Ảnh trước" className={`${ARROW} absolute left-3 top-1/2 -translate-y-1/2`}>
              <ChevronLeft size={20} />
            </button>
            <button type="button" onClick={next} aria-label="Ảnh sau" className={`${ARROW} absolute right-3 top-1/2 -translate-y-1/2`}>
              <ChevronRight size={20} />
            </button>
          </>
        )}
      </div>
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
  const grid = useRef<HTMLDivElement>(null);
  // The copy a tile already shows, drawn at once in the viewer while the sharp one loads.
  const previewOf = (k: number) => {
    const img = grid.current?.querySelectorAll('img')[k];
    return img?.complete && img.naturalWidth ? img.currentSrc || undefined : undefined;
  };
  const [lead, ...rest] = moments;
  if (!lead) return null;
  const side = rest.slice(0, 2);
  const below = rest.slice(2);

  const tile = (m: CaptionedImage, k: number, cls: string, pos: string, sizes: string) => (
    <button
      key={m.image + k}
      type="button"
      onClick={() => setOpen(k)}
      // Pointing at, touching or tabbing to a tile starts the sharp copy downloading.
      onPointerEnter={() => preloadBig(m.image)}
      onPointerDown={() => preloadBig(m.image)}
      onFocus={() => preloadBig(m.image)}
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
      <div ref={grid} className="flex flex-col gap-3.5">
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
      {open !== null && <Lightbox items={moments} index={open} previewOf={previewOf} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </>
  );
}

/**
 * A full-screen viewer: Esc closes, arrows move, focus returns where it was.
 * It opens on the copy the page already shows (no empty frame) and the sharp one
 * fades in over it; the pictures either side are downloaded ahead.
 */
function Lightbox({
  items,
  index,
  previewOf,
  onIndex,
  onClose,
}: {
  items: CaptionedImage[];
  index: number;
  previewOf: (i: number) => string | undefined;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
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

  useEffect(() => {
    preloadBig(items[(index + 1) % n]?.image);
    preloadBig(items[(index + n - 1) % n]?.image);
  }, [index, items, n]);

  const cur = items[index];
  if (!cur) return null;
  const preview = previewOf(index);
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
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last?.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first?.focus();
          }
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
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-4 sm:px-16" {...swipe} onClick={(e) => besidePicture(e) && onClose()}>
        {preview ? (
          // Both fill the same box and fit it the same way, so the sharp copy lands exactly on the preview.
          <div key={cur.image} className="modal-in relative h-full w-full">
            <img src={preview} alt="" aria-hidden decoding="sync" className="absolute inset-0 h-full w-full object-contain" />
            <Pic image={cur.image} alt={cur.caption} widths={BIG.widths} sizes={BIG.sizes} originalWidth={BIG.original} priority className="hbaac-quick absolute inset-0 h-full w-full object-contain" />
          </div>
        ) : (
          <Pic key={cur.image} image={cur.image} alt={cur.caption} widths={BIG.widths} sizes={BIG.sizes} originalWidth={BIG.original} priority className="modal-in max-h-full max-w-full rounded-xl object-contain" />
        )}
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
