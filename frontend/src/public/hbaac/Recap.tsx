import { parseVideoUrl } from '@hbac/contract';
import { useState } from 'react';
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
  const [playing, setPlaying] = useState(false);
  if (!video) return null;

  const src = `${video.embedUrl}${video.provider === 'youtube' ? '&autoplay=1' : '&autoplay=true'}`;
  const frame = video.vertical ? 'mx-auto aspect-[9/16] max-w-sm' : 'aspect-video';

  return (
    <figure className="mx-auto w-full max-w-[1152px]">
      <div className="rounded-[30px] bg-gradient-to-br from-hbaac-pink via-hbaac-violet to-brand-300 p-[2px] shadow-[0_30px_80px_rgba(0,0,0,0.45),0_0_60px_rgba(255,62,165,0.25)]">
        <div className={`relative overflow-hidden rounded-[28px] bg-hbaac-ink ${frame}`}>
          {playing ? (
            <iframe
              src={src}
              title={title}
              className="absolute inset-0 h-full w-full"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : (
            <button
              type="button"
              onClick={() => setPlaying(true)}
              aria-label={`Phát video: ${title}`}
              className="group absolute inset-0 h-full w-full focus-visible:outline-none"
            >
              {poster ? (
                <Pic image={poster} alt="" widths={[960, 1440]} sizes="(min-width: 1200px) 1152px, 100vw" className="absolute inset-0 h-full w-full object-cover" />
              ) : (
                video.thumbnail && <img src={video.thumbnail} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
              )}
              <span aria-hidden className="absolute inset-0 bg-gradient-to-b from-hbaac-ink/10 from-40% to-hbaac-ink/85" />
              <span className="absolute inset-0 flex flex-col items-center justify-center gap-[18px]">
                <span className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-white/70 bg-hbaac-pink/90 shadow-[0_0_0_14px_rgba(255,62,165,0.18),0_0_48px_rgba(255,62,165,0.7)] transition-transform group-hover:scale-105 group-focus-visible:ring-4 group-focus-visible:ring-white sm:h-[104px] sm:w-[104px] motion-reduce:transition-none">
                  <svg viewBox="0 0 24 24" fill="#ffffff" aria-hidden className="h-7 w-7 sm:h-10 sm:w-10">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </span>
                <span className="text-sm font-semibold sm:text-[15px]">{caption}</span>
              </span>
              <span className="absolute inset-x-4 bottom-4 hidden flex-col gap-1 text-left sm:flex md:inset-x-8 md:bottom-7">
                <span className="text-lg font-extrabold md:text-xl">{title}</span>
                {subtitle && <span className="text-sm text-hbaac-lilac">{subtitle}</span>}
              </span>
            </button>
          )}
        </div>
      </div>
    </figure>
  );
}
