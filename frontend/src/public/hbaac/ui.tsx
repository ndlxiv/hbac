import { mediaUrl } from '@hbac/contract';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { dropVariants, srcSetFor } from '../../lib/image-variants';

/**
 * Building blocks of the HBAAC page (Plan AN): its own night-and-neon look.
 *
 * The page is dark in both themes on purpose: the competition's identity is a
 * dark key visual, and a light version would be a different brand. Contrast is
 * checked against the dark grounds (text ≥ 4.5:1, buttons use `hbaac-hot`).
 */

export type Tone = 'ink' | 'deep';

/**
 * The display font for a piece of text: Michroma for plain English and figures
 * (as in the mock), Saira at its widest for anything with a Vietnamese letter,
 * "đ" included, which Michroma lacks.
 */
// eslint-disable-next-line no-control-regex -- control characters are what this matches, on purpose
export const techFont = (text: string) => (/[^\x00-\x7F]/.test(text) ? 'font-techvi' : 'font-tech');

/**
 * Wide display text, font chosen word by word (decided with the user,
 * 30/09/2026): a word in plain letters keeps Michroma, a word with a
 * Vietnamese letter is set whole in the wide font that has it. Two fonts in one
 * heading are the theme's signature; two fonts inside one word are a fault.
 */
export function TechText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\s+)/).map((w, i) =>
        !w || /^\s+$/.test(w) ? (
          w
        ) : (
          <span key={i} className={techFont(w)}>
            {w}
          </span>
        ),
      )}
    </>
  );
}

/** One screen of the page. `scroll-mt` keeps its top clear of the sticky header. */
export function Section({ id, tone, children, className = '' }: { id: string; tone: Tone; children: ReactNode; className?: string }) {
  return (
    <section
      id={id}
      className={`relative scroll-mt-[76px] overflow-hidden py-16 text-white md:py-24 ${tone === 'ink' ? 'bg-hbaac-ink' : 'bg-hbaac-deep'} ${className}`}
    >
      <div className="relative mx-auto w-full max-w-[1328px] px-4 md:px-6">{children}</div>
    </section>
  );
}

/**
 * A section heading: a wide English word set in Michroma (`tech`, ASCII only:
 * the font has no Vietnamese letters) or a Vietnamese title, and an optional
 * handwritten line under it.
 */
export function Title({
  tech,
  title,
  script,
  kicker,
  center = true,
  id,
}: {
  tech?: string;
  title?: string;
  script?: string;
  kicker?: string;
  center?: boolean;
  id?: string;
}) {
  return (
    <div className={`mb-10 flex flex-col gap-2 md:mb-14 ${center ? 'items-center text-center' : 'items-start'}`}>
      {kicker && <p className="text-xs font-bold uppercase tracking-[0.3em] text-hbaac-soft">{kicker}</p>}
      <h2 id={id} className="text-balance">
        {tech && <span className="block font-tech text-2xl uppercase tracking-[0.18em] sm:text-3xl md:text-4xl">{tech}</span>}
        {title && <span className="block font-display text-2xl font-extrabold uppercase tracking-[0.08em] sm:text-3xl md:text-4xl">{title}</span>}
      </h2>
      {script && <p className="-mt-1 font-script text-4xl leading-none text-hbaac-pink [text-shadow:0_0_18px_rgba(255,62,165,0.55)] md:text-5xl">{script}</p>}
    </div>
  );
}

/**
 * A library picture: smaller copies where Cloudflare makes them, the original
 * if they fail, lazy unless it is the first thing on screen.
 */
export function Pic({
  image,
  alt,
  className = '',
  widths = [480, 960],
  sizes = '100vw',
  priority = false,
  fade = true,
  originalWidth,
}: {
  image: string;
  alt: string;
  className?: string;
  widths?: readonly number[];
  sizes?: string;
  priority?: boolean;
  /** Fade in once loaded (off where the parent animates the picture itself). */
  fade?: boolean;
  /** How wide the uploaded original is, when it is not the usual 1600 px. */
  originalWidth?: number;
}) {
  const src = mediaUrl(image);
  const ref = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);
  // A picture already in the cache has loaded before React could listen.
  useLayoutEffect(() => {
    const el = ref.current;
    setLoaded(Boolean(el?.complete && el.naturalWidth));
  }, [src]);
  return (
    <img
      ref={ref}
      src={src}
      srcSet={srcSetFor(src, widths, originalWidth)}
      sizes={sizes}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={priority ? 'high' : 'auto'}
      onLoad={() => setLoaded(true)}
      onError={(e) => {
        dropVariants(e.currentTarget, src);
        setLoaded(true);
      }}
      className={`${fade ? `hbaac-img ${loaded ? 'is-loaded' : ''}` : ''} ${className}`}
    />
  );
}

/**
 * A logo on a white tile, all tiles of a row the same size so they line up.
 * Sizes as in the mock: the diamond sponsor 320×112 with a glow, the expert
 * patrons 280×100, every other sponsor 160×72.
 */
export function LogoTile({ name, image, size = 'small' }: { name: string; image: string; size?: 'diamond' | 'patron' | 'small' }) {
  const box =
    size === 'diamond'
      ? 'h-24 w-64 rounded-[18px] px-6 py-4 shadow-[0_0_36px_rgba(125,211,252,0.35)] sm:h-28 sm:w-80 sm:px-[26px] sm:py-[18px]'
      : size === 'patron'
        ? 'h-[88px] w-60 rounded-2xl px-6 py-4 sm:h-[100px] sm:w-[280px]'
        : 'h-16 w-36 rounded-[14px] px-4 py-3 sm:h-[72px] sm:w-40';
  return (
    <div className={`flex items-center justify-center bg-white ${box}`} title={name}>
      {image ? (
        <Pic image={image} alt={name} widths={[320]} sizes={size === 'small' ? '160px' : '320px'} className="h-full w-full object-contain" />
      ) : (
        <span className="text-center text-sm font-bold text-hbaac-ink">{name}</span>
      )}
    </div>
  );
}

/** The primary action: dark enough pink for white text, with the neon glow. */
export const PRIMARY =
  'inline-flex min-h-[54px] items-center justify-center gap-2 rounded-full bg-hbaac-hot px-7 text-base font-bold text-white shadow-[0_0_28px_rgba(255,62,165,0.45)] transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_0_40px_rgba(255,62,165,0.65)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-hbaac-ink active:scale-[0.98]';

export const SECONDARY =
  'inline-flex min-h-[54px] items-center justify-center gap-2 rounded-full px-7 text-base font-semibold text-white ring-1 ring-white/40 transition-[background-color,transform] duration-200 hover:-translate-y-0.5 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';
