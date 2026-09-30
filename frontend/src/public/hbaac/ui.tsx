import { mediaUrl } from '@hbac/contract';
import type { ReactNode } from 'react';
import { dropVariants, srcSetFor } from '../../lib/image-variants';

/**
 * Building blocks of the HBAAC page (Plan AN): its own night-and-neon look.
 *
 * The page is dark in both themes on purpose: the competition's identity is a
 * dark key visual, and a light version would be a different brand. Contrast is
 * checked against the dark grounds (text ≥ 4.5:1, buttons use `hbaac-hot`).
 */

export type Tone = 'ink' | 'deep';

/** One screen of the page. `scroll-mt` keeps its top clear of the sticky header. */
export function Section({ id, tone, children, className = '' }: { id: string; tone: Tone; children: ReactNode; className?: string }) {
  return (
    <section
      id={id}
      className={`relative scroll-mt-16 overflow-hidden py-16 text-white md:py-24 ${tone === 'ink' ? 'bg-hbaac-ink' : 'bg-hbaac-deep'} ${className}`}
    >
      <div className="relative mx-auto w-full max-w-6xl px-4 md:px-6">{children}</div>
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
}: {
  image: string;
  alt: string;
  className?: string;
  widths?: readonly number[];
  sizes?: string;
  priority?: boolean;
}) {
  const src = mediaUrl(image);
  return (
    <img
      src={src}
      srcSet={srcSetFor(src, widths)}
      sizes={sizes}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={priority ? 'high' : 'auto'}
      onError={(e) => dropVariants(e.currentTarget, src)}
      className={className}
    />
  );
}

/** A logo on a white tile, all tiles the same size so a row of them lines up. */
export function LogoTile({ name, image, big = false }: { name: string; image: string; big?: boolean }) {
  return (
    <div
      className={`flex items-center justify-center rounded-2xl bg-white shadow-sm ${big ? 'h-24 w-56 px-6 py-3 sm:h-28 sm:w-72' : 'h-16 w-36 px-4 py-2 sm:h-[4.5rem] sm:w-40'}`}
      title={name}
    >
      {image ? (
        <Pic image={image} alt={name} widths={[320]} sizes={big ? '288px' : '160px'} className="max-h-full max-w-full object-contain" />
      ) : (
        <span className="text-center text-sm font-bold text-hbaac-ink">{name}</span>
      )}
    </div>
  );
}

/** The primary action: dark enough pink for white text, with the neon glow. */
export const PRIMARY =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-hbaac-hot px-7 text-base font-bold text-white shadow-[0_0_28px_rgba(255,62,165,0.45)] transition-transform hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-hbaac-ink active:scale-[0.98]';

export const SECONDARY =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-7 text-base font-semibold text-white ring-1 ring-white/40 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';
