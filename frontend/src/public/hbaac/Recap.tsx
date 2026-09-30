import { parseVideoUrl } from '@hbac/contract';
import { useEffect, useState } from 'react';
import { Pic } from './ui';

/**
 * The recap, framed like a cinema screen as in the mock (Plan AN). Nothing from
 * the video provider loads until the visitor presses play: the page stays light
 * on a phone, and a visitor who never watches downloads none of the ~1 MB player.
 *
 * Pressing play mounts the player asking it to start. Most browsers honour that
 * (the press was the visitor's); where one does not (Safari, with sound), the
 * player shows its own play button, a second press at worst.
 */
export function RecapCinema({
  url,
  poster,
  title,
  subtitle,
  caption,
}: {
  url: string;
  poster: string;
  title: string;
  subtitle: string;
  caption: string;
}) {
  const video = parseVideoUrl(url);
  // idle: the poster; loading: the player loads under the poster, which stays
  // until it is ready; playing: the poster fades away over the player.
  const [state, setState] = useState<'idle' | 'loading' | 'playing'>('idle');
  useEffect(() => {
    if (state !== 'loading') return;
    // A player that never says it loaded (a blocked frame) must not keep the poster forever.
    const t = window.setTimeout(() => setState('playing'), 5000);
    return () => window.clearTimeout(t);
  }, [state]);
  if (!video) return null;

  const src = `${video.embedUrl}${video.provider === 'youtube' ? '&autoplay=1' : '&autoplay=true'}`;
  const frame = video.vertical ? 'mx-auto aspect-[9/16] max-w-sm' : 'aspect-video';

  return (
    // Never taller than the screen: on a short 16:9 laptop the width follows the height.
    <figure className="mx-auto w-full max-w-[min(1152px,calc((100svh_-_12rem)*16/9))]">
      <div className="rounded-[30px] bg-gradient-to-br from-hbaac-pink via-hbaac-violet to-brand-300 p-[2px] shadow-[0_30px_80px_rgba(0,0,0,0.45),0_0_60px_rgba(255,62,165,0.25)]">
        <div className={`relative overflow-hidden rounded-[28px] bg-hbaac-ink ${frame}`}>
          {state !== 'idle' && (
            <iframe
              src={src}
              title={title}
              onLoad={() => setState('playing')}
              className="absolute inset-0 h-full w-full"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          )}
          <button
            type="button"
            onClick={() => setState('loading')}
            disabled={state !== 'idle'}
            aria-label={`Phát video: ${title}`}
            className={`group absolute inset-0 h-full w-full transition-opacity duration-500 focus-visible:outline-none motion-reduce:transition-none ${
              state === 'playing' ? 'pointer-events-none opacity-0' : 'opacity-100'
            }`}
          >
            {poster ? (
              <Pic image={poster} alt="" widths={[960, 1440]} sizes="(min-width: 1200px) 1152px, 100vw" className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              video.thumbnail && <img src={video.thumbnail} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
            )}
            <span aria-hidden className="absolute inset-0 bg-gradient-to-b from-hbaac-ink/10 from-40% to-hbaac-ink/85" />
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-[18px]">
              <span className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-white/70 bg-hbaac-pink/90 shadow-[0_0_0_14px_rgba(255,62,165,0.18),0_0_48px_rgba(255,62,165,0.7)] transition-transform duration-300 group-hover:scale-105 group-focus-visible:ring-4 group-focus-visible:ring-white sm:h-[104px] sm:w-[104px] motion-reduce:transition-none">
                {state === 'idle' ? (
                  <svg viewBox="0 0 24 24" fill="#ffffff" aria-hidden className="h-7 w-7 sm:h-10 sm:w-10">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                ) : (
                  <span aria-hidden className="h-7 w-7 animate-spin rounded-full border-[3px] border-white/40 border-t-white sm:h-9 sm:w-9" />
                )}
              </span>
              <span className="text-sm font-semibold sm:text-[15px]">{state === 'idle' ? caption : 'Đang mở video…'}</span>
            </span>
            <span className="absolute inset-x-4 bottom-4 hidden flex-col gap-1 text-left sm:flex md:inset-x-8 md:bottom-7">
              <span className="text-lg font-extrabold md:text-xl">{title}</span>
              {subtitle && <span className="text-sm text-hbaac-lilac">{subtitle}</span>}
            </span>
          </button>
        </div>
      </div>
    </figure>
  );
}
